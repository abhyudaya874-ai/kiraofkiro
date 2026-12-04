import { isBuildRequest } from "./blueprint";
import { subagents, type Run } from "./run";

/**
 * The progress rings a running message shows, so it never looks frozen: the message as a whole ("build" for a build, "overall" for anything
 * else), and each agent's current step: the cloud computer starting, a blueprint being drawn, a reply still being written (a file, a command,
 * a task), a command still running, or any other step. Pure and client-safe: `seen` says when each ring first appeared (the screen remembers
 * it), `high` the furthest the whole-message ring has been, `now` is the clock, and every number is computed here.
 */
export type BarKind = "build" | "overall" | "blueprint" | "computer" | "writing" | "command" | "step";
export interface Bar {
  id: string;
  kind: BarKind;
  label: string;
  /** What is known for certain (3 files, 4.2 KB, 18 s). */
  detail?: string;
  /** 0 to 100. Time and size estimates stop short of 100 until the thing is really done. */
  pct: number;
  /** The agent it belongs to (absent for the message as a whole). */
  agent?: string;
  /** When the screen first showed it (ms), so the newest step can be told apart. */
  started: number;
}

/** Measured: a Kernel cloud computer starts in 14 to 29 s (live runs 2026-11-24). */
export const COMPUTER_MS = 20_000;
export const COMMAND_MS = 25_000;
/** Measured 2026-11-25: a blueprint is drawn up in 18 to 30 s, and its 2 to 5 pictures, drawn at once, in 11 to 17 s. */
export const BLUEPRINT_MS = 25_000;
export const PICTURES_MS = 14_000;
/** A whole file written in one reply is typically 3 to 9 KB; any other reply under 1 KB. */
const FILE_CHARS = 6_000;
const REPLY_CHARS = 800;

/** Pure. A share that rises fast and then slows, and never reaches 100 (0.74 of the way at the expected time, 0.91 at twice it). */
export const towards = (x: number, expected: number, cap = 96): number => (x <= 0 ? 0 : Math.round(cap * (1 - Math.exp((-1.35 * x) / Math.max(1, expected)))));

const kb = (chars: number) => (chars >= 1000 ? `${(chars / 1024).toFixed(1)} KB` : `${chars} characters`);
const secs = (ms: number) => `${Math.max(0, Math.round(ms / 1000))} s`;

interface Phase { pct: number; next: number; label: string }

/** Pure. Where a build is, from what has happened in it. Null when the message is not a build. */
export function buildPhase(run: Run): Phase | null {
  const steps = run.agents.flatMap((a) => a.steps);
  const summoned = steps.some((s) => s.id === "main-summon");
  const written = new Set(run.agents.flatMap((a) => a.files).filter((f) => f.mode !== "read").map((f) => f.path));
  const builders = run.agents.some((a) => a.role === "custom" || a.role === "terminal");
  if (!summoned && written.size === 0 && !(builders && isBuildRequest(run.prompt))) return null;
  if (run.status === "done") return { pct: 100, next: 100, label: "Built" };
  const ok = (re: RegExp) => steps.some((s) => s.state === "ok" && re.test(s.label));
  const computerUp = ok(/^Started a cloud computer/);
  const computerStarting = steps.some((s) => s.state === "running" && /^Starting a cloud computer/.test(s.label));
  const served = ok(/^Starting a server on/);
  const n = written.size;
  // a web app is served as soon as it is written (lib/computer/live-view.ts), so looking at it is the check, served or not
  const checked = (served || n > 0) && (ok(/^(Looking at|Testing |Opening http:\/\/localhost|Comparing)/) || run.agents.some((a) => a.role === "browser"));
  const running = (re: RegExp) => steps.some((s) => s.state === "running" && re.test(s.label));
  if (run.answer) return { pct: 94, next: 99, label: "Writing the answer" };
  // the design check (lib/computer/main-agent.ts checkDesign) compares the build with the blueprint pictures once it is built
  if (running(/^Comparing/)) return { pct: 84, next: 93, label: "Comparing it with the blueprint pictures" };
  if (ok(/^Design check:/)) return { pct: 86, next: 93, label: running(/^Fixing screen/) ? "Fixing the screens the check found far from their pictures" : "Checking it works" };
  if (checked) return { pct: 82, next: 93, label: "Checking it works" };
  if (served) return { pct: 70, next: 81, label: "Serving it, then checking it" };
  // code set up the project (a dozen files at once), then ScribeShinigami writes it screen by screen: the screens are the progress, not the files
  if (ok(/^Set up the project/)) {
    const screens = steps.filter((s) => s.state !== "running" && /^(?:Wrote|Writing) screen \d/.test(s.label)).length;
    return { pct: Math.min(76, 18 + 11 * screens), next: Math.min(80, 29 + 11 * screens), label: screens ? `Writing the screens: ${screens} done` : "Writing the screens" };
  }
  if (n > 0) return { pct: Math.min(66, 20 + 8 * n), next: 75, label: `Writing the app: ${n} file${n === 1 ? "" : "s"} so far` };
  if (ok(/^Set up the project/)) return { pct: 17, next: 27, label: "Writing the screens" };
  if (running(/^Setting up the project/)) return { pct: 10, next: 16, label: "Setting up the project" };
  if (computerUp) return { pct: 15, next: 27, label: "Writing the app" };
  if (computerStarting) return { pct: 8, next: 14, label: "Starting the cloud computer" };
  if (running(/into a design spec$/)) return { pct: 4, next: 12, label: "Reading the blueprint pictures" };
  return { pct: 3, next: 14, label: "Planning the build" };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Pure. Where a message that is not a build is: its blueprint being drawn, the team at work, the answer being written. */
export function workPhase(run: Run): Phase {
  const mine = run.agents.find((a) => a.id === "main")?.steps ?? [];
  if (run.answer) return { pct: 92, next: 99, label: "Writing the answer" };
  if (mine.some((s) => s.state === "running" && s.id.startsWith("bp-draw"))) return { pct: 50, next: 95, label: "Drawing the blueprint pictures" };
  if (mine.some((s) => s.state === "running" && s.id.startsWith("bp-"))) return { pct: 4, next: 48, label: "Drawing up the blueprint" };
  const subs = subagents(run);
  if (!subs.length) return { pct: 3, next: 25, label: "Planning" };
  // each shinigami that finishes moves it on; a new shinigami moves the next mark further away, and `high` keeps the ring from going back
  const done = subs.filter((a) => a.state !== "running").length;
  const share = (k: number) => Math.round(8 + (80 * k) / (subs.length + 1));
  const working = subs.length - done;
  return { pct: share(done), next: share(done + 1), label: working ? `${plural(working, "shinigami", "shinigami")} working, ${done} done` : `${plural(done, "shinigami", "shinigami")} done, planning the next step` };
}

/** How long a step usually takes, by what it says, for the ring after it. Measured on live runs; the rest get ten seconds. */
const STEP_MS: readonly [RegExp, number][] = [
  [/^Comparing/, 45_000], // a screenshot per screen, then one vision call (2026-12-02)
  [/into a design spec$/, 60_000], // one vision call over 2 to 5 pictures: 32 s for four on Nemotron VL, 63 s in the chat on 2026-12-03
  [/^Setting up the project/, 12_000], // a dozen small files, three at a time, after the computer is up
  [/^(?:Writing|Fixing) screen \d/, 35_000], // one model call per screen: 7 to 70 s on the free models (2026-12-03)
  [/^(Looking at|Testing )/, 20_000],
  [/^Drafting/, 20_000],
  [/^(Searching|Reading |Clicking|Typing|Scrolling|Pressing|Opening|Going to|Waiting)/, 7_000],
];
const stepMs = (label: string) => STEP_MS.find(([re]) => re.test(label))?.[1] ?? 10_000;
/** A free model thinking before its reply: 5 to 40 s on live runs. */
const THINK_MS = 15_000;
/** What lib/computer/drafting.ts says before a reply's action has arrived. */
const GENERIC = "Deciding the next step";

/**
 * Pure. The rings for a running message. `seen` maps a ring's id to when the screen first showed it, `high` the furthest each whole-message
 * ring has shown (so it never goes back). Empty once the message is over.
 */
export function progressBars(run: Run, now: number, seen: ReadonlyMap<string, number>, high: ReadonlyMap<string, number> = new Map()): Bar[] {
  if (run.status !== "running") return [];
  const out: Bar[] = [];
  const at = (id: string) => seen.get(id) ?? now;
  const since = (id: string) => now - at(id);
  const build = buildPhase(run);
  const phase = build ?? workPhase(run);
  {
    // the ring keeps creeping towards the next phase while this one lasts, so a long phase still moves
    const kind: BarKind = build ? "build" : "overall";
    const id = `${kind}:${phase.label.replace(/\d+/g, "#")}`;
    const pct = Math.min(phase.next, phase.pct + towards(since(id), 45_000, phase.next - phase.pct));
    out.push({ id, kind, label: build ? "Building the app" : "Working", detail: phase.label, pct: Math.max(pct, high.get(kind) ?? 0), started: at(id) });
  }
  for (const a of run.agents) {
    const who = (label: string) => (a.id === "main" ? label : `${a.title}: ${label}`);
    // a blueprint being drawn up, then its pictures (lib/computer/blueprint-run.ts step ids start with "bp-")
    for (const s of a.steps) {
      if (s.state !== "running" || !s.id.startsWith("bp-") || s.id === "bp-read") continue;
      const id = `blueprint:${a.id}:${s.id}`;
      const pictures = s.id.startsWith("bp-draw");
      out.push({ id, agent: a.id, kind: "blueprint", label: s.label, detail: `${secs(since(id))} · usually about ${secs(pictures ? PICTURES_MS : BLUEPRINT_MS)}`, pct: towards(since(id), pictures ? PICTURES_MS : BLUEPRINT_MS), started: at(id) });
    }
    const starting = a.steps.find((s) => s.state === "running" && /^Starting a cloud computer/.test(s.label));
    if (starting) {
      const id = `computer:${a.id}:${starting.id}`;
      out.push({ id, agent: a.id, kind: "computer", label: "Starting the cloud computer", detail: `${secs(since(id))} · usually about ${secs(COMPUTER_MS)}`, pct: towards(since(id), COMPUTER_MS), started: at(id) });
    }
    const stepNow = [...a.steps].reverse().find((s) => s.state === "running");
    if (a.draft) {
      const file = a.draft.label.startsWith("Writing ") && !/^Writing (the answer|a task|what it did)/.test(a.draft.label);
      const id = `writing:${a.id}`;
      // a reply that is not an action (a blueprint's JSON) says only "Deciding the next step": the step it belongs to says more
      const label = a.draft.label === GENERIC && stepNow ? stepNow.label : a.draft.label;
      out.push({ id, agent: a.id, kind: "writing", label: who(label), detail: `${kb(a.draft.chars)} so far`, pct: towards(a.draft.chars, file ? FILE_CHARS : REPLY_CHARS), started: at(id) });
    }
    for (const t of a.terms) {
      if (t.state !== "running") continue;
      const id = `command:${a.id}:${t.id}`;
      const cmd = t.command.replace(/\s+#\s*serve\s*:\d+$/, "");
      out.push({ id, agent: a.id, kind: "command", label: who(cmd.length > 56 ? `${cmd.slice(0, 55)}…` : cmd), detail: secs(since(id)), pct: towards(since(id), COMMAND_MS), started: at(id) });
    }
    // any other step still running (searching, clicking, looking at a page, reading the pictures, comparing): a ring timed by its usual length
    for (const s of a.steps) {
      if (s.state !== "running" || (s.id.startsWith("bp-") && s.id !== "bp-read") || /^Starting a cloud computer/.test(s.label)) continue;
      const id = `step:${a.id}:${s.id}`;
      out.push({ id, agent: a.id, kind: "step", label: who(s.label), detail: secs(since(id)), pct: towards(since(id), stepMs(s.label)), started: at(id) });
    }
    // Working with nothing on screen: its model is thinking before it writes (seen live: 40 s after "Reading index.html" with no ring at all).
    // The planner thinks only while no shinigami of its own is working; while one is, the shinigami's ring is the step.
    const busyBelow = a.id === "main" && run.agents.some((x) => x.id !== "main" && x.state === "running");
    if (a.state === "running" && !a.draft && !stepNow && !a.terms.some((t) => t.state === "running") && !busyBelow) {
      // something has been done already (its own step, or for the planner a shinigami that came back): it is choosing what comes next
      const did = a.steps.length > 0 || (a.id === "main" && run.agents.some((x) => x.id !== "main"));
      const done = a.id === "main" ? run.agents.filter((x) => x.id !== "main" && x.state !== "running").length : 0;
      const id = `think:${a.id}:${a.steps.length}:${a.files.length}:${done}`;
      out.push({ id, agent: a.id, kind: "step", label: who(did ? "Thinking about the next step" : "Thinking"), detail: secs(since(id)), pct: towards(since(id), THINK_MS), started: at(id) });
    }
  }
  return out;
}

/** Pure. The ring an agent's current step shows: what it is writing, else a command, its computer starting, a blueprint, else its step. */
export const ringFor = (bars: readonly Bar[], agent: string): Bar | null =>
  (["writing", "command", "computer", "blueprint", "step"] as const).map((k) => [...bars].reverse().find((b) => b.agent === agent && b.kind === k)).find(Boolean) ?? null;

/** Pure. The message's current step: the newest agent's ring (by when it first showed), so the line under the request says what is happening now. */
export function currentBar(bars: readonly Bar[]): Bar | null {
  const agents = [...new Set(bars.flatMap((b) => (b.agent ? [b.agent] : [])))];
  const rings = agents.map((a) => ringFor(bars, a)!).filter(Boolean);
  return rings.reduce<Bar | null>((best, b) => (!best || b.started >= best.started ? b : best), null);
}

/** Pure. The ring for the message as a whole. */
export const overallBar = (bars: readonly Bar[]): Bar | null => bars.find((b) => b.kind === "build" || b.kind === "overall") ?? null;
