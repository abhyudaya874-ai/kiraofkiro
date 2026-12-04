import { hybridMessage } from "./hybrid";
import { WINNERS, type Winner } from "./winners";

/**
 * What "this winner was rebuilt" means, as checks a browser can observe from outside. The planner is told the same list (doneMeans), so the
 * team builds to the bar it is graded on, and a live check (scripts/build-check.live.ts) opens the preview link in a fresh cloud browser,
 * uses the app like a person, and grades what it saw with `grade`. Pure: no clock, no network, no model.
 *
 * Bump CHECKS_VERSION when a check or its meaning changes: reports graded under an older version are built again.
 */
export const CHECKS_VERSION = 1;

export type CheckId = "loads" | "clean" | "shows" | "responds" | "looks" | "answer" | "camera" | "webgl" | "map" | "sound" | "speech" | "listen" | "ai" | "saves" | "socket";

export interface BuildCheck {
  id: CheckId;
  /** A must fails the build; the others are scored and reported. */
  must: boolean;
  /** The bar in plain words, for the builder. */
  brief: string;
}

const BASE: readonly BuildCheck[] = [
  { id: "loads", must: true, brief: "the preview link opens the page (HTTP 200) and every script and stylesheet it asks for loads (no 404, no blocked CDN file)" },
  { id: "clean", must: true, brief: "no uncaught script error while the page is used" },
  { id: "shows", must: true, brief: "something real is on screen at once: a title and controls, or a drawn canvas; never a blank page or one stuck on 'loading'" },
  { id: "responds", must: true, brief: "the main feature reacts to a person. Mark the 1 to 3 controls that show it with a data-demo attribute: the check clicks those, types into the first text box and presses Enter, presses Space, Enter and the arrow keys, and moves and clicks the mouse, and the screen must change" },
  { id: "looks", must: true, brief: "a screenshot after that use looks like a finished, styled app of this idea (a vision model compares the two)" },
  { id: "answer", must: true, brief: "the final answer gives the preview link and does not paste the source code" },
];

/** The extra check a need adds. Needs a browser cannot observe (mail, chain, hardware...) are judged by `looks` only. */
const BY_NEED: Readonly<Record<string, BuildCheck>> = {
  camera: { id: "camera", must: true, brief: "asks for the webcam with getUserMedia({video:true}) as soon as the page loads (no click needed) and reads its frames" },
  "3d": { id: "webgl", must: true, brief: "draws a WebGL scene on a canvas (three.js or similar)" },
  maps: { id: "map", must: true, brief: "shows a real map (MapLibre or Leaflet) or a WebGL globe" },
  audio: { id: "sound", must: false, brief: "makes sound (Web Audio, Tone.js or an audio element) after the first click or key" },
  tts: { id: "speech", must: false, brief: "speaks with speechSynthesis when a data-demo control is used" },
  stt: { id: "listen", must: false, brief: "listens with SpeechRecognition, with a text box as the fallback" },
  llm: { id: "ai", must: false, brief: "the AI part calls AI PROXY (POST .../v1/chat/completions) when a data-demo control is used or text is sent, and shows the reply" },
  data: { id: "saves", must: false, brief: "keeps what the person made in localStorage or IndexedDB" },
  realtime: { id: "socket", must: false, brief: "opens a WebSocket (or a BroadcastChannel) for the live part" },
};

/** Pure. The checks for one or more winners (a hybrid is graded on both): the base, then each need's check once, a must if any side needs it. */
export function checksFor(list: readonly Pick<Winner, "needs">[]): BuildCheck[] {
  const out = BASE.map((c) => ({ ...c }));
  for (const w of list)
    for (const n of w.needs) {
      const c = BY_NEED[n];
      if (!c) continue;
      const have = out.find((x) => x.id === c.id);
      if (have) have.must ||= c.must;
      else out.push({ ...c });
    }
  return out;
}

/** Pure. The bar as planner text. Only the checks are listed; how the check works is said once so the builder can pass it on purpose. */
export function doneMeans(checks: readonly BuildCheck[]): string {
  const lines = checks.map((c, i) => `${i + 1}) ${c.brief}${c.must ? "" : " (expected, scored)"}`);
  return `DONE MEANS (an automatic check opens the preview link in a fresh browser and tests exactly this; tell the shinigami that builds it all of it):\n${lines.join("\n")}`;
}

/** Pure. The message that asks for one winner, as a person would type it. The planner adds the winner's notes and the bar from the @mention. */
export const rebuildPrompt = (w: Winner): string => `Rebuild @${w.id} as a working web app here: ${w.mechanic}. Keep what made ${w.name} special and use the free stand-ins for anything paid or hardware. Build it, serve it, check it once, and give me the preview link.`;

/**
 * Hybrids the live check builds: 30 pairs, every winner in exactly one, each pair chosen so the two ideas can share one screen (a gesture
 * controls the haunted door, ELIZA lives in the possessed desktop...). The offline test proves the coverage.
 */
export const HYBRID_PAIRS: readonly (readonly [string, string])[] = [
  ["spookbnb", "impulsekit"], ["interactionkit", "hauntedhouse"], ["eliza", "necroos"], ["frankenbook", "lowkeygenius"], ["seance", "geospirits"],
  ["typetodeath", "ghostinthecode"], ["mspaint", "spookystylist"], ["eerieweather", "necromaniac"], ["symphony", "grimrepo"], ["deathdealer", "timejournal"],
  ["zombieblaster", "exorcist"], ["hauntedportfolio", "kiromotivate"], ["sentinel", "rumornet"], ["champa", "spamrescue"], ["faxi", "bluekai"],
  ["donutamagotchi", "darkledger"], ["splice", "prm"], ["strangler", "legacystudio"], ["poltergeist", "caps"], ["ghostpipes", "specterflow"],
  ["chimeramatrix", "horrormovies"], ["zintro", "agapai"], ["fixit", "zombieie"], ["protege", "studybuddy"], ["hinters", "debatemaster"],
  ["codecanvas", "agileplanning"], ["mairucli", "agentskeleton"], ["soulful", "prankix"], ["promptbrain", "unitset"], ["worldnotes", "chimera"],
];

/** Pure. The two-box message for a pair, exactly as the hybrid composer sends it. */
export const hybridPrompt = (a: Winner, b: Winner): string => hybridMessage({ text: `@${a.id} ${a.mechanic}`, shots: 0 }, { text: `@${b.id} ${b.mechanic}`, shots: 0 });

export interface BuildCase {
  name: string;
  kind: "winner" | "hybrid";
  prompt: string;
  checks: BuildCheck[];
  /** What the screenshot should show, for the vision judge. */
  idea: string;
  winners: string[];
}

const byId = new Map(WINNERS.map((w) => [w.id, w]));

/** Pure. Every case the live check knows: each winner on its own, then each hybrid pair (named "a+b"). */
export function buildCases(): BuildCase[] {
  const solo = WINNERS.map((w): BuildCase => ({ name: w.id, kind: "winner", prompt: rebuildPrompt(w), checks: checksFor([w]), idea: `${w.name}: ${w.mechanic}`, winners: [w.id] }));
  const pairs = HYBRID_PAIRS.map(([x, y]): BuildCase => {
    const a = byId.get(x)!;
    const b = byId.get(y)!;
    return { name: `${x}+${y}`, kind: "hybrid", prompt: hybridPrompt(a, b), checks: checksFor([a, b]), idea: `one app that joins ${a.name} (${a.mechanic}) and ${b.name} (${b.mechanic})`, winners: [x, y] };
  });
  return [...solo, ...pairs];
}

/** Pure. Which cases a BUILD_CASES value picks: "all", "winners", "hybrids", or names separated by commas. Unknown names are returned apart. */
export function pickCases(spec: string, all: readonly BuildCase[] = buildCases()): { cases: BuildCase[]; unknown: string[] } {
  const words = spec.split(",").map((s) => s.trim()).filter(Boolean);
  const out: BuildCase[] = [];
  const unknown: string[] = [];
  const add = (c: BuildCase) => { if (!out.includes(c)) out.push(c); };
  for (const word of words) {
    if (word === "all") all.forEach(add);
    else if (word === "winners") all.filter((c) => c.kind === "winner").forEach(add);
    else if (word === "hybrids") all.filter((c) => c.kind === "hybrid").forEach(add);
    else {
      const c = all.find((x) => x.name === word);
      if (c) add(c);
      else unknown.push(word);
    }
  }
  return { cases: out, unknown };
}

/** What the live check saw on the page. Counts come from spies the check puts in the page before it loads. */
export interface Observation {
  /** The page's HTTP status, or null when it never answered. */
  status: number | null;
  loadError: string | null;
  pageErrors: string[];
  failedAssets: string[];
  textChars: number;
  controls: number;
  canvases: number;
  /** The page text or element count changed after the check used it, or it moved to another page of the app. */
  domChanged: boolean;
  /** The screenshot after use differs from the one before. */
  shotChanged: boolean;
  /** Input listeners (click, key, pointer, input...) and inline handlers the page set up. */
  listeners: number;
  demo: number;
  loading: boolean;
  camera: { calls: number; frames: number } | null;
  webgl: number;
  map: boolean;
  audio: number;
  speaks: number;
  recog: number;
  textBox: boolean;
  /** Calls to AI PROXY, or null when this run cannot see them (no proxy where the check runs). */
  aiCalls: number | null;
  storage: number;
  sockets: number;
}

export interface Judge {
  works: boolean;
  matches: boolean;
  note: string;
}

/** Pure. The vision model's question. Two words on two lines make its answer readable by code. */
export const judgePrompt = (idea: string): string =>
  `This is a screenshot of a web app an agent just built, taken after a script used it. The app should be: ${idea.slice(0, 600)}\nLine 1: WORKS or BROKEN (BROKEN means blank, an error, raw unstyled HTML, or stuck loading). Line 2: MATCHES or DIFFERENT (does it plausibly show this idea?). Line 3: one line on what it shows.`;

/** Pure. The vision model's answer. Anything unreadable is a failure, never a pass. */
export function parseJudge(text: string): Judge {
  const lines = text.trim().split(/\n+/).map((l) => l.replace(/^[\s*#>\-\d.)]+/, "").trim());
  const works = /^WORKS\b/i.test(lines[0] ?? "");
  const matches = lines.slice(0, 3).some((l) => /^MATCHES\b/i.test(l));
  return { works, matches, note: (lines.find((l, i) => i > 0 && !/^(MATCHES|DIFFERENT)\b/i.test(l)) ?? "").slice(0, 240) };
}

const PREVIEW_LINK = /\/preview\/[0-9a-f-]{36}\/[^\s)'"<>\]]*/i;

/** Pure. What is wrong with the final answer: no preview link, or source code pasted into it. */
export function answerProblems(answer: string): string[] {
  const out: string[] = [];
  if (!PREVIEW_LINK.test(answer)) out.push("it gives no preview link");
  const fences = answer.match(/```[\s\S]*?```/g) ?? [];
  if (fences.some((f) => f.split("\n").length > 12)) out.push("it pastes the source code instead of linking the app");
  return out;
}

/** Pure. The built page to check, as a path under /workspace: the one the answer links, else the last page written. */
export function entryOf(answer: string, written: readonly string[]): string | null {
  const m = PREVIEW_LINK.exec(answer);
  if (m) {
    const rest = m[0].replace(/^\/preview\/[0-9a-f-]{36}\/?/i, "").replace(/[.,;:!?]+$/, "");
    if (rest) return /\.html?$/i.test(rest) ? rest : `${rest.replace(/\/+$/, "")}/index.html`;
  }
  const pages = written.map((p) => p.replace(/^\/?workspace\//, "").replace(/^\/+/, "")).filter((p) => /\.html?$/i.test(p));
  return pages.findLast((p) => /(^|\/)index\.html?$/i.test(p)) ?? pages.at(-1) ?? null;
}

export interface CheckResult {
  id: CheckId;
  must: boolean;
  /** null: this run cannot observe it (it neither passes nor fails). */
  ok: boolean | null;
  why: string;
}

export interface Graded {
  pass: boolean;
  /** Share of the observable checks that passed, musts counting double. 0 to 100. */
  score: number;
  results: CheckResult[];
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : /s$/.test(one) ? "es" : "s"}`;

/** Pure. One check against what was seen. */
function judgeOne(c: BuildCheck, o: Observation, j: Judge | null, answer: string): Omit<CheckResult, "id" | "must"> {
  switch (c.id) {
    case "loads":
      if (o.loadError) return { ok: false, why: `the page did not open: ${o.loadError}` };
      if (o.status === null || o.status >= 400) return { ok: false, why: `the page answered HTTP ${o.status ?? "nothing"}` };
      return o.failedAssets.length ? { ok: false, why: `files it needs did not load: ${o.failedAssets.slice(0, 3).join("; ")}` } : { ok: true, why: `HTTP ${o.status}` };
    case "clean":
      return o.pageErrors.length ? { ok: false, why: `uncaught script errors: ${o.pageErrors.slice(0, 3).join("; ")}` } : { ok: true, why: "no uncaught errors" };
    case "shows":
      if (o.loading && o.canvases === 0) return { ok: false, why: "it still says loading after the wait" };
      return o.textChars >= 20 || o.canvases > 0 || o.controls >= 2 ? { ok: true, why: `${o.textChars} characters, ${plural(o.controls, "control")}, ${plural(o.canvases, "canvas")}` } : { ok: false, why: `almost nothing on screen (${o.textChars} characters, ${plural(o.controls, "control")}, no canvas)` };
    case "responds": {
      // a webcam app's input is the camera: frames it reads count as being used
      const watching = (o.camera?.frames ?? 0) >= 10;
      if (o.listeners === 0 && !watching) return { ok: false, why: "it listens to no click, key, pointer, typing or camera" };
      const moved = o.domChanged || (o.canvases > 0 && o.shotChanged);
      const inputs = [o.listeners ? plural(o.listeners, "input handler") : "", watching ? "camera frames" : "", o.demo ? `${o.demo} data-demo` : ""].filter(Boolean).join(", ");
      return moved ? { ok: true, why: `${inputs}; the screen changed when used` } : { ok: false, why: `nothing changed when the check clicked${o.demo ? " the data-demo controls" : " the buttons"}, typed, pressed keys and moved the mouse${watching ? " while the test camera ran" : ""}` };
    }
    case "looks":
      if (!j) return { ok: false, why: "no screenshot judge answered" };
      return j.works && j.matches ? { ok: true, why: j.note || "looks finished and on-idea" } : { ok: false, why: `${j.works ? "" : "looks broken. "}${j.matches ? "" : "does not look like the idea. "}${j.note}`.trim() };
    case "answer": {
      const p = answerProblems(answer);
      return p.length ? { ok: false, why: `the answer: ${p.join("; ")}` } : { ok: true, why: "links the preview" };
    }
    case "camera":
      if (!o.camera || o.camera.calls === 0) return { ok: false, why: "it never asked for the webcam" };
      return o.camera.frames >= 10 ? { ok: true, why: `webcam asked ${o.camera.calls}x, ${o.camera.frames} frames read` } : { ok: false, why: `it asked for the webcam but read only ${o.camera.frames} frames` };
    case "webgl":
      return o.webgl > 0 ? { ok: true, why: `${plural(o.webgl, "WebGL context")}` } : { ok: false, why: "no WebGL canvas" };
    case "map":
      return o.map || o.webgl > 0 ? { ok: true, why: o.map ? "a map is on the page" : "a WebGL globe or map" } : { ok: false, why: "no map and no WebGL globe" };
    case "sound":
      return o.audio > 0 ? { ok: true, why: `${plural(o.audio, "sound source")}` } : { ok: false, why: "no Web Audio context or audio played" };
    case "speech":
      return o.speaks > 0 ? { ok: true, why: `spoke ${o.speaks}x` } : { ok: false, why: "speechSynthesis was never used" };
    case "listen":
      return o.recog > 0 || o.textBox ? { ok: true, why: o.recog > 0 ? "SpeechRecognition started" : "a text box stands in for the microphone" } : { ok: false, why: "no SpeechRecognition and no text box" };
    case "ai":
      if (o.aiCalls === null) return { ok: null, why: "this run cannot see AI PROXY calls" };
      return o.aiCalls > 0 ? { ok: true, why: `${plural(o.aiCalls, "AI PROXY call")}` } : { ok: false, why: "it never called AI PROXY when used" };
    case "saves":
      return o.storage > 0 ? { ok: true, why: `${plural(o.storage, "write")} to browser storage` } : { ok: false, why: "nothing was saved in localStorage or IndexedDB" };
    case "socket":
      return o.sockets > 0 ? { ok: true, why: `${plural(o.sockets, "live channel")}` } : { ok: false, why: "no WebSocket or BroadcastChannel" };
  }
}

/** Pure. Grades a page against its checks. It passes only when every must passed; a check this run cannot observe neither helps nor hurts. */
export function grade(checks: readonly BuildCheck[], o: Observation, j: Judge | null, answer: string): Graded {
  const results = checks.map((c): CheckResult => ({ id: c.id, must: c.must, ...judgeOne(c, o, j, answer) }));
  const seen = results.filter((r) => r.ok !== null);
  const weight = (r: CheckResult) => (r.must ? 2 : 1);
  const total = seen.reduce((s, r) => s + weight(r), 0);
  const got = seen.filter((r) => r.ok).reduce((s, r) => s + weight(r), 0);
  return { pass: results.every((r) => !r.must || r.ok !== false), score: total ? Math.round((got / total) * 100) : 0, results };
}

/** The raw probe (lib/integrations/kbrowser.ts probeApp), as far as grading needs it. */
export interface ProbeLike {
  status: number | null;
  loadError: string | null;
  pageErrors: string[];
  failedAssets: string[];
  aiCalls: number;
  before: { h: number; textChars: number; controls: number; els: number; canvases: number; map: boolean; textBox: boolean; loading: boolean } | null;
  after: ProbeLike["before"];
  navigated: boolean;
  shotChanged: boolean;
  demo: number;
  spy: { listeners: number; inline: number; audio: number; plays: number; speaks: number; recog: number; webgl: number; sockets: number; storage: number }[];
  camera: { calls: number; frames: number } | null;
}

/** Pure. What the probe saw, summed over the page's lives. `aiVisible` is false where no AI PROXY can answer the page (the local run). */
export function observe(p: ProbeLike, aiVisible: boolean): Observation {
  const sum = (k: keyof ProbeLike["spy"][number]) => p.spy.reduce((s, x) => s + x[k], 0);
  // the last life's page is what is on screen; the inline-handler count is a snapshot, so the largest one stands
  const page = p.after ?? p.before;
  const changed = !!p.before && !!p.after && (p.before.h !== p.after.h || p.before.els !== p.after.els);
  return {
    status: p.status,
    loadError: p.loadError,
    pageErrors: p.pageErrors,
    failedAssets: p.failedAssets,
    textChars: page?.textChars ?? 0,
    controls: page?.controls ?? 0,
    canvases: page?.canvases ?? 0,
    domChanged: changed || p.navigated,
    shotChanged: p.shotChanged,
    listeners: sum("listeners") + Math.max(0, ...p.spy.map((x) => x.inline)),
    demo: p.demo,
    loading: !!page?.loading,
    camera: p.camera ? { calls: p.camera.calls, frames: p.camera.frames } : null,
    webgl: sum("webgl"),
    map: !!(p.before?.map || p.after?.map),
    audio: sum("audio") + sum("plays"),
    speaks: sum("speaks"),
    recog: sum("recog"),
    textBox: !!(p.before?.textBox || p.after?.textBox),
    aiCalls: aiVisible ? p.aiCalls : null,
    storage: sum("storage"),
    sockets: sum("sockets"),
  };
}

/** Pure. A page that could not be opened at all, so every check that needs the page fails with the reason. */
export const unreachable = (why: string): Observation => ({ status: null, loadError: why, pageErrors: [], failedAssets: [], textChars: 0, controls: 0, canvases: 0, domChanged: false, shotChanged: false, listeners: 0, demo: 0, loading: false, camera: null, webgl: 0, map: false, audio: 0, speaks: 0, recog: 0, textBox: false, aiCalls: null, storage: 0, sockets: 0 });

/**
 * Pure. The follow-up a person would send after trying the app: what failed, in the check's own words, and to fix only that. Musts first.
 * Always under the 2000 characters a message may have.
 */
export function repairMessage(entry: string | null, g: Graded): string {
  const failed = g.results.filter((r) => r.ok === false).sort((a, b) => Number(b.must) - Number(a.must));
  const lines = failed.map((r) => `- ${r.id}${r.must ? "" : " (expected)"}: ${r.why}`.slice(0, 320));
  const where = entry ? `the page ${entry}` : "the app (no built page was found, so build and serve it first)";
  const head = `An automatic check opened ${where} in a fresh browser, used it, and these failed:\n`;
  const tail = "\nFix exactly these in the same folder (do not start over), serve it again, check it once, and answer with the preview link.";
  let body = "";
  for (const l of lines) if (head.length + body.length + l.length + 1 + tail.length <= 2000) body += `${l}\n`;
  return `${head}${body.trimEnd()}${tail}`;
}

/** Pure. How a run that stopped for the person continues with nobody there: take the recommended option (or the first), and summon a blueprint as drawn. */
export const autoReply = (pause: { kind: "approval"; recommend: number } | { kind: "handoff" } | { kind: "blueprint" }): string =>
  pause.kind === "handoff" ? "continue" : pause.kind === "blueprint" ? "summon it" : pause.recommend > 0 ? String(pause.recommend) : "1";
