import { z } from "zod";
import { MAX_CLIP_B64, checkClip } from "@/lib/computer/camera-clip";
import { getSession, hasSession } from "@/lib/computer/session";
import { findWorkbench, workbench } from "@/lib/computer/workbench";
import { closeBrowser } from "@/lib/integrations/kbrowser";
import { allow } from "@/lib/research/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
const Body = z.object({ sessionId: z.string().uuid().optional(), mime: z.string().max(80), data: z.string().max(MAX_CLIP_B64) });
const Sid = z.string().uuid();

/**
 * The test camera's clip. The person records a few seconds of their hand in their own browser (MediaRecorder) and sends it here; a shinigami's
 * `camera` tool then plays it as the cloud browser's webcam, so a hand-tracking app is tested on a real hand. Memory only, per conversation.
 */
export async function POST(req: Request): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_CLIP_B64 + 4096) return Response.json({ error: "the clip is too large: record 4 to 6 seconds at 480p or less" }, { status: 413 });
  if (!allow(`camera:${ipOf(req)}`, Date.now(), 6)) return Response.json({ error: "slow down: 6 clips per minute" }, { status: 429, headers: { "Retry-After": "30" } });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  const checked = checkClip(parsed.data.mime, parsed.data.data);
  if (!checked.ok) return Response.json({ error: checked.why }, { status: 400 });
  // a clip recorded before the first message starts the conversation, so the chat continues in the same one
  const sid = parsed.data.sessionId && hasSession(parsed.data.sessionId) ? parsed.data.sessionId : getSession(undefined, closeBrowser).id;
  workbench(sid).camera = { ...checked.clip, at: Date.now() };
  return Response.json({ ok: true, sessionId: sid, mime: checked.clip.mime, kb: Math.round((checked.clip.data.length * 3) / 4 / 1024) }, { headers: { "x-session-id": sid } });
}

export async function GET(req: Request): Promise<Response> {
  const sid = Sid.safeParse(new URL(req.url).searchParams.get("sessionId"));
  if (!sid.success) return Response.json({ error: "sessionId required" }, { status: 400 });
  const c = findWorkbench(sid.data)?.camera;
  return Response.json({ clip: c ? { mime: c.mime, kb: Math.round((c.data.length * 3) / 4 / 1024), at: c.at } : null });
}

export async function DELETE(req: Request): Promise<Response> {
  const sid = Sid.safeParse(new URL(req.url).searchParams.get("sessionId"));
  if (!sid.success) return Response.json({ error: "sessionId required" }, { status: 400 });
  const w = findWorkbench(sid.data);
  if (w) w.camera = null;
  return Response.json({ ok: true });
}
