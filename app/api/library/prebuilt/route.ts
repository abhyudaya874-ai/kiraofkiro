import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { defaultDeps, ensureVm } from "@/lib/computer/ctx";
import { LIVE_BASE, liveServer } from "@/lib/computer/live-view";
import { PREBUILT_KIT, findPrebuilt, prebuiltFiles, prebuiltPage } from "@/lib/computer/prebuilt";
import { getSession } from "@/lib/computer/session";
import { closeBrowser, gotoUrl } from "@/lib/integrations/kbrowser";
import { allow } from "@/lib/research/rate-limit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit
const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
const Body = z.object({ id: z.string().regex(/^[a-z0-9-]{2,40}$/), sessionId: z.string().uuid().optional() });

/**
 * Opens a prebuilt hybrid (lib/computer/prebuilt.ts) in the conversation's live cloud browser: the cloud computer is started (or reused), the
 * hybrid's files and the shared kit are copied into /workspace/prebuilt/, and the browser opens them from the computer's own static server.
 * The files come only from public/prebuilt/ and only for an id on the list. Nothing here moves money or calls a model.
 */
export async function POST(req: Request): Promise<Response> {
  if (!allow(`prebuilt:${ipOf(req)}`, Date.now(), 12)) return Response.json({ ok: false, error: "slow down: 12 opens a minute" }, { status: 429, headers: { "Retry-After": "10" } });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "bad request" }, { status: 400 });
  const p = findPrebuilt(parsed.data.id);
  if (!p) return Response.json({ ok: false, error: "no such hybrid" }, { status: 404 });
  const session = getSession(parsed.data.sessionId, closeBrowser);
  const headers = { "x-session-id": session.id };
  if (session.busy) return Response.json({ ok: false, sessionId: session.id, error: "Kira is still working in this conversation: stop it or wait" }, { status: 409, headers });
  const g = ensureVm({ agent: "browser-ui", session, deps: defaultDeps });
  let n = await g.next();
  while (!n.done) n = await g.next();
  const vm = n.value;
  if (!vm) return Response.json({ ok: false, sessionId: session.id, error: "could not start a cloud browser (is Kernel on?)" }, { status: 503, headers });
  const files = [...PREBUILT_KIT, ...prebuiltFiles(p.id)];
  const wrote = await Promise.all(files.map(async (f) => {
    const text = await readFile(join(process.cwd(), "public", f), "utf8").catch(() => null);
    if (text === null) return false;
    const r = await defaultDeps.term.write(vm.id, `/workspace/${f}`, text).catch(() => null);
    return !!r?.ok;
  }));
  if (wrote.some((ok) => !ok)) return Response.json({ ok: false, sessionId: session.id, liveViewUrl: vm.liveViewUrl, error: `could not copy ${wrote.filter((ok) => !ok).length} of ${files.length} files into the cloud computer` }, { status: 502, headers });
  if (!(await liveServer(session, defaultDeps, vm.id))) return Response.json({ ok: false, sessionId: session.id, liveViewUrl: vm.liveViewUrl, error: "the cloud computer's page server did not start" }, { status: 502, headers });
  const url = `${LIVE_BASE}/${prebuiltPage(p.id)}`;
  const went = await gotoUrl(vm, url);
  if (!went.ok) return Response.json({ ok: false, sessionId: session.id, liveViewUrl: vm.liveViewUrl, error: went.reason }, { status: 502, headers });
  session.livePath = prebuiltPage(p.id);
  session.lastUsed = Date.now();
  return Response.json({ ok: true, sessionId: session.id, liveViewUrl: vm.liveViewUrl, url }, { headers });
}
