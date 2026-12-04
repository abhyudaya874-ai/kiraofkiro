import { mergeStreams } from "@/lib/swarm/tree/merge";
import type { Blueprint, Screen } from "./blueprint";
import { ensureVm, type Deps, type SubCtx } from "./ctx";
import type { CEvent } from "./events";
import { showLive } from "./live-view";
import { callModel } from "./model";
import { buildKey } from "./preview";
import { scaffold, type Project } from "./scaffold";
import { extractModule, repairMessages, screenMessages } from "./screen-writer";
import type { Session } from "./session";
import { checkModule, fixJsxHabits, importsOf, isFatal } from "./web-lint";
import { RECIPE_IDS, recipeCode, type RecipeId } from "./craft";
import { findWorkbench, recordBuild } from "./workbench";

/** Files written at once: the cloud computer's shell takes a few calls in parallel, not a dozen. */
const AT_ONCE = 3;
/** Screens written at once: two keeps a team inside one free model's minute while it still halves the wait. */
export const SCREENS_AT_ONCE = 2;
/** A screen is a long reply: room to write it, and time for a slow free model to finish it. */
const SCREEN_TOKENS = 4500;
const SCREEN_MODEL_MS = 100_000;

type Vm = NonNullable<Session["vm"]>;

/**
 * One file of the project: always into the person's preview (served from this server, so it works with no cloud computer), and into the
 * cloud computer when one is up, where the live browser shows it. False when the computer was up and refused the write.
 */
async function* putFile(ctx: SubCtx, vm: Vm | null, path: string, content: string, agent = ctx.agent): AsyncGenerator<CEvent, boolean> {
  const key = buildKey(path);
  if (!key) return false;
  // the preview is the person's app: it gets the file whatever the cloud computer does (a computer opened later is given every file)
  recordBuild(ctx.session.id, key, content);
  const w = vm ? await ctx.deps.term.write(vm.id, path, content).catch(() => null) : null;
  if (w?.ok) {
    yield { kind: "file", agent, id: `${agent}-${key}`, path: w.data.path, created: w.data.created, adds: w.data.adds, removes: w.data.removes, preview: content.slice(0, 600), mode: "write" };
    yield* showLive({ ...ctx, agent }, vm!, path);
  } else {
    yield { kind: "file", agent, id: `${agent}-${key}`, path: `/workspace/${key}`, created: true, adds: content.split("\n").length, removes: 0, preview: content.slice(0, 600), mode: "write" };
  }
  return true;
}

/**
 * Writes the project of a blueprint (lib/computer/scaffold.ts), so the app is on screen in its own look before any model writes a line.
 * With no cloud computer the files still go to the person's preview and the build goes on there (the live browser and the design check
 * need the computer, the app does not). Null only when the computer was up and refused the files.
 */
export async function* writeProject(ctx: SubCtx, b: Blueprint, o: Parameters<typeof scaffold>[1] = {}): AsyncGenerator<CEvent, Project | null> {
  const { agent, session } = ctx;
  const id = `${agent}-project`;
  const p = scaffold(b, o);
  const n = Object.keys(p.files).length;
  yield { kind: "step", agent, id, label: `Setting up the project: ${n} files`, state: "running", detail: `/workspace/${p.dir}` };
  const t0 = Date.now();
  const vm = yield* ensureVm(ctx);
  const entries = Object.entries(p.files);
  const failed: string[] = [];
  for (let i = 0; i < entries.length; i += AT_ONCE) {
    if (ctx.signal?.aborted) return null;
    const batch = entries.slice(i, i + AT_ONCE);
    // the writes of a batch go at once; their events come after, in order
    const done = await Promise.all(batch.map(async ([path, content]) => {
      const events: CEvent[] = [];
      const g = putFile({ ...ctx, interactive: false }, vm, path, content);
      for (;;) {
        const r = await g.next();
        if (r.done) return { path, ok: r.value, events };
        events.push(r.value);
      }
    }));
    for (const d of done) {
      for (const e of d.events) yield e;
      if (!d.ok) failed.push(d.path);
    }
  }
  if (failed.length) {
    yield { kind: "step", agent, id, label: "Setting up the project", state: "error", detail: `could not write ${failed.slice(0, 3).join(", ")}`, ms: Date.now() - t0 };
    return null;
  }
  session.project = { dir: p.dir, blueprint: b.id };
  const where = vm ? `/workspace/${p.dir}` : "the preview only: the cloud computer could not start";
  yield { kind: "step", agent, id, label: `Set up the project: ${n} files`, state: "ok", detail: `${where} · ${p.font} · ${p.palette.bg}, ${p.palette.accent}`, ms: Date.now() - t0 };
  // the person sees the app's own page in the live browser at once
  if (vm) yield* showLive(ctx, vm, `${p.dir}/index.html`);
  return p;
}

export interface ScreenResult {
  n: number;
  /** A model wrote it and it passed the checks; false: the screen kept what it had (the placeholder, or the version before a fix). */
  ok: boolean;
  model?: string;
  why?: string;
  /** Problems that did not stop it working (it looks unfinished somewhere), as the checks said them. */
  notes: string[];
  chars: number;
}

/**
 * One screen: one model call writes the module, code checks it (it compiles, imports what exists, is THE KIT's htm, exports the screen),
 * one repair call gets the problems when there are any, and a module that still would not work is never written: the screen keeps what it
 * had, so the app always opens. `fixes` (with the screen's code now) is a fix pass after the design check.
 */
async function* writeScreen(ctx: SubCtx, vm: Vm | null, b: Blueprint, p: Project, s: Screen, o: { fixes?: readonly string[]; improve?: string; builder: string }): AsyncGenerator<CEvent, ScreenResult> {
  const { deps } = ctx;
  const agent = o.builder;
  const path = `${p.dir}/screens/s${s.n}.js`;
  const id = `${agent}-s${s.n}${o.fixes ? "-fix" : ""}`;
  const label = `${o.fixes ? "Fixing" : "Writing"} screen ${s.n}: ${s.title}`;
  yield { kind: "step", agent, id, label, state: "running" };
  const t0 = Date.now();
  const built = () => findWorkbench(ctx.session.id)?.build ?? {};
  // Every recipe can be a part of the project: one a screen imports that the project does not have yet (the parts are capped, and models
  // reach for the ones they know) is written when the screen is, so for the checks it already counts as there.
  const known = Object.fromEntries(RECIPE_IDS.filter((id) => id !== "ai" || !!p.ai).map((id) => [`${p.dir}/parts/${id}.js`, ""]));
  const files = () => ({ ...known, ...built() });
  const previous = o.fixes ? built()[path] : undefined;
  const asked = screenMessages({ b, s, p, ...(previous ? { previous } : {}), ...(o.fixes ? { fixes: o.fixes } : {}), ...(o.improve ? { improve: o.improve } : {}) });
  // the JSX habits models bring into htm are rewritten by code first: they are the commonest way a screen breaks
  const moduleOf = (text: string | null | undefined) => { const m = extractModule(text ?? null); return m ? fixJsxHabits(m).code : null; };
  // A reply whose module would not load (raw JSX, a syntax error) is refused, so the call goes on to the next model at once. Seen
  // 2026-12-03 in a Battle: a team's model wrote screen 2 in JSX twice, repair included, and the screen kept its placeholder.
  const loads = (t: string) => { const m = moduleOf(t); return !!m && !checkModule(path, m, files()).some(isFatal); };
  const call = (messages: typeof asked) => callModel(agent, messages, deps.model, { signal: ctx.signal, round: s.n, maxTokens: SCREEN_TOKENS, modelTimeoutMs: SCREEN_MODEL_MS, firstWordMs: 30_000, accept: loads });
  const fail = function* (why: string): Generator<CEvent, ScreenResult> {
    yield { kind: "step", agent, id, label, state: "error", detail: why.slice(0, 160), ms: Date.now() - t0 };
    return { n: s.n, ok: false, why, notes: [], chars: 0 };
  };
  const first = yield* call(asked);
  // no model's module loaded: the last one refused is still worth one repair
  let code = first.ok ? moduleOf(first.text) : moduleOf(first.rejected);
  if (!code) return yield* fail(first.ok ? "the reply had no module in it" : first.error);
  let model = first.ok ? first.model : undefined;
  let problems = checkModule(path, code, files());
  if (problems.length && !ctx.signal?.aborted) {
    // once: the model sees what is wrong with its own module
    const again = yield* call(repairMessages(asked, code, problems));
    const fixed = again.ok ? moduleOf(again.text) : moduleOf(again.rejected);
    const after = fixed ? checkModule(path, fixed, files()) : null;
    // the repair is kept when it is no worse: nothing fatal left, and no more problems than before
    if (fixed && after && !after.some(isFatal) && (after.length <= problems.length || problems.some(isFatal))) {
      code = fixed;
      problems = after;
      model = again.ok ? again.model : model;
    }
  }
  const fatal = problems.filter(isFatal);
  if (fatal.length) return yield* fail(`kept the screen as it was: ${fatal[0]}`);
  // the parts it imports that the project did not have yet, before the screen itself, so it never loads without them
  for (const spec of importsOf(code)) {
    const id = /^@app\/parts\/([a-z]+)\.js$/.exec(spec)?.[1] as RecipeId | undefined;
    const key = id ? `${p.dir}/parts/${id}.js` : null;
    if (!id || !key || key in built() || !(RECIPE_IDS as readonly string[]).includes(id)) continue;
    yield* putFile(ctx, vm, key, `${recipeCode(id, p.ai)}\n`, agent);
  }
  const wrote = yield* putFile(ctx, vm, path, code, agent);
  if (!wrote) return yield* fail("the cloud computer refused the file");
  yield { kind: "step", agent, id, label: label.replace(/^Writing/, "Wrote").replace(/^Fixing/, "Fixed"), state: "ok", detail: `${model ?? "model"} · ${(code.length / 1024).toFixed(1)} KB${problems.length ? ` · ${problems.length} to polish` : ""}`, ms: Date.now() - t0 };
  return { n: s.n, ok: true, ...(model ? { model } : {}), notes: problems, chars: code.length };
}

/**
 * Builds every screen of an approved blueprint in its project, a model call per screen, SCREENS_AT_ONCE at a time, under one builder row
 * the person sees. `fixes` (by screen number) makes it a fix pass for those screens only. The app opens whatever happens: a screen no model
 * could write keeps its placeholder.
 */
export async function* buildScreens(ctx: SubCtx, deps: Deps, b: Blueprint, p: Project, o: { fixes?: Readonly<Record<number, readonly string[]>>; improve?: string; builder: string; parallel?: number }): AsyncGenerator<CEvent, ScreenResult[]> {
  const c: SubCtx = { ...ctx, deps };
  const vm = ctx.session.vm ? yield* ensureVm(c) : null;
  const which = b.screens.filter((s) => !o.fixes || o.fixes[s.n]?.length);
  const settled = yield* mergeStreams(which.map((s) => () => writeScreen(c, vm, b, p, s, { builder: o.builder, ...(o.fixes ? { fixes: o.fixes[s.n] } : {}), ...(o.improve ? { improve: o.improve } : {}) })), Math.max(1, Math.min(4, o.parallel ?? SCREENS_AT_ONCE)));
  return settled.map((r, i) => (r.ok ? r.value : { n: which[i].n, ok: false, why: r.error, notes: [], chars: 0 }));
}

/**
 * Pure. The answer when the app is built but no model could write one (every free model busy): the link, and each screen with what it
 * does. Fixed words, so the person always gets their app.
 */
export function builtAnswer(b: Pick<Blueprint, "title" | "pitch" | "screens">, rows: readonly ScreenResult[], link: string, scores?: string): string {
  const lines = b.screens.map((s) => {
    const r = rows.find((x) => x.n === s.n);
    return `${s.n}. [${s.title}](${link}#s${s.n}): ${s.shows}${r && !r.ok ? " (still a placeholder)" : r?.model ? ` (written by ${r.model})` : ""}`;
  });
  const written = rows.filter((r) => r.ok).length;
  return [
    `**${b.title}** is built: [open it](${link}). ${b.pitch}`,
    `${written} of ${b.screens.length} screens written by the models, each checked by code before it was saved.`,
    lines.join("\n"),
    scores ? `Design check against the blueprint pictures: ${scores}.` : "",
  ].filter(Boolean).join("\n\n");
}

/** Pure. A contest's teams' apps, best first: each team's link, how many screens it wrote, and its design check. */
export function teamApps(teams: readonly { name: string; winner: boolean; build?: { link: string; written: number; total: number; scores: string } | null }[]): string {
  const lines = teams.flatMap((t) => (t.build ? [`- **${t.name}**${t.winner ? " (winner)" : ""}: [open its app](${t.build.link}) · ${t.build.written} of ${t.build.total} screens written${t.build.scores ? ` · design check ${t.build.scores}` : ""}`] : []));
  return lines.length ? `\n\n**Every team's app:**\n${lines.join("\n")}` : "";
}

/** Pure. What the build did, for the planner's answer: each screen, who wrote it, and where the person opens the app. */
export function buildReport(b: Pick<Blueprint, "title" | "screens">, p: Pick<Project, "dir">, rows: readonly ScreenResult[], link: string): string {
  const lines = b.screens.map((s) => {
    const r = rows.find((x) => x.n === s.n);
    if (!r) return `${s.n}. ${s.title}: not built`;
    return r.ok ? `${s.n}. ${s.title}: written${r.model ? ` by ${r.model}` : ""}${r.notes.length ? ` (still to polish: ${r.notes[0]})` : ""}` : `${s.n}. ${s.title}: kept as a placeholder (${r.why ?? "no model wrote it"})`;
  });
  const ok = rows.filter((r) => r.ok).length;
  return `THE BUILD of "${b.title}" in /workspace/${p.dir}, screen by screen from the approved blueprint: ${ok} of ${b.screens.length} screens written.\n${lines.join("\n")}\nThe person opens it at ${link} (screen N at ${link}#sN).`;
}
