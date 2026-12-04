import { workPath } from "@/lib/integrations/kterm";
import { PREVIEW_CHARS } from "./artifacts";
import { ensureVm, type SubCtx } from "./ctx";
import { diffLines, readRows } from "./diff";
import type { CEvent } from "./events";
import { callModel } from "./model";
import { REPEAT_NOTE, repeatState } from "./repeat";
import { buildTermMessages, describeTerm, parseTermAction, serveRefusal, type TermNote } from "./term-actions";
import { compareBuild, scoresLine } from "./design-check";
import { LIVE_BASE, showLive } from "./live-view";
import { buildKey, previewBase } from "./preview";
import { findWorkbench, recordBuild } from "./workbench";
import { lintNote, lintWeb } from "./web-lint";

const MAX_STEPS = 14;
const tail = (s: string, n: number) => (s.length > n ? `…${s.slice(-n)}` : s);

/**
 * The terminal subagent: a shell in the session's cloud VM. It can run commands, write/read files and start servers
 * (which the browser agent can then open at http://localhost:<port> inside the same VM). Never touches this machine.
 */
export async function* runTerminalAgent(ctx: SubCtx, task: string): AsyncGenerator<CEvent, string> {
  const { agent, deps } = ctx;
  let vm = yield* ensureVm(ctx);
  if (!vm) return "I could not start the cloud computer.";
  const notes: TermNote[] = [];
  const sigs: string[] = [];
  let invalid = 0;

  /** Stopped part way (a Battle team's time is up): the commands that ran and what they printed are still worth handing back. */
  const stopped = () => {
    const ran = notes.filter((x) => !x.did.startsWith("("));
    return ran.length ? `Stopped before finishing, out of time. Done so far: ${ran.slice(-4).map((x) => `${x.did} => ${x.result.slice(0, 300).replace(/\s+/g, " ")}`).join(" | ")}` : "Cancelled.";
  };

  for (let n = 1; n <= MAX_STEPS; n++) {
    if (ctx.signal?.aborted) return stopped();
    const res = yield* callModel(agent, buildTermMessages(task, notes, { compare: !!ctx.session.building }), deps.model, { signal: ctx.signal, round: n, maxTokens: 2400 });
    if (!res.ok) return ctx.signal?.aborted ? stopped() : `I could not decide the next step: ${res.error}`;
    const parsed = parseTermAction(res.text);
    if (!parsed.ok) {
      notes.push({ step: n, did: "(unusable reply)", result: parsed.error });
      if (++invalid >= 3) return "The model kept giving unusable replies, so I stopped.";
      continue;
    }
    invalid = 0;
    const a = parsed.action;
    const id = `${agent}-s${n}`;
    const label = describeTerm(a);
    if (a.action === "finish") {
      yield { kind: "step", agent, id, label, state: "ok" };
      return a.summary;
    }
    const sig = JSON.stringify(a);
    const rep = repeatState(sigs, sig);
    sigs.push(sig);
    if (rep === "stuck") return `I kept repeating "${label}" without progress. Recent: ${notes.slice(-2).map((x) => `${x.did} => ${x.result.slice(0, 160).replace(/\n/g, " ")}`).join(" | ")}`;
    yield { kind: "step", agent, id, label, state: "running" };
    // the computer can close under a long build: ask again (cached for 15 s), and a new one comes back with the files built so far
    vm = (yield* ensureVm(ctx)) ?? vm;
    const t0 = Date.now();
    let error: string | null = null;
    let result = "";
    let scores: string | undefined;
    if (rep === "again") {
      yield { kind: "step", agent, id, label, state: "error", detail: "repeated", ms: 0 };
      notes.push({ step: n, did: label, result: REPEAT_NOTE });
      continue;
    }

    switch (a.action) {
      case "run":
      case "serve": {
        const command = a.command;
        const refused = a.action === "serve" ? serveRefusal(a.port) : null;
        if (refused) {
          error = refused;
          break;
        }
        yield { kind: "term", agent, id, command: a.action === "serve" ? `${command}   # serve :${a.port}` : command, state: "running" };
        const r = a.action === "run" ? await deps.term.exec(vm.id, command, a.timeout ?? 90) : await deps.term.serve(vm.id, command, a.port);
        if (!r.ok) {
          error = r.reason;
          yield { kind: "term", agent, id, command, state: "error", out: r.reason, ms: Date.now() - t0 };
        } else {
          const bad = r.data.exit !== 0;
          if (bad) error = `exit ${r.data.exit}`;
          yield { kind: "term", agent, id, command, state: bad ? "error" : "ok", out: r.data.out, exit: r.data.exit, ms: r.data.ms || Date.now() - t0 };
          result = `exit ${r.data.exit}\n${tail(r.data.out, 1500)}`;
        }
        break;
      }
      case "write": {
        const r = await deps.term.write(vm.id, a.path, a.content);
        if (!r.ok) error = r.reason;
        else {
          // what Mikami writes is served to the person's own browser too (/preview), like a created shinigami's files
          const key = buildKey(r.data.path);
          if (key) recordBuild(ctx.session.id, key, a.content);
          const lint = key ? lintNote(lintWeb(key, a.content, findWorkbench(ctx.session.id)?.build ?? {})) : "";
          result = `${r.data.created ? "created" : "updated"} ${r.data.path} (+${r.data.adds} -${r.data.removes})${key ? `; the person can open it at ${previewBase(deps.appUrl(), ctx.session.id)}/${key}, and inside this computer at ${LIVE_BASE}/${key}` : ""}${lint}`;
          const d = diffLines(r.data.before, a.content);
          yield { kind: "file", agent, id, path: r.data.path, created: r.data.created, adds: r.data.adds, removes: r.data.removes, preview: a.content.slice(0, PREVIEW_CHARS), patch: d.lines, cut: d.cut, mode: "write" };
          // the person watches the app change in the live browser as it is written
          yield* showLive(ctx, vm, r.data.path);
        }
        break;
      }
      case "read": {
        const r = await deps.term.read(vm.id, a.path);
        if (!r.ok) error = r.reason;
        else {
          result = tail(r.data, 1500);
          const v = readRows(r.data);
          yield { kind: "file", agent, id: `${id}-read`, path: workPath(a.path) ?? a.path, created: false, adds: 0, removes: 0, preview: r.data.slice(0, PREVIEW_CHARS), patch: v.lines, cut: v.cut, mode: "read" };
        }
        break;
      }
      case "compare": {
        const r = yield* compareBuild(ctx, a.url, a.screens);
        if (!r.ok) error = r.why;
        else {
          result = r.report;
          scores = scoresLine(r.rows);
        }
        break;
      }
    }
    yield { kind: "step", agent, id, label, state: error ? "error" : "ok", detail: error ?? scores, ms: Date.now() - t0 };
    notes.push({ step: n, did: label, result: error && !result ? `ERROR: ${error}` : result });
  }
  return `I used all ${MAX_STEPS} steps without finishing. Recent: ${notes.slice(-3).map((x) => `${x.did} => ${x.result.slice(0, 80).replace(/\n/g, " ")}`).join(" | ")}`;
}
