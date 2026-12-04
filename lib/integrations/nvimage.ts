import { z } from "zod";
import { getEnv } from "@/lib/env";
import { degrade, guard, isOn } from "./registry";
import type { AdapterResult } from "./types";

/**
 * Pictures of an app before it is built (the blueprint), drawn by FLUX on NVIDIA's hosted NIM API with the NVIDIA key the app already has (free trial
 * credits, no billing). Request and response are from build.nvidia.com/qc69jvmznzxy/flux-3-image-klein/apireference.md (read 2026-11-24): POST a
 * prompt (max 2000 characters), width and height 512 to 1568 in steps of 16 with at most 1,062,400 pixels, steps 1 to 50; the reply is
 * {artifacts:[{base64 (JPEG), finishReason: SUCCESS | ERROR | CONTENT_FILTERED}]}. The hosted model only edits NVIDIA's own sample images, so a
 * change to a picture is a new drawing from a changed prompt.
 * Measured 2026-11-24 with the owner's key: 1280x800 at 28 steps in 11 s; FLUX.1-schnell at 1024x1024 and 4 steps in 3.3 s.
 */
const BASE = "https://ai.api.nvidia.com/v1/genai/black-forest-labs";
/** Best first. flux.1-schnell is the fallback: square only, but quick. */
export const IMAGE_MODELS = [
  { model: "flux-3-image-klein", width: 1280, height: 800, steps: 28 },
  { model: "flux.1-schnell", width: 1024, height: 1024, steps: 4 },
] as const;
export const MAX_IMAGE_PROMPT = 2000;

// a filtered picture comes back as {"base64":"","finishReason":"CONTENT_FILTERED"} (seen 2026-12-02), so the reason is read before the picture
const Reply = z.object({ artifacts: z.array(z.object({ base64: z.string(), finishReason: z.string() })).min(1) });

export interface Drawn {
  /** JPEG, base64 without the data-URL prefix. */
  jpeg: string;
  model: string;
  width: number;
  height: number;
}

/** Draws one picture. Tries the next model when one fails; a filtered picture is a failure, never an empty success. */
export async function drawImage(prompt: string, o: { signal?: AbortSignal } = {}): Promise<AdapterResult<Drawn>> {
  if (!isOn("nvidia")) return degrade("nvidia off");
  return guard("nvidia", async () => {
    const key = getEnv().NVIDIA_API_KEY ?? "";
    // every model's reason is kept, so a failure says why the best one failed too, not only the fallback
    const why: string[] = [];
    let last = "no image model answered";
    const note = (s: string) => { why.push(s); last = why.join("; "); };
    for (const m of IMAGE_MODELS) {
      if (o.signal?.aborted) return degrade("nvidia: stopped");
      const timeout = AbortSignal.timeout(60_000);
      const res = await fetch(`${BASE}/${m.model}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.slice(0, MAX_IMAGE_PROMPT), width: m.width, height: m.height, steps: m.steps }),
        signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout,
      }).catch((e: unknown) => ({ ok: false, status: 0, text: async () => (e instanceof Error ? e.message : "network error") }) as const);
      if (!res.ok) {
        note(`${m.model}: HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
        continue;
      }
      const p = Reply.safeParse(await (res as Response).json().catch(() => null));
      if (!p.success) { note(`${m.model}: unreadable reply`); continue; }
      const a = p.data.artifacts[0];
      // a refused prompt is refused for its words: the caller tries softer words at once, instead of waiting a minute on the next model
      // (seen 2026-12-02: flux.1-schnell then ran into its 60 s timeout, twice per picture, so a blueprint took over two minutes to fail)
      if (a.finishReason === "CONTENT_FILTERED") return degrade(`nvidia: ${[...why, `${m.model}: the picture was filtered`].join("; ")}`);
      if (a.finishReason !== "SUCCESS") { note(`${m.model}: the picture failed`); continue; }
      if (a.base64.length < 100) { note(`${m.model}: an empty picture`); continue; }
      return { ok: true as const, data: { jpeg: a.base64, model: m.model, width: m.width, height: m.height } };
    }
    return degrade(`nvidia: ${last}`);
  });
}
