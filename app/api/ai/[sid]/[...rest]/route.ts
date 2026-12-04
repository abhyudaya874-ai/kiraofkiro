import { CORS, ChatBody, authHeader, completion, completionStream, forwardHeaders, relayTarget, toOurs } from "@/lib/computer/ai-proxy";
import { defaultDeps } from "@/lib/computer/ctx";
import { callModel, type ModelResult } from "@/lib/computer/model";
import { findWorkbench, tokenMatches } from "@/lib/computer/workbench";
import { allow } from "@/lib/research/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

const SID = /^[0-9a-f-]{36}$/i;
const DAY_MS = 24 * 60 * 60_000;
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...CORS, ...extra } });
const fail = (message: string, status: number) => json({ error: { message, type: "kira_proxy" } }, status);

type Ctx = { params: Promise<{ sid: string; rest: string[] }> };

/**
 * One door for the apps the shinigami build:
 *   POST v1/chat/completions   OpenAI-compatible, answered by our free model roster (pictures go to our vision models)
 *   GET  v1/models             what to put in `model` (anything works; the roster decides)
 *   POST search                {"query"} -> cited web results (Tavily, Exa)
 *   ANY  relay/<ENV>/<path>    the person's own key for that service, added here and sent only to that service's origin
 * Every call needs the conversation's workbench token (Authorization: Bearer, or x-up-token). Our own keys never leave this server.
 */
async function handle(req: Request, ctx: Ctx): Promise<Response> {
  const { sid, rest } = await ctx.params;
  if (!SID.test(sid)) return fail("unknown app", 404);
  const bench = findWorkbench(sid);
  if (!bench) return fail("this conversation has expired; ask the team to rebuild the app", 410);
  if (!tokenMatches(bench, req.headers.get("x-up-token") ?? req.headers.get("authorization"))) return fail("missing or wrong token", 401);
  const now = Date.now();
  if (!allow(`ai:${sid}`, now, 30) || !allow(`ai-day:${sid}`, now, 500, DAY_MS)) return fail("rate limit: 30 calls a minute, 500 a day per app", 429);
  const [head, ...tail] = rest;

  if (head === "v1" && tail[0] === "models" && req.method === "GET") {
    return json({ object: "list", data: defaultDeps.model.models.map((m) => ({ id: m.model, object: "model", owned_by: m.provider })) });
  }

  if (head === "v1" && tail.join("/") === "chat/completions" && req.method === "POST") {
    const parsed = ChatBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail(parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), 400);
    const { messages, images, maxTokens } = toOurs(parsed.data);
    const id = `chatcmpl-${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
    const created = Math.floor(now / 1000);
    let text: string;
    let model: string;
    let prompt = 0;
    let out = 0;
    if (images.length) {
      const ask = messages.filter((m) => m.role !== "assistant").map((m) => m.content).join("\n").slice(-6000);
      const r = await defaultDeps.vision(images, ask, { signal: req.signal });
      if (!r.ok) return fail(`no vision model answered: ${r.reason}`, 503);
      text = r.data.text;
      model = `kira/${r.data.model}`;
    } else {
      const g = callModel("app", messages, defaultDeps.model, { signal: req.signal, maxTokens });
      let res: ModelResult;
      for (;;) {
        const n = await g.next();
        if (n.done) { res = n.value; break; }
      }
      if (!res.ok) return fail(res.error, 503);
      text = res.text;
      model = `kira/${res.model}`;
      prompt = res.usage.prompt;
      out = res.usage.completion;
    }
    if (parsed.data.stream) return new Response(completionStream({ id, created, model, text }), { headers: { ...CORS, "content-type": "text/event-stream", "cache-control": "no-store" } });
    return json(completion({ id, created, model, text, prompt, completion: out }));
  }

  if (head === "search" && req.method === "POST") {
    const q = (await req.json().catch(() => null)) as { query?: unknown } | null;
    const query = typeof q?.query === "string" ? q.query.trim().slice(0, 300) : "";
    if (query.length < 2) return fail('send {"query":"..."}', 400);
    for (const s of defaultDeps.search) {
      const r = await s.run(query, req.signal, 6);
      if (r.ok) return json({ query, results: r.data.map((w) => ({ title: w.title, url: w.url, snippet: w.snippet, published: w.publishedDate })) });
    }
    return fail("no search provider answered", 503);
  }

  if (head === "relay" && tail.length >= 1) {
    const [env, ...path] = tail;
    const key = bench.keys[env];
    if (!key) return fail(`the person has not given ${env}`, 404);
    const target = relayTarget(key, path, new URL(req.url).search);
    if (!target) return fail("that path leaves the service's own API", 400);
    const headers = forwardHeaders(req.headers);
    const [name, value] = authHeader(key);
    headers.set(name, value);
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
    if (body && body.byteLength > 4_000_000) return fail("request body over 4 MB", 413);
    try {
      const r = await fetch(target, { method: req.method, headers, body, redirect: "manual", signal: AbortSignal.any([req.signal, AbortSignal.timeout(90_000)]) });
      const type = r.headers.get("content-type") ?? "application/octet-stream";
      return new Response(r.body, { status: r.status, headers: { ...CORS, "content-type": type, "cache-control": "no-store" } });
    } catch (e) {
      return fail(`${key.service} did not answer: ${e instanceof Error ? e.message : "network error"}`, 502);
    }
  }

  return fail("unknown endpoint: use v1/chat/completions, v1/models, search or relay/<ENV>/...", 404);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
