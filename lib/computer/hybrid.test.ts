import { describe, expect, it } from "vitest";
import { collect, mkDeps, mkSession, scripted } from "./fakes";
import { hybridMessage, shotName, sideReady } from "./hybrid";
import { runMain } from "./main-agent";
import { resetCooldowns } from "./model";
import { parseHelper, SHINIGAMI_INFO } from "./shinigami";

describe("the two-box message", () => {
  it("names both apps, their screenshots and links, and asks for a hybrid", () => {
    const m = hybridMessage({ text: "SpookBnB https://spookbnb.example a haunted rental site", shots: 2 }, { text: "", shots: 1 });
    expect(m).toContain("HYBRID");
    expect(m).toContain("APP A: SpookBnB");
    expect(m).toContain("Screenshots: App A 1.png, App A 2.png.");
    expect(m).toContain("Open https://spookbnb.example in the live browser");
    expect(m).toContain("APP B: (only screenshots) Screenshots: App B 1.png.");
  });
  it("always fits a message, however long the sides are", () => {
    expect(hybridMessage({ text: "x".repeat(5000), shots: 2 }, { text: "y".repeat(5000), shots: 2 }).length).toBeLessThanOrEqual(2000);
  });
  it("joins up to six apps, A to F, each with its share of the message and its own screenshot names, and keeps the ending", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ text: `@${["spookbnb", "faxi", "seance", "eliza", "necroos", "symphony"][i]} ${"z".repeat(900)}`, shots: i % 2 }));
    const m = hybridMessage(...six);
    expect(m.length).toBeLessThanOrEqual(2000);
    expect(m).toContain("these six apps");
    for (const id of ["A", "B", "C", "D", "E", "F"]) expect(m).toContain(`APP ${id}: @`);
    expect(m).toContain("Screenshots: App F 1.png.");
    expect(m).toMatch(/give me the preview link\. Where a part needs a paid key or hardware, create a specialist agent for it\.$/);
    expect(hybridMessage(...six, { text: "a seventh", shots: 0 })).not.toContain("a seventh");
    expect(shotName("E", 1)).toBe("App E 2.png");
  });
  it("a side is ready with two characters or one screenshot", () => {
    expect(sideReady({ text: " a ", shots: 0 })).toBe(false);
    expect(sideReady({ text: "", shots: 1 })).toBe(true);
    expect(sideReady({ text: "ok", shots: 0 })).toBe(true);
    expect(shotName("B", 0)).toBe("App B 1.png");
  });
});

describe("the shinigami bar", () => {
  it("names each level after a shinigami and reads only real levels", () => {
    expect(Object.values(SHINIGAMI_INFO).map((s) => s.label)).toEqual(["Rem", "Ryuk", "Armonia", "Shinigami King"]);
    expect(parseHelper("high")).toBe("high");
    expect(parseHelper("god")).toBeNull();
    expect(parseHelper(undefined)).toBeNull();
  });

  it("the planner stays on its own models and the shinigami run on the shinigami's", async () => {
    resetCooldowns();
    const seen: string[] = [];
    const reply = (texts: string[]) => {
      const s = scripted(texts);
      return (async (provider: never, model: string, messages: never) => { seen.push(model); return s.open(provider, model, messages); }) as unknown as typeof s.open;
    };
    const planner = reply(['{"action":"delegate","agent":"terminal","task":"echo hi"}', '{"action":"answer","text":"done"}']);
    const pal = reply(['{"action":"finish","summary":"echoed"}']);
    const deps = mkDeps(planner, { term: { exec: async () => ({ ok: true as const, data: { out: "hi", exit: 0, ms: 1 } }) } });
    deps.model = { ...deps.model, models: [{ provider: "groq", model: "planner-model" }] };
    deps.helperModel = { ...deps.model, open: pal, models: [{ provider: "groq", model: "pal-model" }] };
    await collect(runMain(mkSession(), { prompt: "say hi in the terminal", attachments: [], path: "/", pageContext: null }, deps));
    expect(seen).toEqual(["planner-model", "pal-model", "planner-model"]);
  });
});
