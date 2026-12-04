import { findSession } from "@/lib/computer/session";
import { buildKey, resolvePreview, typeFor } from "@/lib/computer/preview";
import { findWorkbench } from "@/lib/computer/workbench";
import { readFileInVm } from "@/lib/integrations/kterm";
import { allow } from "@/lib/research/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
const SID = /^[0-9a-f-]{36}$/i;

/**
 * Serves what the shinigami built, in the person's OWN browser, so a webcam app can be tried with their real camera (the cloud browser has none).
 * Same origin on purpose: a sandboxed or opaque origin is refused camera access by the browser. The files are the ones shinigami wrote through the
 * terminal (kept on the conversation's workbench for hours, after the cloud computer has closed); while the computer is still running, a file
 * a build step produced (dist/) is read from it.
 */
export async function GET(req: Request, ctx: { params: Promise<{ sid: string; path?: string[] }> }): Promise<Response> {
  const { sid, path = [] } = await ctx.params;
  if (!SID.test(sid)) return new Response("not found", { status: 404 });
  if (!allow(`preview:${ipOf(req)}`, Date.now(), 240)) return new Response("slow down", { status: 429, headers: { "Retry-After": "20" } });
  const bench = findWorkbench(sid);
  const files = bench?.build ?? {};
  let key = resolvePreview(files, path);
  let body = key ? files[key] : undefined;
  if (body === undefined) {
    // not written by a shinigami: a file a build produced, from the cloud computer while it is still on
    const raw = buildKey(path.map((p) => decodeURIComponent(p)).join("/") || "index.html");
    const vm = findSession(sid)?.vm;
    if (raw && vm) {
      for (const k of [raw, `${raw.replace(/\/$/, "")}/index.html`]) {
        const r = await readFileInVm(vm.id, `/workspace/${k}`);
        if (r.ok) {
          key = k;
          body = r.data;
          break;
        }
      }
    }
  }
  if (body === undefined || !key) {
    const list = Object.keys(files).filter((k) => k.endsWith(".html")).slice(0, 20);
    return new Response(list.length ? `Nothing at that path. Built pages:\n${list.map((k) => `/preview/${sid}/${k}`).join("\n")}` : "Nothing has been built in this conversation yet (or it expired).", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  // a folder link without the slash: send the browser to the slash, so relative paths in the page resolve inside the folder
  const asked = path.join("/");
  if (key.endsWith("index.html") && asked && !asked.endsWith("index.html") && !new URL(req.url).pathname.endsWith("/")) {
    return Response.redirect(new URL(`${new URL(req.url).pathname}/`, req.url), 308);
  }
  return new Response(body, {
    headers: {
      "content-type": typeFor(key),
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
      "permissions-policy": "camera=(self), microphone=(self), fullscreen=(self)",
    },
  });
}
