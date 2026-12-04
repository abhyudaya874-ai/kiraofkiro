import { describe, expect, it } from "vitest";
import { resolveSpec } from "@/lib/charts/spec";
import { AXES, draftIdeas, ideaMessages, ideaRadar, ideaTable, keepsPercent, parseIdeas, reimaginedTask } from "./ideas";
import { collect, scripted } from "./fakes";
import { resetCooldowns } from "./model";

const orig = { title: "Frankenbook", category: "Frankenstein", summary: "narrated AI storybooks", scores: [9, 8, 7, 9, 8, 6, 2] };
const idea = (title: string, scores = [7, 8, 6, 8, 6, 9, 10]) => ({ title, category: "Costume Contest", pitch: "a haunted storybook read by the browser's own voice", keeps: "a narrated story", changes: "no ElevenLabs", builtWith: "speechSynthesis and our models", scores });
const reply = (ideas: object[]) => JSON.stringify({ original: orig, ideas });

describe("parseIdeas", () => {
  it("reads the original and the ideas", () => {
    const p = parseIdeas(reply([idea("Whisper Tales"), idea("The Talking Grimoire")]));
    expect(p.ok && p.ideas.map((i) => i.title)).toEqual(["Whisper Tales", "The Talking Grimoire"]);
  });
  it("drops ideas already shown and repeats, and needs two left", () => {
    expect(parseIdeas(reply([idea("Whisper Tales"), idea("whisper tales"), idea("Bone Radio")]), [])).toMatchObject({ ok: true, ideas: [{ title: "Whisper Tales" }, { title: "Bone Radio" }] });
    expect(parseIdeas(reply([idea("Whisper Tales"), idea("Bone Radio")]), ["Bone Radio"]).ok).toBe(false);
  });
  it.each([
    ["not JSON", "here are some ideas"],
    ["a wrong category", reply([{ ...idea("A one"), category: "Best Startup" }, idea("B one")])],
    ["the wrong number of scores", reply([idea("A one", [1, 2, 3]), idea("B one")])],
    ["a score over 10", reply([idea("A one", [11, 1, 1, 1, 1, 1, 1]), idea("B one")])],
  ])("refuses %s", (_w, t) => expect(parseIdeas(t).ok).toBe(false));
});

describe("how much an idea keeps", () => {
  it("is computed from the first four axes, not by the model", () => {
    expect(keepsPercent([9, 8, 7, 9, 0, 0, 0], [9, 8, 7, 9, 10, 10, 10])).toBe(100);
    expect(keepsPercent([10, 10, 10, 10], [0, 0, 0, 0])).toBe(0);
    expect(keepsPercent([9, 8, 7, 9], [7, 8, 6, 8])).toBe(90);
  });
});

describe("the radar against the original", () => {
  const spec = ideaRadar(orig, idea("Whisper Tales") as never);
  it("has one row per axis and both projects as series", () => {
    expect(spec.type).toBe("radar");
    expect(spec.data.map((r) => r.axis)).toEqual([...AXES]);
    expect(spec.y).toEqual(["Original: Frankenbook", "Built: Whisper Tales"]);
    expect(spec.why).toContain("Keeps 90%");
  });
  it("is a chart the chart checker accepts as it is", () => {
    const r = resolveSpec(spec);
    expect(r.spec.type).toBe("radar");
  });
  it("has a readable table twin", () => expect(ideaTable(orig as never, idea("Whisper Tales") as never)).toContain("| Runs with no keys | 2 | 10 |"));
});

describe("drafting", () => {
  it("a later round lists every title already shown", () => {
    const m = ideaMessages({ project: "p", blocker: "b", missing: "an ElevenLabs key", available: "speechSynthesis", seen: ["Whisper Tales"], round: 1 });
    expect(m[1].content).toContain("Do NOT repeat these: Whisper Tales");
  });
  it("falls through a model whose ideas are unusable, and keeps the first original for every later round", async () => {
    resetCooldowns();
    const model = scripted(["no json", reply([idea("Whisper Tales"), idea("Bone Radio")])]);
    const deps = { model: { open: model.open, now: () => 1000, models: [{ provider: "groq" as const, model: "a" }, { provider: "groq" as const, model: "b" }] } };
    const { ret } = await collect(draftIdeas("x", deps, { project: "p", blocker: "b", missing: "m", available: "a" }));
    expect(ret?.ideas.map((i) => i.title)).toEqual(["Whisper Tales", "Bone Radio"]);
    const again = scripted([JSON.stringify({ original: { ...orig, title: "Something else" }, ideas: [idea("Coffin FM"), idea("Moth Choir")] })]);
    const { ret: r2 } = await collect(draftIdeas("x", { model: { ...deps.model, open: again.open } }, { project: "p", blocker: "b", missing: "m", available: "a", prior: ret! }));
    expect(r2).toMatchObject({ round: 1, original: { title: "Frankenbook" }, seen: ["Whisper Tales", "Bone Radio", "Coffin FM", "Moth Choir"] });
  });
  it("the build task says to need no key and to show what is different", () => {
    const t = reimaginedTask({ original: orig as never, ideas: [], round: 0, seen: [] }, idea("Whisper Tales") as never, "Build Frankenbook");
    expect(t).toContain("no paid key");
    expect(t).toContain("what is different from the original");
  });
});
