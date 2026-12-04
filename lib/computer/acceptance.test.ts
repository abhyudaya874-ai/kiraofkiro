import { beforeEach, describe, expect, it } from "vitest";
import {
  CHECKS_VERSION, HYBRID_PAIRS, answerProblems, autoReply, buildCases, checksFor, doneMeans, entryOf, grade, hybridPrompt, observe, parseJudge, pickCases, rebuildPrompt, repairMessage, unreachable,
  type Judge, type Observation, type ProbeLike,
} from "./acceptance";
import { NEEDS } from "./capabilities";
import { collect, mkDeps, mkSession, scripted } from "./fakes";
import { runMain } from "./main-agent";
import { mentionedWinners } from "./mentions";
import { resetCooldowns } from "./model";
import { WINNERS } from "./winners";
import { resetWorkbenches } from "./workbench";

const SID = "3ce10afe-9bc8-4d94-a495-bb4470324804";
const good: Observation = { ...unreachable("x"), loadError: null, status: 200, textChars: 120, controls: 4, canvases: 1, domChanged: true, shotChanged: true, listeners: 3, demo: 2, camera: { calls: 1, frames: 90 }, webgl: 1, map: true, audio: 1, speaks: 1, recog: 0, textBox: true, aiCalls: 2, storage: 1, sockets: 1 };
const yes: Judge = { works: true, matches: true, note: "a haunted rental page" };
const link = `Open it: https://x.trycloudflare.com/preview/${SID}/spook/index.html`;

describe("every winner can be asked for and graded", () => {
  it("there are 60 winners, each with a prompt that @-mentions it and fits a message", () => {
    expect(WINNERS).toHaveLength(60);
    for (const w of WINNERS) {
      const p = rebuildPrompt(w);
      expect(p.length, w.id).toBeLessThanOrEqual(2000);
      expect(mentionedWinners(p).map((x) => x.id), w.id).toEqual([w.id]);
    }
  });

  it("every need a winner has is in the catalog with at least one free stand-in, so nothing is unbuildable by design", () => {
    const byId = new Map(NEEDS.map((n) => [n.id, n]));
    for (const w of WINNERS) for (const n of w.needs) expect(byId.get(n)?.standIns.length ?? 0, `${w.id}: ${n}`).toBeGreaterThan(0);
  });

  it("each winner gets the six base musts, and a must for the hard part a browser can see", () => {
    for (const w of WINNERS) {
      const ids = checksFor([w]).filter((c) => c.must).map((c) => c.id);
      expect(ids.slice(0, 6), w.id).toEqual(["loads", "clean", "shows", "responds", "looks", "answer"]);
      if (w.needs.includes("camera")) expect(ids, w.id).toContain("camera");
      if (w.needs.includes("3d")) expect(ids, w.id).toContain("webgl");
      if (w.needs.includes("maps")) expect(ids, w.id).toContain("map");
    }
    expect(checksFor([WINNERS.find((w) => w.id === "typetodeath")!]).map((c) => c.id)).toEqual(["loads", "clean", "shows", "responds", "looks", "answer", "camera", "webgl", "sound", "ai", "saves"]);
  });

  it("the planner text lists every check once, and says how the check uses the page", () => {
    const checks = checksFor([WINNERS[0]]);
    const text = doneMeans(checks);
    expect(text).toContain("DONE MEANS");
    expect(text).toContain("data-demo");
    for (const c of checks) expect(text).toContain(c.brief);
    expect(text.split("\n")).toHaveLength(checks.length + 1);
  });
});

describe("the hybrids", () => {
  const ids = new Set(WINNERS.map((w) => w.id));
  it("30 pairs use every winner exactly once", () => {
    expect(HYBRID_PAIRS).toHaveLength(30);
    const used = HYBRID_PAIRS.flat();
    expect(new Set(used).size).toBe(60);
    for (const id of used) expect(ids.has(id), id).toBe(true);
  });

  it("every one of the 1770 possible pairs makes a message that fits and names both apps", () => {
    let n = 0;
    for (let i = 0; i < WINNERS.length; i++)
      for (let j = i + 1; j < WINNERS.length; j++) {
        const m = hybridPrompt(WINNERS[i], WINNERS[j]);
        expect(m.length).toBeLessThanOrEqual(2000);
        expect(mentionedWinners(m).map((x) => x.id)).toEqual([WINNERS[i].id, WINNERS[j].id]);
        n++;
      }
    expect(n).toBe(1770);
  });

  it("a hybrid is graded on both apps' needs, each check once, a must if either side needs it", () => {
    const a = WINNERS.find((w) => w.id === "interactionkit")!;
    const b = WINNERS.find((w) => w.id === "hauntedhouse")!;
    const c = checksFor([a, b]);
    expect(c.map((x) => x.id)).toEqual(["loads", "clean", "shows", "responds", "looks", "answer", "camera", "webgl"]);
    expect(new Set(c.map((x) => x.id)).size).toBe(c.length);
  });
});

describe("the cases", () => {
  it("90 cases: 60 winners then 30 hybrids, with unique names", () => {
    const all = buildCases();
    expect(all).toHaveLength(90);
    expect(new Set(all.map((c) => c.name)).size).toBe(90);
    expect(all.filter((c) => c.kind === "hybrid")[0]).toMatchObject({ name: "spookbnb+impulsekit", winners: ["spookbnb", "impulsekit"] });
  });

  it("BUILD_CASES picks groups and names, once each, and reports unknown names", () => {
    expect(pickCases("all").cases).toHaveLength(90);
    expect(pickCases("winners").cases).toHaveLength(60);
    expect(pickCases("hybrids,spookbnb+impulsekit").cases).toHaveLength(30);
    expect(pickCases("eliza, nope ,eliza")).toMatchObject({ cases: [{ name: "eliza" }], unknown: ["nope"] });
  });
});

describe("grading", () => {
  const checks = checksFor(WINNERS.filter((w) => ["interactionkit", "seance", "geospirits", "chimera", "prankix"].includes(w.id)));

  it("a page that does everything passes with 100", () => {
    const g = grade(checks, good, yes, link);
    expect(g.pass).toBe(true);
    expect(g.score).toBe(100);
  });

  it.each([
    ["loads", { status: 404 }],
    ["loads", { failedAssets: ["HTTP 404 https://cdn.jsdelivr.net/npm/three@0.0.0/build/three.module.js"] }],
    ["clean", { pageErrors: ["TypeError: x is undefined"] }],
    ["shows", { textChars: 3, controls: 0, canvases: 0 }],
    ["shows", { loading: true, canvases: 0 }],
    ["responds", { listeners: 0, camera: null }],
    ["responds", { domChanged: false, shotChanged: false }],
    ["camera", { camera: null }],
    ["camera", { camera: { calls: 1, frames: 2 } }],
    ["webgl", { webgl: 0 }],
    ["map", { map: false, webgl: 0 }],
  ] as [string, Partial<Observation>][])("a must that fails fails the build: %s %j", (id, patch) => {
    const g = grade(checks, { ...good, ...patch }, yes, link);
    expect(g.pass).toBe(false);
    expect(g.results.find((r) => r.id === id)?.ok).toBe(false);
  });

  it("the judge and the answer are musts too", () => {
    expect(grade(checks, good, { ...yes, matches: false }, link).pass).toBe(false);
    expect(grade(checks, good, null, link).pass).toBe(false);
    expect(grade(checks, good, yes, "Here is the code").pass).toBe(false);
  });

  it("a check that is only expected lowers the score but not the verdict", () => {
    const g = grade(checks, { ...good, speaks: 0, sockets: 0, storage: 0 }, yes, link);
    expect(g.pass).toBe(true);
    expect(g.score).toBeLessThan(100);
  });

  it("a canvas game that changed only its pixels responds; a page with no canvas needs its DOM to change", () => {
    expect(grade(checks, { ...good, domChanged: false }, yes, link).results.find((r) => r.id === "responds")?.ok).toBe(true);
    expect(grade(checks, { ...good, domChanged: false, canvases: 0 }, yes, link).results.find((r) => r.id === "responds")?.ok).toBe(false);
  });

  it("a webcam app with no click handlers responds when camera frames move its canvas", () => {
    const cam = { ...good, listeners: 0, domChanged: false, shotChanged: true, camera: { calls: 1, frames: 60 } };
    expect(grade(checks, cam, yes, link).results.find((r) => r.id === "responds")).toMatchObject({ ok: true, why: "camera frames, 2 data-demo; the screen changed when used" });
    expect(grade(checks, { ...cam, shotChanged: false }, yes, link).results.find((r) => r.id === "responds")?.ok).toBe(false);
  });

  it("AI PROXY calls this run cannot see neither pass nor fail", () => {
    const g = grade(checks, { ...good, aiCalls: null }, yes, link);
    expect(g.results.find((r) => r.id === "ai")).toMatchObject({ ok: null });
    expect(g.score).toBe(100);
  });

  it("a page that never opened fails every must that needs it, with the reason", () => {
    const g = grade(checks, unreachable("net::ERR_CONNECTION_REFUSED"), null, link);
    expect(g.pass).toBe(false);
    expect(g.results.find((r) => r.id === "loads")?.why).toContain("ERR_CONNECTION_REFUSED");
  });
});

describe("the judge, the answer and the entry page", () => {
  it("reads the judge's two words, and an unreadable answer is a failure", () => {
    expect(parseJudge("WORKS\nMATCHES\nA dark cabin with a flashlight")).toEqual({ works: true, matches: true, note: "A dark cabin with a flashlight" });
    expect(parseJudge("**WORKS**\n- DIFFERENT\nA login form")).toMatchObject({ works: true, matches: false });
    expect(parseJudge("I think it is fine")).toMatchObject({ works: false, matches: false });
  });

  it("flags an answer with no preview link or with pasted source", () => {
    expect(answerProblems(link)).toEqual([]);
    expect(answerProblems("Done!")).toEqual(["it gives no preview link"]);
    expect(answerProblems(`${link}\n\`\`\`html\n${"<p>x</p>\n".repeat(20)}\`\`\``)).toEqual(["it pastes the source code instead of linking the app"]);
  });

  it("checks the page the answer links, else the last index page written", () => {
    expect(entryOf(link, [])).toBe("spook/index.html");
    expect(entryOf(`see /preview/${SID}/game/.`, [])).toBe("game/index.html");
    expect(entryOf("done", ["/workspace/a/index.html", "/workspace/a/app.js", "/workspace/b/index.html"])).toBe("b/index.html");
    expect(entryOf("done", ["/workspace/notes.md"])).toBeNull();
  });
});

describe("the probe's counts become an observation", () => {
  const sig = { h: 1, textChars: 50, controls: 3, els: 40, canvases: 0, map: false, textBox: true, loading: false };
  const spy = { listeners: 2, inline: 1, audio: 0, plays: 1, speaks: 1, recog: 0, webgl: 1, sockets: 0, storage: 2 };
  const probe: ProbeLike = { status: 200, loadError: null, pageErrors: [], failedAssets: [], aiCalls: 3, before: sig, after: { ...sig, h: 2 }, navigated: false, shotChanged: true, demo: 1, spy: [spy, { ...spy, inline: 4 }], camera: null };

  it("sums the counts over the page's lives and takes the largest inline-handler snapshot", () => {
    expect(observe(probe, true)).toMatchObject({ listeners: 8, audio: 2, speaks: 2, webgl: 2, storage: 4, domChanged: true, aiCalls: 3 });
  });

  it("leaving the page counts as a change, an unchanged page does not, and AI calls are hidden where no proxy answers", () => {
    expect(observe({ ...probe, after: sig }, false)).toMatchObject({ domChanged: false, aiCalls: null });
    expect(observe({ ...probe, after: sig, navigated: true }, true).domChanged).toBe(true);
  });
});

describe("the repair loop's message", () => {
  it("lists what failed, musts first, and asks to fix only that", () => {
    const g = grade(checksFor([WINNERS.find((w) => w.id === "typetodeath")!]), { ...good, pageErrors: ["ReferenceError: hands is not defined"], storage: 0, camera: null }, yes, link);
    const m = repairMessage("pumpkin/index.html", g);
    expect(m).toContain("opened the page pumpkin/index.html");
    expect(m.indexOf("- clean")).toBeLessThan(m.indexOf("- saves (expected)"));
    expect(m).toContain("ReferenceError: hands is not defined");
    expect(m).toContain("do not start over");
  });

  it("always fits a message", () => {
    const g = grade(checksFor(WINNERS), { ...unreachable("x".repeat(500)), pageErrors: Array(20).fill("E".repeat(300)) }, null, "");
    expect(repairMessage(null, g).length).toBeLessThanOrEqual(2000);
  });

  it("takes the recommended option when nobody is there", () => {
    expect(autoReply({ kind: "approval", recommend: 2 })).toBe("2");
    expect(autoReply({ kind: "approval", recommend: 0 })).toBe("1");
    expect(autoReply({ kind: "handoff" })).toBe("continue");
    expect(autoReply({ kind: "blueprint" })).toBe("summon it");
  });

  it("has a version, so reports graded under old checks are built again", () => {
    expect(CHECKS_VERSION).toBeGreaterThanOrEqual(1);
  });
});

describe("the planner is told the bar for every winner (no network, scripted model)", () => {
  beforeEach(() => {
    resetCooldowns();
    resetWorkbenches();
  });

  it.each(WINNERS.map((w) => [w.id, w] as const))("%s: its notes and its DONE MEANS reach the planner", async (_id, w) => {
    const model = scripted([JSON.stringify({ action: "answer", text: "ok" })]);
    await collect(runMain(mkSession(), { prompt: rebuildPrompt(w), attachments: [], path: "/", pageContext: null, interactive: false }, mkDeps(model.open)));
    const first = model.prompts[0];
    expect(first).toContain(`- ${w.name}`);
    expect(first).toContain("DONE MEANS");
    for (const c of checksFor([w])) expect(first).toContain(c.brief);
  });

  it("a hybrid's planner gets both winners and the joined bar", async () => {
    const [x, y] = HYBRID_PAIRS[1];
    const a = WINNERS.find((w) => w.id === x)!;
    const b = WINNERS.find((w) => w.id === y)!;
    const model = scripted([JSON.stringify({ action: "answer", text: "ok" })]);
    await collect(runMain(mkSession(), { prompt: hybridPrompt(a, b), attachments: [], path: "/", pageContext: null, interactive: false }, mkDeps(model.open)));
    expect(model.prompts[0]).toContain(`- ${a.name}`);
    expect(model.prompts[0]).toContain(`- ${b.name}`);
    for (const c of checksFor([a, b])) expect(model.prompts[0]).toContain(c.brief);
  });
});
