import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { CHECKS_VERSION, autoReply, entryOf, grade, judgePrompt, observe, parseJudge, pickCases, repairMessage, unreachable, type BuildCase, type Graded, type Judge } from "@/lib/computer/acceptance";
import { defaultDeps, type Deps } from "@/lib/computer/ctx";
import type { CEvent } from "@/lib/computer/events";
import { runMain } from "@/lib/computer/main-agent";
import { modelDepsFor, roundsFor, type Level } from "@/lib/computer/models";
import { applyCEvent, newRun } from "@/lib/computer/run";
import { endSession, getSession, type Session } from "@/lib/computer/session";
import { findWorkbench } from "@/lib/computer/workbench";
import { publicBase } from "@/lib/env";
import { closeBrowser, openBrowser, probeApp, type LiveBrowser } from "@/lib/integrations/kbrowser";

/**
 * Can the team rebuild every Kiroween winner, and every hybrid pair? Each case (lib/computer/acceptance.ts buildCases) is sent as a person
 * would type it, the built page is opened in a fresh browser and used like a person (probeApp), and it is graded on its checks. A failed
 * build gets the check's findings back as a follow-up message, like a person reporting a bug, up to BUILD_TRIES attempts; the last attempt
 * runs at the top level. Reports go to .vitest/live/<case>.json (+ .jpg); `node scripts/winners-scoreboard.mjs` turns them into the table.
 *
 *   BUILD_CASES=all|winners|hybrids|<name>,...   which cases (default: impulsekit)
 *   BUILD_VIA=auto|http|local   http: POST /api/agent on the running app (BUILD_BASE, default http://localhost:3123) and check the public
 *                               preview link, AI PROXY included; local: run the planner in this process and check the page inside its own
 *                               cloud computer (no AI PROXY there). auto: http when PUBLIC_URL answers.
 *   BUILD_LEVEL=high  BUILD_TRIES=3  BUILD_PARALLEL=2  BUILD_FRESH=1 (rebuild cases that already passed)
 */
const env = process.env;
const level = (env.BUILD_LEVEL ?? "high") as Level;
const TRIES = Math.max(1, Math.min(5, Number(env.BUILD_TRIES ?? 3)));
const BASE = (env.BUILD_BASE ?? "http://localhost:3123").replace(/\/+$/, "");
const PORT = 8765;
const DIR = ".vitest/live";
const picked = pickCases(env.BUILD_CASES ?? "impulsekit");
if (picked.unknown.length) throw new Error(`unknown BUILD_CASES: ${picked.unknown.join(", ")}`);

async function reachable(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return r.status < 500;
  } catch {
    return false;
  }
}
const via: "http" | "local" = env.BUILD_VIA === "http" || env.BUILD_VIA === "local" ? env.BUILD_VIA : (await reachable(`${publicBase()}/api/capabilities`)) && (await reachable(`${BASE}/api/capabilities`)) ? "http" : "local";
console.log(`build check: ${picked.cases.length} case(s) via ${via}, level ${level}, ${TRIES} tries`);

interface Turn { answer: string; error: string | null; agents: string[]; written: string[]; pause: Parameters<typeof autoReply>[0] | null }

/** One conversation with the team, however it is reached. */
interface Driver {
  sid: () => string | null;
  turn: (message: string, level: Level, log: (s: string) => void) => Promise<Turn>;
  /** The browser to check the page in and the URL it opens, for a path under /workspace. */
  target: (entry: string) => Promise<{ browser: LiveBrowser; url: string; close: () => Promise<void> } | { error: string }>;
  end: () => Promise<void>;
}

function absorb(events: CEvent[], message: string): Turn {
  let run = newRun("live", message);
  const written: string[] = [];
  let pause: Turn["pause"] = null;
  for (const e of events) {
    run = applyCEvent(run, e);
    if (e.kind === "file" && e.mode !== "read") written.push(e.path);
    if (e.kind === "approval") pause = { kind: "approval", recommend: e.recommend };
    if (e.kind === "handoff") pause = { kind: "handoff" };
    if (e.kind === "blueprint") pause = { kind: "blueprint" };
  }
  return { answer: run.answer, error: run.error ?? null, agents: run.agents.map((a) => `${a.title}:${a.state}`), written, pause };
}

async function* sse(res: Response): AsyncGenerator<CEvent> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    for (let i = buf.indexOf("\n\n"); i >= 0; i = buf.indexOf("\n\n")) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      for (const line of chunk.split("\n")) if (line.startsWith("data: ")) { try { yield JSON.parse(line.slice(6)) as CEvent; } catch { /* a torn line */ } }
    }
  }
}

function httpDriver(): Driver {
  let sid: string | null = null;
  return {
    sid: () => sid,
    async turn(message, lv, log) {
      for (let wait = 0; ; wait++) {
        const res = await fetch(`${BASE}/api/agent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, ...(sid ? { sessionId: sid } : {}), model: { level: lv }, helper: lv }) });
        if ((res.status === 429 || res.status === 409) && wait < 8) {
          const after = Math.min(120, Number(res.headers.get("retry-after") ?? 30));
          log(`  (${res.status}, waiting ${after}s)`);
          await new Promise((r) => setTimeout(r, after * 1000));
          continue;
        }
        if (!res.ok) throw new Error(`POST /api/agent: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
        sid = res.headers.get("x-session-id") ?? sid;
        const events: CEvent[] = [];
        for await (const e of sse(res)) {
          events.push(e);
          const line = fmt(e);
          if (line) log(line);
        }
        return absorb(events, message);
      }
    },
    async target(entry) {
      if (!sid) return { error: "no conversation" };
      const b = await openBrowser();
      if (!b.ok) return { error: b.reason };
      return { browser: b.data, url: `${publicBase()}/preview/${sid}/${entry}`, close: () => closeBrowser(b.data.id) };
    },
    async end() {
      if (sid) await fetch(`${BASE}/api/agent?sessionId=${sid}`, { method: "DELETE" }).catch(() => undefined);
    },
  };
}

function localDriver(): Driver {
  const session: Session = getSession(undefined, closeBrowser);
  return {
    sid: () => session.id,
    async turn(message, lv, log) {
      const deps: Deps = { ...defaultDeps, model: modelDepsFor(defaultDeps.model, { level: lv }), helperModel: modelDepsFor(defaultDeps.model, { level: lv }) };
      const events: CEvent[] = [];
      for await (const e of runMain(session, { prompt: message, attachments: [], path: "/", pageContext: null, maxRounds: roundsFor({ level: lv }) + 2, interactive: false }, deps)) {
        events.push(e);
        const line = fmt(e);
        if (line) log(line);
      }
      const t = absorb(events, message);
      // the workbench knows every page a shinigami wrote, also those an earlier turn wrote
      return { ...t, written: [...Object.keys(findWorkbench(session.id)?.build ?? {}), ...t.written] };
    },
    async target(entry) {
      if (!session.vm) return { error: "the cloud computer is gone" };
      const dir = entry.includes("/") ? entry.slice(0, entry.lastIndexOf("/")) : ".";
      const served = await defaultDeps.term.serve(session.vm.id, `cd /workspace/${dir} && python3 -m http.server ${PORT}`, PORT);
      if (!served.ok) return { error: `could not serve it: ${served.reason}` };
      return { browser: session.vm, url: `http://localhost:${PORT}/${entry.slice(entry.lastIndexOf("/") + 1)}`, close: async () => undefined };
    },
    end: async () => { await endSession(session.id, closeBrowser); },
  };
}

interface Attempt { n: number; level: Level; seconds: number; entry: string | null; url: string | null; agents: string[]; error: string | null; answer: string; graded: Graded; judge: Judge | null; consoleErrors: string[] }

/** Checks the built page once: opens it, uses it, asks the vision judge, grades it. Never throws: a page that cannot be checked fails. */
async function check(d: Driver, c: BuildCase, t: Turn): Promise<{ entry: string | null; url: string | null; graded: Graded; judge: Judge | null; jpeg: string | null; consoleErrors: string[] }> {
  const entry = entryOf(t.answer, t.written);
  if (!entry) return { entry, url: null, graded: grade(c.checks, unreachable("no page was built"), null, t.answer), judge: null, jpeg: null, consoleErrors: [] };
  const where = await d.target(entry);
  if ("error" in where) return { entry, url: null, graded: grade(c.checks, unreachable(where.error), null, t.answer), judge: null, jpeg: null, consoleErrors: [] };
  try {
    const slow = c.checks.some((k) => k.id === "camera" || k.id === "webgl" || k.id === "map");
    const p = await probeApp(where.browser, where.url, { clip: null, settleMs: slow ? 7000 : 3500, afterMs: c.checks.some((k) => k.id === "ai") ? 7000 : 4000 });
    if (!p.ok) return { entry, url: where.url, graded: grade(c.checks, unreachable(p.reason), null, t.answer), judge: null, jpeg: null, consoleErrors: [] };
    const seen = p.data.jpeg ? await defaultDeps.vision([{ name: "built.jpg", mime: "image/jpeg", data: p.data.jpeg }], judgePrompt(c.idea), {}) : null;
    const judge = seen?.ok ? parseJudge(seen.data.text) : null;
    return { entry, url: where.url, graded: grade(c.checks, observe(p.data, via === "http"), judge, t.answer), judge, jpeg: p.data.jpeg, consoleErrors: p.data.consoleErrors };
  } finally {
    await where.close();
  }
}

function previous(path: string): { pass?: boolean; checksVersion?: number } | null {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

const file = (name: string) => `${DIR}/${name.replace(/[^a-z0-9+-]/gi, "_")}`;

describe.concurrent("rebuilds", () => {
  for (const c of picked.cases) {
    const before = previous(`${file(c.name)}.json`);
    const done = !env.BUILD_FRESH && before?.pass === true && before.checksVersion === CHECKS_VERSION;
    (done ? it.skip : it)(`builds: ${c.name}`, async () => {
      mkdirSync(DIR, { recursive: true });
      const d = via === "http" ? httpDriver() : localDriver();
      const t0 = Date.now();
      const log: string[] = [];
      // vitest holds a test's console until it ends, so the log is also written line by line: tail -f .vitest/live/<case>.log
      writeFileSync(`${file(c.name)}.log`, "");
      const say = (s: string) => { log.push(`${Math.round((Date.now() - t0) / 1000)}s ${s}`); appendFileSync(`${file(c.name)}.log`, `${log.at(-1)}\n`); };
      const attempts: Attempt[] = [];
      const report = () => ({ name: c.name, kind: c.kind, winners: c.winners, via, checksVersion: CHECKS_VERSION, prompt: c.prompt, pass: attempts.at(-1)?.graded.pass ?? false, tries: attempts.length, score: attempts.at(-1)?.graded.score ?? 0, seconds: Math.round((Date.now() - t0) / 1000), attempts, log });
      const save = () => writeFileSync(`${file(c.name)}.json`, JSON.stringify(report(), null, 2));
      try {
        let message = c.prompt;
        for (let n = 1; n <= TRIES; n++) {
          const lv: Level = n === TRIES && TRIES > 1 ? "ultra" : level;
          const ta = Date.now();
          say(`== attempt ${n} at ${lv}`);
          let t: Turn;
          try {
            t = await d.turn(message, lv, say);
            for (let k = 0; t.pause && k < 4; k++) {
              const reply = autoReply(t.pause);
              say(`  (stopped for the person; replying "${reply}")`);
              const next = await d.turn(reply, lv, say);
              t = { ...next, written: [...t.written, ...next.written] };
            }
          } catch (e) {
            t = { answer: "", error: e instanceof Error ? e.message : String(e), agents: [], written: [], pause: null };
          }
          const r = await check(d, c, t);
          if (r.jpeg) writeFileSync(`${file(c.name)}${n > 1 ? `.${n}` : ""}.jpg`, Buffer.from(r.jpeg, "base64"));
          attempts.push({ n, level: lv, seconds: Math.round((Date.now() - ta) / 1000), entry: r.entry, url: r.url, agents: t.agents, error: t.error, answer: t.answer.slice(0, 1500), graded: r.graded, judge: r.judge, consoleErrors: r.consoleErrors.slice(0, 8) });
          save();
          say(`== attempt ${n}: ${r.graded.pass ? "PASS" : "FAIL"} ${r.graded.score} ${r.graded.results.filter((x) => x.ok === false).map((x) => x.id).join(",")}`);
          if (r.graded.pass) break;
          message = repairMessage(r.entry, r.graded);
        }
      } finally {
        save();
        // the last screenshot is the case's picture
        const last = attempts.length > 1 ? `${file(c.name)}.${attempts.length}.jpg` : null;
        if (last && existsSync(last)) writeFileSync(`${file(c.name)}.jpg`, readFileSync(last));
        await d.end();
      }
    });
  }
});

/** One line of the log for an event, or null for the noisy ones. */
function fmt(e: CEvent): string | null {
  switch (e.kind) {
    case "agent": return e.state === "running" ? `+ ${e.title} (${e.id})` : `- ${e.title} ${e.state}${e.ms ? ` ${Math.round(e.ms / 1000)}s` : ""}`;
    case "step": return e.state === "running" ? null : `  ${e.agent}: ${e.label}${e.detail ? ` [${e.detail.slice(0, 120)}]` : ""} ${e.state}`;
    case "term": return e.state === "running" ? null : `  $ ${e.command.slice(0, 100)} -> ${e.exit ?? e.state}`;
    case "file": return e.mode === "read" ? null : `  wrote ${e.path} +${e.adds}`;
    case "spawn": return `  spawn ${e.child} ${e.decision}: ${e.why.slice(0, 100)}`;
    case "approval": return `  ${e.pal} asks: ${e.question.slice(0, 120)}`;
    case "message": return e.from === "main" ? null : `  ${e.from} -> ${e.to}: ${e.text.slice(0, 200).replace(/\s+/g, " ")}`;
    case "error": return `ERROR ${e.message}`;
    case "done": return `DONE ${e.model}`;
    default: return null;
  }
}
