import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_REDRAWS, MAX_SCREENS, applyEdit, blueprintBrief, blueprintIntro, cardOf, draftMessages, drawPrompt, editMessages, editRefusal, fromDraft, isBuildRequest, listChanges, parseBlueprintReply, readDraft, safePicture, type Blueprint,
} from "./blueprint";
import { MAIN_SYSTEM } from "./main-actions";
import { drawMissing, drawScreens, missingScreens } from "./blueprint-run";
import { getPicture, resetBlueprints } from "./blueprint-store";
import type { CEvent } from "./events";
import { collect, mkDeps, mkSession, scripted } from "./fakes";
import { hybridMessage } from "./hybrid";
import { WAITING_FOR_YOU, runMain } from "./main-agent";
import { resetCooldowns } from "./model";
import { buildsAnApp } from "./main-actions";
import { resetWorkbenches, workbench } from "./workbench";

const screen = (i: number, extra = "") => ({ title: `Screen ${i}`, shows: `What screen ${i} lets you do`, picture: `A candlelit cabin room ${i} with three glowing listing cards on a wooden wall${extra}` });
const draftJson = (n = 3, o: Record<string, unknown> = {}) => JSON.stringify({
  title: "Hex & Breakfast", pitch: "A cabin that rents itself to the dead.", twist: "Dark mode is a haunting.", takes: [],
  features: ["Listings of haunted cabins", "Dark mode turns the page into a haunted cabin", "A flashlight follows the cursor"],
  tasks: ["Write the listing page", "Add the dark-mode haunting", "Mask the page with a cursor flashlight"],
  style: "Candlelit purple and ember orange, rough wood, soft glow",
  screens: Array.from({ length: n }, (_, i) => screen(i + 1)),
  ...o,
});
const bp = (n = 3): Blueprint => fromDraft(readDraft(draftJson(n))!, { id: "11111111-2222-4333-8444-555555555555", kind: "chat", request: "Rebuild @spookbnb as a web app", imageNotes: [], at: 0 });
/** The first words of the approved blueprint as the planner and the builders get it (MAIN_SYSTEM only names it). */
const BRIEF = "THE APPROVED BLUEPRINT (the person saw its pictures";
const JPEG = "/9j/".padEnd(400, "A");
const painter = (fail: (prompt: string) => boolean = () => false) => {
  const prompts: string[] = [];
  const draw = async (prompt: string) => {
    prompts.push(prompt);
    return fail(prompt) ? { ok: false as const, degraded: true as const, reason: "nvidia: HTTP 500" } : { ok: true as const, data: { jpeg: JPEG, model: "flux-3-image-klein", width: 1280, height: 800 } };
  };
  return { draw, prompts };
};

beforeEach(() => {
  resetBlueprints();
  resetCooldowns();
  resetWorkbenches();
});

describe("which planner actions build an app", () => {
  const spawn = (task: string, tools: string[] = ["terminal"]) => ({ action: "spawn" as const, name: "XShinigami", focus: "f", blocker: "b", task, tools: tools as never });
  it.each([
    [{ action: "delegate" as const, agent: "terminal" as const, task: "Write index.html for the game and serve it on 8000" }, true],
    [{ action: "delegate" as const, agent: "terminal" as const, task: "Scaffold a Vite React app in /workspace/app" }, true],
    [{ action: "delegate" as const, agent: "terminal" as const, task: "Run the tests and report failures" }, false],
    [{ action: "delegate" as const, agent: "research" as const, task: "Find how to build a web app with MediaPipe" }, false],
    [spawn("Build the haunted calculator page"), true],
    [spawn("Build the haunted calculator page", ["search", "read"]), false],
  ])("%j -> %s", (a, want) => expect(buildsAnApp(a)).toBe(want));
});

describe("when a blueprint comes first", () => {
  it.each([
    ["Rebuild @spookbnb as a web app", true],
    ["make a hybrid of @faxi and @bluekai", true],
    ["build me a pumpkin game", true],
    ["create a landing page for my bakery", true],
    [hybridMessage({ text: "@spookbnb haunted rentals", shots: 0 }, { text: "@impulsekit reflex game", shots: 0 }), true],
    ["Rebuild Frankenbook", true],
    ["recreate faxi for me", true],
    ["build pumpkin slicer with hand tracking", true],
    ["can you build a todo list with ghosts", true],
    ["remix seance and grim repo", true],
    ["make spookbnb but for vampires", true],
    ["make a pumpkin game", true],
    ["code up a haunted calculator", true],
    // @mentions alone are a request for those apps (a hybrid when there are two or more), in every box
    ["@interactionkit, @spookbnb", true],
    ["@interactionkit @spookbnb", true],
    ["@interaction kit, @spookybnb", true],
    ["@champa and @spamrescue for my emails", true],
    ["@spookbnb", true],
    ["@spookbnb but for vampires", true],
    ["@seance on a world map of ghosts", true],
    ["@spookbnb tell me what it does", false],
    ["@spookbnb what did it win", false],
    ["@faxi @bluekai which one is harder?", false],
    ["@spookbnb summary please", false],
    ["what did @spookbnb win?", false],
    ["how do I build an app?", false],
    ["what is the weather in Pune", false],
    ["make me a coffee", false],
    ["build a report on PayPal fees", false],
    ["create an automation that checks prices daily", false],
    ["make a chart of the verdicts", false],
  ])("%s -> %s", (text, want) => expect(isBuildRequest(text)).toBe(want));

  it("a hybrid is spooky and asks for its blueprint before the build", () => {
    const m = hybridMessage({ text: "a", shots: 0 }, { text: "b", shots: 0 });
    expect(m).toContain("HAUNTED HYBRID");
    expect(m).toContain("blueprint first");
  });
});

describe("the theme is the model's to choose", () => {
  const FIXED = /death note|shinigami|\bnotebooks?\b|\bapples?\b|\bink\b|\bcandles?\b|\bcandlelight\b/i;
  const PLANNER_FIXED = /death note|\bnotebooks?\b|\bapples?\b|\bink\b|\bcandles?\b|\bcandlelight\b/i;
  it("no prompt the models get names a theme, a franchise or its props", () => {
    // a blueprint with no theme words of its own, so anything found was put there by our code
    const plain = { ...bp(), style: "Muted teal and grey", screens: bp().screens.map((s) => ({ ...s, picture: "A list of tasks on a desk" })) };
    const draft = draftMessages({ request: "build a todo app", imageNotes: [], winners: "", kind: "chat" }).map((m) => m.content).join("\n");
    const edit = editMessages(plain, { kind: "plan" }, "add tags").map((m) => m.content).join("\n");
    for (const text of [draft, edit, hybridMessage({ text: "a", shots: 0 }, { text: "b", shots: 0 }), drawPrompt(plain, plain.screens[0]), drawPrompt(plain, plain.screens[0], true)]) expect(text).not.toMatch(FIXED);
    // the planner's own team is named after the cast (Kira, Watari, the shinigami it creates), so only the franchise's title and props are banned there
    expect(MAIN_SYSTEM).not.toMatch(PLANNER_FIXED);
    expect(draft).toContain("choose freely which kind of spooky");
    expect(draft).toContain("If the request names a theme");
  });

  it("shows the intro the model wrote, in its voice, and falls back to plain words", () => {
    const voiced = fromDraft(readDraft(draftJson(2, { intro: "Pull up a chair by the radio, the static has a story." }))!, { id: "x", kind: "chat", request: "r", imageNotes: [], at: 0 });
    expect(blueprintIntro(voiced, false)).toMatch(/^Pull up a chair by the radio/);
    expect(blueprintIntro(bp(), false)).toMatch(/^Here is the blueprint: \*\*Hex & Breakfast\*\*/);
    expect(blueprintIntro(bp(), false)).toContain("Say **summon it**");
  });
});

describe("reading a draft", () => {
  it("keeps 2 to 5 screens: more are cut to 5, fewer than 2 is not a blueprint", () => {
    expect(readDraft(draftJson(8))?.screens).toHaveLength(MAX_SCREENS);
    expect(readDraft(draftJson(1))).toBeNull();
    expect(readDraft("no json here")).toBeNull();
  });

  it("starts every screen pending at version 1 with a stable key, and the card never carries the picture prompts", () => {
    const b = bp();
    expect(b.screens.map((s) => [s.key, s.version, s.drawn])).toEqual([["s1", 1, "pending"], ["s2", 1, "pending"], ["s3", 1, "pending"]]);
    expect(JSON.stringify(cardOf(b))).not.toContain("candlelit cabin room");
    expect(cardOf(b).redrawsLeft).toBe(MAX_REDRAWS);
  });

  it("asks the image model for a clean screenshot with no words, within its 2000 characters", () => {
    const b = bp();
    const p = drawPrompt({ ...b, style: "x".repeat(3000) }, b.screens[0]);
    expect(p.length).toBeLessThanOrEqual(2000);
    expect(drawPrompt(b, b.screens[1])).toContain("No readable text");
  });
});

describe("changing a picture changes the plan with it", () => {
  const edit = draftJson(3, {
    features: ["Listings of haunted cabins", "Dark mode turns the page into a haunted cabin", "A flashlight follows the cursor", "A blood red door opens the escape room"],
    style: "Bright pastel spring colours",
    screens: [screen(1, " and a ghost"), screen(2, " and a blood red door"), screen(3)],
  });

  it("redraws only that picture, keeps the other screens and the style, and lists what the plan gained", () => {
    const r = applyEdit(bp(), { kind: "picture", n: 2 }, "make the door blood red", edit, 5);
    if (!r.ok) throw new Error(r.why);
    expect(r.redraw).toEqual([2]);
    expect(r.blueprint.screens[1]).toMatchObject({ key: "s2", version: 2, drawn: "pending" });
    expect(r.blueprint.screens[1].picture).toContain("blood red door");
    expect(r.blueprint.screens[0].picture).not.toContain("ghost");
    expect(r.blueprint.style).toBe(bp().style);
    expect(r.blueprint.changes).toEqual(["Feature added: A blood red door opens the escape room", "Picture 2 redrawn: Screen 2"]);
    expect(cardOf(r.blueprint).redrawsLeft).toBe(MAX_REDRAWS - 1);
  });

  it("still redraws the picture with the wish when the model left its description alone", () => {
    const r = applyEdit(bp(), { kind: "picture", n: 1 }, "add a raven on the roof", draftJson(3), 5);
    expect(r.ok && r.blueprint.screens[0].picture).toContain("Change: add a raven on the roof");
  });

  it("stops at 5 redraws per blueprint, before any model is asked", () => {
    const spent = { ...bp(), redraws: MAX_REDRAWS };
    expect(editRefusal(spent, { kind: "picture", n: 1 })).toContain(`All ${MAX_REDRAWS} redraws`);
    expect(applyEdit(spent, { kind: "picture", n: 1 }, "x", edit, 0)).toMatchObject({ ok: false });
    expect(editRefusal(bp(), { kind: "picture", n: 4 })).toContain("no picture 4");
  });
});

describe("changing the plan", () => {
  it("redraws the screens whose picture changed while redraws last, and marks the rest out of date", () => {
    const b = { ...bp(), redraws: MAX_REDRAWS - 1 };
    const text = draftJson(3, { tasks: ["Write the listing page", "Add a leaderboard of the bravest guests"], screens: [{ ...screen(1, " and a leaderboard"), from: 1 }, { ...screen(2, " at midnight"), from: 2 }, { ...screen(3), from: 3 }] });
    const r = applyEdit(b, { kind: "plan" }, "add a leaderboard", text, 9);
    if (!r.ok) throw new Error(r.why);
    expect(r.redraw).toEqual([1]);
    expect(r.blueprint.screens.map((s) => s.stale)).toEqual([false, true, false]);
    expect(r.blueprint.changes).toContain("Task added: Add a leaderboard of the bravest guests");
    expect(r.blueprint.changes).toContain("Task removed: Add the dark-mode haunting");
    expect(r.blueprint.changes).toContain("Picture 2 is out of date: no redraws left");
  });

  it("a screen moved by the plan keeps its key, so it keeps its picture", () => {
    const text = draftJson(3, { screens: [{ ...screen(3), from: 3 }, { ...screen(1), from: 1 }, { ...screen(2), from: 2 }], features: ["Listings of haunted cabins", "A flashlight follows the cursor"] });
    const r = applyEdit(bp(), { kind: "plan" }, "drop the dark mode feature, show the third screen first", text, 1);
    expect(r.ok && r.blueprint.screens.map((s) => s.key)).toEqual(["s3", "s1", "s2"]);
    expect(r.ok && r.redraw).toEqual([]);
  });

  it("a rewrite that changes nothing says so instead of pretending", () => {
    expect(applyEdit(bp(), { kind: "plan" }, "make it better", draftJson(3), 1)).toMatchObject({ ok: false });
  });

  it("lists added and removed lines, ignoring case and punctuation", () => {
    expect(listChanges("Task", ["Write it.", "Ship it"], ["write it", "Test it"])).toEqual(["Task added: Test it", "Task removed: Ship it"]);
  });
});

describe("the person's typed reply", () => {
  const b = bp();
  it.each([
    ["summon it", { kind: "approve", extra: "" }],
    ["Yes!", { kind: "approve", extra: "" }],
    ["yes, but make it two-player", { kind: "plan", wish: "make it two-player" }],
    ["picture 2: make the door blood red", { kind: "picture", n: 2 }],
    ["in screen 3 add a raven", { kind: "picture", n: 3 }],
    ["scrap it", { kind: "reject" }],
    ["add a leaderboard", { kind: "plan", wish: "add a leaderboard" }],
    ["how long will it take?", { kind: "other" }],
    ["picture 9 bigger", { kind: "plan" }],
    ["build a pumpkin game", { kind: "new" }],
    ["@faxi @bluekai", { kind: "new" }],
    ["@spookbnb but for vampires", { kind: "plan" }],
    ["rebuild it with three.js", { kind: "plan" }],
    ["make it a game", { kind: "plan" }],
  ])("%s", (text, want) => expect(parseBlueprintReply(text, b)).toMatchObject(want));
});

describe("pictures the image model will draw", () => {
  it("turns words NVIDIA's filter refuses into spooky ones it accepts", () => {
    expect(safePicture("a button in blood-red ink, a bloody knife, corpses on the floor")).toBe("a button in deep crimson ink, a crimson knife, ghosts on the floor");
    expect(safePicture("skulls, scythes and a ghostly hand")).toBe("skulls, scythes and a ghostly hand");
  });

  it("asks for a page, never a device, in words FLUX draws (\"a flat capture ... edge to edge\" was filtered every time)", () => {
    const p = drawPrompt(bp(), bp().screens[0]);
    expect(p).toContain("no phone or laptop around it");
    expect(p).not.toMatch(/capture|edge to edge/i);
  });

  it("never sends the grain words FLUX refuses, and the second try leaves the shared style out", () => {
    expect(safePicture("all screens share a slight grain texture for an old-film feel, rough wood grain, subtle film grain")).toBe("all screens share a slight texture for an vintage feel, rough wood texture, subtle vintage haze");
    const grainy = { ...bp(), style: "Muted midnight blues with a slight grain texture" };
    expect(drawPrompt(grainy, grainy.screens[0])).not.toMatch(/grain/i);
    expect(drawPrompt(grainy, grainy.screens[0], true)).not.toContain("Look and feel");
  });

  it("a refused picture is tried once more with the softer prompt before the frame is left empty", async () => {
    const b = bp(2);
    const p = painter((prompt) => !prompt.includes("family-friendly"));
    const drawn = (await collect(drawScreens({ agent: "main", deps: mkDeps(scripted([]).open, { draw: p.draw }) }, b, [1, 2], false))).ret;
    expect(drawn.screens.map((s) => s.drawn)).toEqual(["ok", "ok"]);
    expect(p.prompts).toHaveLength(4);
  });

  it("an empty frame can be drawn again for free, and only the empty ones are", async () => {
    const b = bp(3);
    // screen 2 by its own picture's words (the prompt no longer numbers the screens: FLUX drew "screen 2 of 3" into the picture)
    const failing = painter((prompt) => prompt.includes("cabin room 2 "));
    const first = (await collect(drawScreens({ agent: "main", deps: mkDeps(scripted([]).open, { draw: failing.draw }) }, b, [1, 2, 3], false))).ret;
    expect(missingScreens(first)).toEqual([2]);
    const again = painter();
    const second = (await collect(drawMissing({ agent: "main", deps: mkDeps(scripted([]).open, { draw: again.draw }) }, first))).ret;
    expect(again.prompts).toHaveLength(1);
    expect(missingScreens(second)).toEqual([]);
    expect(second.redraws).toBe(0);
    expect(second.changes).toEqual([]);
  });
});

describe("drawing", () => {
  it("stores each picture under its key; a failed redraw is given back and the old picture stays, marked out of date", async () => {
    const b = bp(2);
    const ok = painter();
    const drawn = (await collect(drawScreens({ agent: "main", deps: mkDeps(scripted([]).open, { draw: ok.draw }) }, b, [1, 2], false))).ret;
    expect(drawn.screens.map((s) => s.drawn)).toEqual(["ok", "ok"]);
    expect(getPicture(b.id, "s2")?.version).toBe(1);
    const next = { ...drawn, redraws: 1, screens: drawn.screens.map((s) => (s.n === 2 ? { ...s, version: 2, drawn: "pending" as const } : s)), changes: ["Picture 2 redrawn: Screen 2"] };
    const bad = painter(() => true);
    const after = (await collect(drawScreens({ agent: "main", deps: mkDeps(scripted([]).open, { draw: bad.draw }) }, next, [2], true))).ret;
    expect(after.redraws).toBe(0);
    expect(after.screens[1]).toMatchObject({ version: 1, drawn: "ok", stale: true });
    expect(after.changes).toEqual(["Picture 2 could not be redrawn, so it shows the screen as it was"]);
  });
});

describe("in a chat: the blueprint, a picture change, then summon it (scripted model, fake painter)", () => {
  const input = (prompt: string) => ({ prompt, attachments: [], path: "/", pageContext: null, interactive: true });
  const cards = (ev: CEvent[]) => ev.flatMap((e) => (e.kind === "blueprint" ? [e.card] : []));

  it("draws first, waits, redraws the picture with the plan, and builds the blueprint the person approved", async () => {
    const session = mkSession();
    const p = painter();
    const first = await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(scripted([draftJson(3)]).open, { draw: p.draw })));
    expect(cards(first.ev)[0]).toMatchObject({ title: "Hex & Breakfast", redrawsLeft: MAX_REDRAWS });
    expect(cards(first.ev)[0].screens.map((s) => s.drawn)).toEqual(["ok", "ok", "ok"]);
    expect(first.ev.at(-1)).toMatchObject({ kind: "done", model: WAITING_FOR_YOU });
    expect(p.prompts).toHaveLength(3);
    expect(session.blueprint).toBeTruthy();

    const edit = draftJson(3, { features: ["Listings of haunted cabins", "Dark mode turns the page into a haunted cabin", "A flashlight follows the cursor", "A blood red door opens the escape room"], screens: [screen(1), screen(2, " and a blood red door"), screen(3)] });
    const second = await collect(runMain(session, input("picture 2: make the door blood red"), mkDeps(scripted([edit]).open, { draw: p.draw })));
    const changed = cards(second.ev)[0];
    expect(changed.screens[1]).toMatchObject({ key: "s2", version: 2, drawn: "ok" });
    expect(changed.changes).toContain("Feature added: A blood red door opens the escape room");
    expect(changed.redrawsLeft).toBe(MAX_REDRAWS - 1);
    expect(p.prompts).toHaveLength(4);
    // the change reaches the painter in words its content filter accepts ("blood red" is refused); the plan keeps the person's words
    expect(p.prompts[3]).toContain("deep crimson door");
    expect(p.prompts[3]).not.toMatch(/blood/i);

    const planner = scripted([JSON.stringify({ action: "answer", text: "It is built." })]);
    const third = await collect(runMain(session, input("summon it"), mkDeps(planner.open, { draw: p.draw })));
    expect(cards(third.ev)).toEqual([]);
    // the screens are written first, each from the blueprint as approved: the edited feature reaches them
    const screens = planner.prompts.filter((x) => x.startsWith("You write ONE screen"));
    expect(screens).toHaveLength(3);
    for (const x of screens) expect(x).toContain("A blood red door opens the escape room");
    // then the planner answers, with the blueprint and the request in its prompt
    const answer = planner.prompts.find((x) => x.includes("USER REQUEST:"))!;
    expect(answer).toContain(BRIEF);
    expect(answer).toContain("A blood red door opens the escape room");
    expect(answer).toContain("USER REQUEST: Rebuild @spookbnb as a web app");
    expect(answer).toContain("THE BUILD of \"Hex & Breakfast\"");
    expect(session.blueprint).toBeUndefined();
  });

  it("whoever builds gets the approved blueprint word for word: every screen is written from it, and a picture edit reaches them", async () => {
    const session = mkSession();
    const p = painter();
    await collect(runMain(session, input("Rebuild @spookbnb as a web app"), mkDeps(scripted([draftJson(3)]).open, { draw: p.draw })));
    const edit = draftJson(3, { features: ["Listings of haunted cabins", "A ghost holds a black notebook on every card"], screens: [screen(1), screen(2, " and a ghost with a notebook"), screen(3)] });
    await collect(runMain(session, input("picture 2: a ghost holding a black notebook"), mkDeps(scripted([edit]).open, { draw: p.draw })));
    const team = scripted([JSON.stringify({ action: "answer", text: "Done." })]);
    const { ev } = await collect(runMain(session, input("summon it"), mkDeps(team.open, { draw: p.draw })));
    // ScribeShinigami is the builder the person sees, and it is told what it builds
    const task = ev.find((e) => e.kind === "message" && e.from === "main" && e.to.startsWith("custom-ScribeShinigami-"));
    expect(task && task.kind === "message" && task.text).toContain('Build "Hex & Breakfast" in /workspace/hex-and-breakfast');
    const screens = team.prompts.filter((x) => x.startsWith("You write ONE screen"));
    expect(screens).toHaveLength(3);
    for (const x of screens) expect(x).toContain("A ghost holds a black notebook on every card");
  });

  it("whatever the words, a chat stops for a blueprint before the planner's first shinigami or terminal job builds an app", async () => {
    const spawnIt = JSON.stringify({ action: "spawn", name: "CalcShinigami", focus: "web apps", blocker: "the whole app", task: "Write index.html for a haunted calculator and serve it.", tools: ["terminal", "look"] });
    const team = scripted([spawnIt, draftJson(2)]);
    const p = painter();
    const session = mkSession();
    const { ev } = await collect(runMain(session, input("i want a haunted calculator for my class"), mkDeps(team.open, { draw: p.draw })));
    expect(isBuildRequest("i want a haunted calculator for my class")).toBe(false);
    expect(cards(ev)).toHaveLength(1);
    expect(ev.some((e) => e.kind === "agent" && e.role === "custom")).toBe(false);
    expect(ev.at(-1)).toMatchObject({ kind: "done", model: WAITING_FOR_YOU });
    expect(team.prompts[1]).toContain("THE TEAM'S PLAN SO FAR: Write index.html for a haunted calculator");
    expect(session.blueprint).toBeTruthy();
  });

  it("two @mentions alone draw a hybrid's blueprint with pictures before the planner is asked anything", async () => {
    const team = scripted([draftJson(3, { takes: [{ from: "InteractionKit", what: "pinch to slice" }, { from: "SpookBnB", what: "the flashlight" }] })]);
    const p = painter();
    const session = mkSession();
    const { ev } = await collect(runMain(session, input("@interactionkit, @spookbnb"), mkDeps(team.open, { draw: p.draw })));
    expect(cards(ev)).toHaveLength(1);
    expect(cards(ev)[0].screens.map((s) => s.drawn)).toEqual(["ok", "ok", "ok"]);
    expect(p.prompts).toHaveLength(3);
    expect(team.calls()).toBe(1);
    expect(team.prompts[0]).toContain("InteractionKit");
    expect(team.prompts[0]).toContain("SpookBnB");
    expect(ev.at(-1)).toMatchObject({ kind: "done", model: WAITING_FOR_YOU });
  });

  it("the planner can ask for the blueprint itself", async () => {
    const team = scripted([JSON.stringify({ action: "blueprint", plan: "A ouija board that answers yes or no." }), draftJson(2)]);
    const { ev } = await collect(runMain(mkSession(), input("give me something fun for halloween night"), mkDeps(team.open, { draw: painter().draw })));
    expect(cards(ev)).toHaveLength(1);
  });

  it("research comes before it, and work that is not building an app never waits for one", async () => {
    const team = scripted([JSON.stringify({ action: "delegate", agent: "terminal", task: "Run the tests in /workspace/app and report failures." }), JSON.stringify({ action: "finish", summary: "2 failed." }), JSON.stringify({ action: "answer", text: "Two fail." })]);
    const { ev } = await collect(runMain(mkSession(), input("i want to know which tests fail"), mkDeps(team.open, { term: { exec: async () => ({ ok: true as const, data: { out: "2 failed", exit: 0, ms: 5 } }) } })));
    expect(cards(ev)).toEqual([]);
  });

  it("a follow-up to an app this chat already built changes it without a new blueprint", async () => {
    const session = mkSession({ id: "22222222-3333-4444-8555-666666666666" });
    workbench(session.id).build = { "calc/index.html": "<html></html>" };
    const spawnIt = JSON.stringify({ action: "spawn", name: "CalcShinigami", focus: "web apps", blocker: "a change", task: "Rewrite index.html to add a history panel.", tools: ["terminal"] });
    const team = scripted([spawnIt, JSON.stringify({ action: "finish", summary: "Added." }), JSON.stringify({ action: "answer", text: "Added." })]);
    const { ev } = await collect(runMain(session, input("i want a history panel too"), mkDeps(team.open)));
    expect(cards(ev)).toEqual([]);
    expect(ev.some((e) => e.kind === "agent" && e.role === "custom")).toBe(true);
  });

  it("a run nobody watches builds at once, with no blueprint", async () => {
    const planner = scripted([JSON.stringify({ action: "answer", text: "ok" })]);
    const { ev } = await collect(runMain(mkSession(), { ...input("Rebuild @spookbnb as a web app"), interactive: false }, mkDeps(planner.open)));
    expect(cards(ev)).toEqual([]);
    expect(planner.prompts[0]).not.toContain(BRIEF);
  });

  it("when no model can ink a blueprint, the team builds from the request and says so", async () => {
    const planner = scripted(["not json", JSON.stringify({ action: "answer", text: "ok" })]);
    const { ev } = await collect(runMain(mkSession(), input("Rebuild @spookbnb as a web app"), mkDeps(planner.open)));
    expect(cards(ev)).toEqual([]);
    expect(planner.prompts.at(-1)).toContain("No model could draw up a blueprint");
  });

  it("the approved blueprint goes into a Battle team's brief", () => {
    expect(blueprintBrief(bp())).toMatch(/^THE APPROVED BLUEPRINT/);
    expect(blueprintBrief(bp())).toContain("Tasks, in order:\n1. Write the listing page");
  });
});
