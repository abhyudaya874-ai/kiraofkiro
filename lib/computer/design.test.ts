import { beforeEach, describe, expect, it } from "vitest";
import { fromDraft, readDraft, type Blueprint } from "./blueprint";
import { putBlueprint, putPicture, resetBlueprints } from "./blueprint-store";
import { readPictures } from "./blueprint-run";
import { DESIGN_GOOD, builderBrief, compareInstruction, compareReport, designFresh, designInstruction, designSpec, fixTask, readComparison, readDesign, screenAddress, worstScore } from "./design";
import type { CEvent } from "./events";
import { collect, mkDeps, mkSession, ok, scripted } from "./fakes";
import { runMain } from "./main-agent";
import { resetCooldowns } from "./model";
import { buildPalMessages, parsePalAction } from "./pal-spec";
import { buildTermMessages, parseTermAction } from "./term-actions";
import { resetWorkbenches } from "./workbench";
import { teamApps } from "./project-run";
import type { InImage } from "@/lib/integrations/vision";

const screen = (i: number) => ({ title: `Screen ${i}`, shows: `What screen ${i} lets you do`, picture: `A candlelit cabin room ${i} with three glowing listing cards on a wooden wall` });
const draftJson = (n = 3) => JSON.stringify({
  title: "Hex & Breakfast", pitch: "A cabin that rents itself to the dead.", twist: "Dark mode is a haunting.", takes: [],
  features: ["Listings of haunted cabins", "Dark mode turns the page into a haunted cabin", "A flashlight follows the cursor"],
  tasks: ["Write the listing page", "Add the dark-mode haunting", "Mask the page with a cursor flashlight"],
  style: "Candlelit purple and ember orange, rough wood, soft glow",
  screens: Array.from({ length: n }, (_, i) => screen(i + 1)),
});
const ID = "11111111-2222-4333-8444-555555555555";
const bp = (n = 3): Blueprint => {
  const b = fromDraft(readDraft(draftJson(n))!, { id: ID, kind: "chat", request: "Rebuild @spookbnb as a web app", imageNotes: [], at: 0 });
  return { ...b, screens: b.screens.map((s) => ({ ...s, drawn: "ok" as const })) };
};
const JPEG = "/9j/".padEnd(400, "A");

/** What a vision model might answer for the design spec: markdown noise, a screen it was not asked about. */
const SPEC = [
  "**LOOK**",
  "palette: background #120a1f, surface #24123a, accent #ff7a00, second accent #8a2be2, text #f4e9ff, muted text #a08cb8",
  "type: tall condensed serif headings in caps; clean sans body",
  "shapes: 14px radius, 1px ember borders, orange glow 0 0 24px",
  "mood: candle flicker and low fog",
  "## SCREEN 1",
  "layout: top bar 8% high; a 3-column grid of listing cards below; a dark-mode switch at the top right",
  "parts: cards 30% wide with a photo area, a price chip in orange, a star rating",
  "focus: the glowing switch",
  "SCREEN 2",
  "layout: the same page in black with a round flashlight hole following the cursor",
  "parts: four puzzle fragments hidden in the corners",
  "focus: the light circle",
  "SCREEN 9",
  "layout: not a screen of this app at all, it should be dropped",
].join("\n");

beforeEach(() => {
  resetBlueprints();
  resetCooldowns();
  resetWorkbenches();
});

describe("reading the approved pictures into a design spec", () => {
  it("asks about every screen in order, and keeps the parts by screen key and picture version", () => {
    const b = bp(3);
    const ask = designInstruction(b, b.screens);
    expect(ask).toContain('picture 1 is screen 1, "Screen 1"');
    expect(ask).toContain("SCREEN 3");
    expect(ask).toContain("palette: background #hex");
    const d = readDesign(SPEC, b.screens, "gemini-3-flash-preview")!;
    expect(d.look).toMatch(/^palette: background #120a1f/);
    expect(Object.keys(d.screens)).toEqual(["s1", "s2"]);
    expect(d.screens.s1).toMatchObject({ v: 1, text: expect.stringContaining("3-column grid") });
    expect(d.screens.s2.text).not.toContain("SCREEN 9");
    expect(readDesign("I cannot see any pictures.", b.screens, "m")).toBeNull();
    expect(readDesign(null, b.screens, "m")).toBeNull();
  });

  it("is fresh only while every drawn picture is the one it was read from", () => {
    const b = { ...bp(2), design: { look: "palette", model: "m", screens: { s1: { v: 1, text: "x" }, s2: { v: 1, text: "y" } } } };
    expect(designFresh(b)).toBe(true);
    expect(designFresh({ ...b, screens: b.screens.map((s) => (s.n === 2 ? { ...s, version: 2 } : s)) })).toBe(false);
    expect(designFresh(bp(2))).toBe(false);
  });

  it("goes to the builder with the plan word for word, how to match it, and the craft", () => {
    const b = { ...bp(3), design: readDesign(SPEC, bp(3).screens, "m")! };
    const text = builderBrief(b, { compare: true, craft: "CRAFT (what makes an app look finished" });
    expect(text).toMatch(/^THE APPROVED BLUEPRINT/);
    expect(text).toContain("DESIGN SPEC");
    expect(text).toContain('SCREEN 2 "Screen 2" (index.html#s2)');
    expect(text).toContain("background #120a1f");
    expect(text).toContain("index.html#s1 to #s3");
    expect(text).toContain('compare {"url"}');
    expect(text).toContain("CRAFT (what makes");
    // without the compare action the builder is told to look instead; a blueprint never read has no spec
    expect(builderBrief(b, { compare: false, craft: "" })).not.toContain("compare {");
    expect(designSpec(bp(3))).toBe("");
  });

  it("reads each set of pictures once, even for every team of a Battle at the same moment", async () => {
    const b = bp(2);
    putBlueprint(b);
    for (const s of b.screens) putPicture(b.id, s.key, s.version, Buffer.from(JPEG, "base64"));
    const calls: { images: number; ask: string; max?: number }[] = [];
    const vision = async (images: readonly InImage[], ask: string, o?: { maxTokens?: number }) => {
      calls.push({ images: images.length, ask, max: o?.maxTokens });
      return ok({ text: SPEC, model: "gemini-3-flash-preview" });
    };
    const c = { agent: "main", deps: { vision: vision as never } };
    const [one, two] = await Promise.all([collect(readPictures(c, b)), collect(readPictures(c, b))]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ images: 2, max: expect.any(Number) });
    expect(one.ret.design?.screens.s1.text).toContain("3-column grid");
    expect(two.ret.design?.look).toBe(one.ret.design?.look);
    // read already: nothing is asked again
    const again = await collect(readPictures(c, one.ret));
    expect(calls).toHaveLength(1);
    expect(again.ev).toEqual([]);
  });
});

describe("comparing the build with the pictures", () => {
  it("pairs each design with its screenshot and reads the scores it was asked for", () => {
    const b = bp(3);
    const ask = compareInstruction(b, b.screens.slice(0, 2));
    expect(ask).toContain("picture 1 is the DESIGN of screen 1");
    expect(ask).toContain("picture 4 is a SCREENSHOT of the built app at that screen");
    const rows = readComparison('Here: {"screens":[{"n":1,"score":6.6,"same":"the card grid","fix":["make the background #120a1f","move the switch to the top right"]},{"n":1,"score":2},{"n":7,"score":9},{"n":2,"score":"9"}]}', [1, 2])!;
    expect(rows).toEqual([{ n: 1, score: 7, same: "the card grid", fix: ["make the background #120a1f", "move the switch to the top right"] }, { n: 2, score: 9, same: "", fix: [] }]);
    expect(worstScore(rows)).toBe(7);
    expect(readComparison("no json here", [1])).toBeNull();
    expect(readComparison('{"screens":[]}', [1])).toBeNull();
  });

  it("says what to fix while a screen is under the bar, and that it matches once none is", () => {
    const b = bp(2);
    const low = compareReport(b, [{ n: 1, score: 5, same: "the grid", fix: ["make the cards wider"] }, { n: 2, score: 9, same: "", fix: [] }]);
    expect(low).toContain('Screen 1 "Screen 1": 5/10. Matches: the grid. Fix, biggest first: 1) make the cards wider');
    expect(low).toContain(`Below ${DESIGN_GOOD}/10 on 1 screen(s)`);
    expect(compareReport(b, [{ n: 1, score: DESIGN_GOOD, same: "", fix: [] }])).toContain("it matches the pictures");
    expect(fixTask(low, "https://app.test/preview/x/cabin/index.html")).toContain("Read its files");
  });

  it("opens each screen at its own address, loaded afresh", () => {
    expect(screenAddress("http://localhost:8799/cabin/index.html", 2, true)).toBe("http://localhost:8799/cabin/index.html?shot=2#s2");
    expect(screenAddress("http://localhost:8799/cabin/index.html?shot=1#s1", 3, true)).toBe("http://localhost:8799/cabin/index.html?shot=3#s3");
    expect(screenAddress("http://localhost:3000/?theme=dark", 1, true)).toBe("http://localhost:3000/?theme=dark&shot=1#s1");
    expect(screenAddress("http://localhost:3000/#gallery", 1, false)).toBe("http://localhost:3000/#gallery");
  });

  it("tells a builder whose file was cut off at the length limit to write it in parts", () => {
    const cut = '{"thought":"x","action":"write","path":"cabin/index.html","content":"<html><body><div class=\\"grid';
    expect(parseTermAction(cut)).toMatchObject({ ok: false, error: expect.stringContaining("cut off") });
    expect(parsePalAction(cut, ["terminal"])).toMatchObject({ ok: false, error: expect.stringContaining("style.css") });
    expect(parseTermAction('{"action":"run"')).toMatchObject({ ok: false, error: "reply must be a single JSON object" });
  });

  it("is an action for Mikami and for a shinigami with look, offered only while a blueprint is being built", () => {
    expect(parseTermAction('{"action":"compare","url":"http://localhost:8000/","screens":[1,2]}')).toMatchObject({ ok: true, action: { action: "compare", screens: [1, 2] } });
    expect(buildTermMessages("t", [], { compare: true })[0].content).toContain('compare {"url","screens"?}');
    expect(buildTermMessages("t", [])[0].content).not.toContain("compare {");
    const pal = (compare: boolean) => buildPalMessages({ spec: { name: "CabinShinigami", focus: "web apps", blocker: "b", task: "t", tools: ["terminal", "look"] }, parent: "Kira", canConsult: false, previewBase: "https://app.test/preview/s", kit: "", team: "", board: "", notes: [], compare })[0].content;
    expect(pal(true)).toContain('compare {"url","screens"?}');
    expect(pal(false)).not.toContain("compare {");
  });
});

describe("a chat build of an approved blueprint is built to its pictures and checked against them (fakes)", () => {
  const SID = "22222222-3333-4444-8555-666666666666";
  const input = (prompt: string) => ({ prompt, attachments: [], path: "/", pageContext: null, interactive: true });
  const painter = { draw: async () => ok({ jpeg: JPEG, model: "flux-3-image-klein", width: 1280, height: 800 }) };
  /** A screen as a model writes it in THE KIT: it passes every check, so no repair call is made. */
  const MODULE = 'import { html, Panel } from "@app/ui.js";\nexport default function Listings({ go }) {\n  return html`<section className="grid min-h-screen grid-cols-3 gap-6 bg-bg p-8"><${Panel}>Hex</${Panel}><button data-demo className="rounded-xl bg-accent px-4 py-2" onClick=${() => go(2)}>Next</button></section>`;\n}\n';
  const computer = (written: string[], shots: string[]) => ({
    term: { write: async (_vm: string, path: string, content: string) => (written.push(path), ok({ path: `/workspace/${path}`, created: true, adds: content.split("\n").length, removes: 0, before: "" })), serve: async () => ok({ out: "serving", exit: 0, ms: 1 }) } as never,
    vm: { screenshot: async (_v: unknown, url?: string) => (shots.push(url ?? ""), ok({ url: url ?? "", title: "Hex & Breakfast", jpeg: JPEG })), goto: async () => ok({ url: "", title: "" }) } as never,
  });

  it("reads the pictures, sets up the project, writes every screen, compares them with the pictures, fixes the weak ones once, and answers with the scores", async () => {
    const session = mkSession({ id: SID });
    await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(scripted([draftJson(3)]).open, painter)));
    expect(session.blueprint).toBeTruthy();

    const visionCalls: { images: number; ask: string }[] = [];
    let compares = 0;
    const vision = async (images: readonly InImage[], ask: string) => {
      visionCalls.push({ images: images.length, ask });
      if (ask.startsWith("These 3 pictures are the approved design")) return ok({ text: SPEC, model: "gemini-3-flash-preview" });
      compares++;
      const score = compares === 1 ? 4 : 9;
      return ok({ text: JSON.stringify({ screens: [1, 2, 3].map((n) => ({ n, score, same: "the grid", fix: score < 8 ? [`screen ${n}: make the background #120a1f`] : [] })) }), model: "gemini-3-flash-preview" });
    };
    const shots: string[] = [];
    const written: string[] = [];
    // three screens, three fixes, then the planner's answer
    const team = scripted([MODULE, MODULE, MODULE, MODULE, MODULE, MODULE, JSON.stringify({ action: "answer", text: "Built. Screens: 9/10 each." })]);
    const { ev } = await collect(runMain(session, input("summon it"), mkDeps(team.open, { ...painter, vision: vision as never, ...computer(written, shots) })));
    const steps = ev.flatMap((e: CEvent) => (e.kind === "step" ? [e.label] : []));

    // 1) the pictures were read once into a design spec, and code set up the project in THE KIT with SpookBnB's own parts
    expect(visionCalls[0]).toMatchObject({ images: 3 });
    expect(steps).toContain("Read 2 pictures into a design spec");
    const files = ["index.html", "style.css", "ui.js", "store.js", "app.js", "screens/s1.js", "screens/s2.js", "screens/s3.js"].map((f) => `hex-and-breakfast/${f}`);
    const parts = written.filter((p) => p.startsWith("hex-and-breakfast/parts/"));
    expect(parts).toEqual(expect.arrayContaining(["hex-and-breakfast/parts/flashlight.js", "hex-and-breakfast/parts/audio.js"]));
    expect(steps).toContain(`Set up the project: ${files.length + parts.length} files`);
    expect(written.slice(0, files.length)).toEqual(files);
    expect(session.project).toEqual({ dir: "hex-and-breakfast", blueprint: expect.any(String) });
    expect(session.building).toBeTruthy();

    // 2) ScribeShinigami wrote each screen with one model call, from the plan, its picture's design, the look and the parts
    const asks = team.prompts.filter((p) => p.startsWith("You write ONE screen"));
    expect(asks).toHaveLength(6);
    const first = asks.find((p) => p.includes('THIS SCREEN, 1 "Screen 1"'))!;
    expect(first).toContain("DESIGN OF THIS SCREEN");
    expect(first).toContain("3-column grid");
    expect(first).toContain("background #120a1f");
    expect(first).toContain("- parts/flashlight.js: FLASHLIGHT");
    expect(first).toContain("A flashlight follows the cursor");
    expect(steps.filter((l) => /^Wrote screen \d/.test(l))).toHaveLength(3);
    expect(written.slice(files.length + parts.length, files.length + parts.length + 3).sort()).toEqual(["s1", "s2", "s3"].map((s) => `hex-and-breakfast/screens/${s}.js`));
    expect(ev.some((e) => e.kind === "agent" && e.title === "ScribeShinigami" && e.state === "ok")).toBe(true);

    // 3) code compared every screen of the project at its own address, each design paired with its screenshot in one call
    expect(shots.slice(0, 3)).toEqual([1, 2, 3].map((n) => `http://localhost:8799/hex-and-breakfast/index.html?shot=${n}#s${n}`));
    expect(visionCalls[1]).toMatchObject({ images: 6 });
    expect(steps).toContain("Design check: 4/10 on the weakest screen");

    // 4) every screen was under the bar, so each was rewritten once with its fixes and its code now, and compared again
    const fix = asks.find((p) => p.includes("THE DESIGN CHECK COMPARED YOUR SCREEN"))!;
    expect(fix).toContain("make the background #120a1f");
    expect(fix).toContain("YOUR SCREEN NOW");
    expect(steps.filter((l) => /^Fixed screen \d/.test(l))).toHaveLength(3);
    expect(steps).toContain("Design check: 9/10 on the weakest screen");
    expect(compares).toBe(2);

    // 5) the planner answers at once, with the build and the final scores
    const answer = team.prompts.find((p) => p.includes("USER REQUEST:"))!;
    expect(answer).toContain('THE BUILD of "Hex & Breakfast"');
    expect(answer).toContain("3 of 3 screens written");
    expect(answer).toContain("DESIGN CHECK against the blueprint pictures");
    expect(answer).toContain("Give these scores in the answer");
    expect(answer).toContain("reply now with");
    expect(team.calls()).toBe(7);
    expect(ev.at(-1)).toMatchObject({ kind: "done" });
  });

  it("a contest's team builds the blueprint it was given and reports the build in fixed words, with no essay from the planner", async () => {
    // a Battle team: nobody watches, the blueprint comes with the run, and stopWork is its deadline
    const bp = fromDraft(readDraft(draftJson(2))!, { id: "99999999-2222-4333-8444-555555555555", kind: "battle", request: "Rebuild @spookbnb as a web app", imageNotes: [], at: 0 });
    const drawn = { ...bp, screens: bp.screens.map((s) => ({ ...s, drawn: "ok" as const })) };
    putBlueprint(drawn);
    for (const s of drawn.screens) putPicture(drawn.id, s.key, 1, Buffer.from(JPEG, "base64"));
    const session = mkSession({ id: "44444444-3333-4444-8555-666666666666" });
    const vision = async (_i: readonly InImage[], ask: string) => (ask.startsWith("These") ? ok({ text: SPEC, model: "m" }) : ok({ text: '{"screens":[{"n":1,"score":6,"fix":["make it darker"]},{"n":2,"score":8}]}', model: "m" }));
    const team = scripted([MODULE, MODULE, JSON.stringify({ action: "answer", text: "An essay." })]);
    const stopWork = new AbortController().signal;
    const { ev } = await collect(runMain(session, { prompt: "BRIEF", attachments: [], path: "/", pageContext: null, blueprint: drawn, stopWork }, mkDeps(team.open, { ...painter, vision: vision as never, ...computer([], []) })));
    const answer = ev.filter((e) => e.kind === "answer").map((e) => (e.kind === "answer" ? e.delta : "")).join("");
    expect(answer).toMatch(/^\*\*Hex & Breakfast\*\* is built: \[open it\]\(https:\/\/app\.test\/preview\/44444444-3333-4444-8555-666666666666\/hex-and-breakfast\/index\.html\)/);
    expect(answer).toContain("2 of 2 screens written by the models");
    expect(answer).toContain("Design check against the blueprint pictures: screen 1: 6/10, screen 2: 8/10");
    // the build was compared but not fixed (the team is judged on it as it stands), and the planner was never asked for an essay
    expect(team.calls()).toBe(2);
    expect(session.lastBuild).toMatchObject({ title: "Hex & Breakfast", written: 2, total: 2, worst: 6 });
    expect(ev.at(-1)).toMatchObject({ kind: "done", model: "built" });
  });

  it("DEMO_MODE builds, compares once and answers, with no fix pass", async () => {
    const session = mkSession({ id: SID });
    await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(scripted([draftJson(3)]).open, painter)));
    let compares = 0;
    const vision = async (_i: readonly InImage[], ask: string) => (ask.startsWith("These") ? ok({ text: SPEC, model: "m" }) : (compares++, ok({ text: '{"screens":[{"n":1,"score":3,"fix":["darker"]},{"n":2,"score":3,"fix":["darker"]},{"n":3,"score":3,"fix":["darker"]}]}', model: "m" })));
    const team = scripted([MODULE, MODULE, MODULE, JSON.stringify({ action: "answer", text: "Built." })]);
    const { ev } = await collect(runMain(session, input("summon it"), mkDeps(team.open, { ...painter, vision: vision as never, ...computer([], []), demo: () => true })));
    expect(compares).toBe(1);
    expect(team.calls()).toBe(4);
    expect(ev.some((e) => e.kind === "step" && /^Fix(ing|ed) screen/.test(e.label))).toBe(false);
    expect(ev.at(-1)).toMatchObject({ kind: "done" });
  });

  it("a contest ends with every team's app, the winner first", () => {
    const text = teamApps([
      { name: "Skeptic", winner: true, build: { link: "https://app.test/preview/a/x/index.html", written: 5, total: 5, scores: "screen 1: 7/10" } },
      { name: "Maximalist", winner: false, build: { link: "https://app.test/preview/b/x/index.html", written: 4, total: 5, scores: "" } },
      { name: "Quiet", winner: false, build: null },
    ]);
    expect(text).toBe("\n\n**Every team's app:**\n- **Skeptic** (winner): [open its app](https://app.test/preview/a/x/index.html) · 5 of 5 screens written · design check screen 1: 7/10\n- **Maximalist**: [open its app](https://app.test/preview/b/x/index.html) · 4 of 5 screens written");
    expect(teamApps([{ name: "Quiet", winner: true, build: null }])).toBe("");
  });

  it("a build already at the bar is compared once and not touched again", async () => {
    const session = mkSession({ id: SID });
    await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(scripted([draftJson(2)]).open, painter)));
    let compares = 0;
    const vision = async (_i: readonly InImage[], ask: string) => (ask.startsWith("These") ? ok({ text: SPEC, model: "m" }) : (compares++, ok({ text: '{"screens":[{"n":1,"score":9},{"n":2,"score":8}]}', model: "m" })));
    const team = scripted([MODULE, MODULE, JSON.stringify({ action: "answer", text: "Built." })]);
    const { ev } = await collect(runMain(session, input("summon it"), mkDeps(team.open, { ...painter, vision: vision as never, ...computer([], []) })));
    expect(compares).toBe(1);
    expect(team.calls()).toBe(3);
    expect(ev.some((e) => e.kind === "step" && e.label === "Design check: 8/10 on the weakest screen")).toBe(true);
  });

  it("a screen no model could write keeps its placeholder, a broken one is never written, and the app still opens", async () => {
    const session = mkSession({ id: SID });
    await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(scripted([draftJson(2)]).open, painter)));
    const vision = async (_i: readonly InImage[], ask: string) => (ask.startsWith("These") ? ok({ text: SPEC, model: "m" }) : ok({ text: '{"screens":[{"n":1,"score":9},{"n":2,"score":9}]}', model: "m" }));
    // a whole screen with its closing brace missing: it would stop the module from loading at all
    const broken = 'import { html } from "@app/ui.js";\nconst CABINS = ["Hollow Pines", "Raven Loft", "Mire House"];\nexport default function Broken() { return html`<p>${CABINS.join(", ")}</p>`;\n';
    const written: string[] = [];
    // screen 1: broken twice (the repair is broken too); screen 2: no module at all
    const team = scripted([broken, "Sorry, I cannot help with that.", broken, "still no code", JSON.stringify({ action: "answer", text: "Built." })]);
    const { ev } = await collect(runMain(session, input("summon it"), mkDeps(team.open, { ...painter, vision: vision as never, ...computer(written, []) })));
    const errors = ev.flatMap((e: CEvent) => (e.kind === "step" && e.state === "error" && /screen/.test(e.label) ? [e.detail ?? ""] : []));
    expect(errors.some((d) => d.startsWith("kept the screen as it was: syntax error")), errors.join(" | ")).toBe(true);
    // the placeholders are still there, and nothing broken was written over them
    expect(written.filter((p) => p.includes("/screens/"))).toEqual(["hex-and-breakfast/screens/s1.js", "hex-and-breakfast/screens/s2.js"]);
    const answer = team.prompts.find((p) => p.includes("USER REQUEST:"))!;
    expect(answer).toContain("0 of 2 screens written");
    expect(answer).toContain("kept as a placeholder");
    expect(ev.at(-1)).toMatchObject({ kind: "done" });
  });
});
