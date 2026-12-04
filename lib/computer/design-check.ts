import type { InImage } from "@/lib/integrations/vision";
import { getBlueprint, getPicture } from "./blueprint-store";
import { ensureVm, type SubCtx } from "./ctx";
import { COMPARE_TOKENS, compareInstruction, compareReport, drawnScreens, readComparison, screenAddress, worstScore, type Compared } from "./design";
import type { CEvent } from "./events";
import { vmAddress } from "./live-view";

export type CompareResult = { ok: true; rows: Compared[]; worst: number; report: string; model: string } | { ok: false; why: string };

/**
 * Compares the app at `url` with the pictures of the blueprint this conversation is building: each screen is opened at its own address in
 * the cloud browser (the person watches it in the live view), screenshotted, and sent with its picture to a vision model in one call, which
 * scores every screen and lists the fixes. `which` limits it to some screens (1-based); default all drawn ones.
 */
export async function* compareBuild(ctx: SubCtx, url: string, which?: readonly number[]): AsyncGenerator<CEvent, CompareResult> {
  const { session, deps } = ctx;
  const b = session.building ? getBlueprint(session.building) : null;
  if (!b) return { ok: false, why: "this conversation has no approved blueprint with pictures to compare with" };
  const shown = drawnScreens(b).filter((s) => (!which?.length || which.includes(s.n)) && getPicture(b.id, s.key));
  if (!shown.length) return { ok: false, why: which?.length ? `the blueprint has no picture for screen ${which.join(", ")}` : "the blueprint has no pictures to compare with" };
  const vm = yield* ensureVm(ctx);
  if (!vm) return { ok: false, why: "the cloud computer could not start" };
  const at = await vmAddress(session, deps, vm.id, url);
  const images: InImage[] = [];
  const pairs: typeof shown = [];
  const missed: string[] = [];
  for (const s of shown) {
    if (ctx.signal?.aborted) return { ok: false, why: "cancelled" };
    const shot = await deps.vm.screenshot(vm, screenAddress(at, s.n, shown.length > 1));
    if (!shot.ok) {
      missed.push(`screen ${s.n}: ${shot.reason}`);
      continue;
    }
    yield { kind: "page", url: shot.data.url, title: shot.data.title };
    images.push({ name: `design-${s.n}.jpg`, mime: "image/jpeg", data: getPicture(b.id, s.key)!.jpeg.toString("base64") }, { name: `build-${s.n}.jpg`, mime: "image/jpeg", data: shot.data.jpeg });
    pairs.push(s);
  }
  if (!pairs.length) return { ok: false, why: `no screenshot could be taken (${missed.join("; ").slice(0, 300)})` };
  const seen = await deps.vision(images, compareInstruction(b, pairs), { signal: ctx.signal, maxTokens: COMPARE_TOKENS });
  if (!seen.ok) return { ok: false, why: `no vision model could compare them: ${seen.reason}` };
  const rows = readComparison(seen.data.text, pairs.map((s) => s.n));
  if (!rows) return { ok: false, why: "the vision model's answer had no scores" };
  const report = compareReport(b, rows) + (missed.length ? `\nNot compared (no screenshot): ${missed.join("; ").slice(0, 300)}` : "");
  return { ok: true, rows, worst: worstScore(rows), report, model: seen.data.model };
}

/** Pure. The step detail for a comparison: each screen's score. */
export const scoresLine = (rows: readonly Compared[]): string => rows.map((r) => `screen ${r.n}: ${r.score}/10`).join(", ");
