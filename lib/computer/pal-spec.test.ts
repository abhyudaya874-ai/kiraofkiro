import { describe, expect, it } from "vitest";
import { MainAction, parseMainAction } from "./main-actions";
import { PalName, buildPalMessages, nameInPalId, palIdFor, parsePalAction, type PalSpec } from "./pal-spec";
import { palName } from "./pals";
import { lookFor, tierOf } from "@/components/orbs/palette";

const spec: PalSpec = { name: "GLBShinigami", focus: "loading and checking .glb 3D models", blocker: "the scene needs a model file", task: "Load a GLB into a three.js scene and prove it renders.", tools: ["terminal", "look"] };

describe("names the planner gives", () => {
  it.each(["GLBShinigami", "3DShinigami", "HandTrackShinigami", "FaxEmulatorShinigami", "KaiOSShinigami"])("accepts %s", (n) => expect(PalName.safeParse(n).success).toBe(true));
  it.each([
    ["no Shinigami suffix", "GLBHelper"],
    ["the old Pal suffix", "GLBPal"],
    ["lower-case suffix", "Glbshinigami"],
    ["two words", "Hand Track Shinigami"],
    ["only the suffix", "Shinigami"],
    ["too long", "AVeryLongNameThatKeepsGoingShinigami"],
    ["a built-in name", "Mello"],
    ["the lead's name", "kira"],
  ])("refuses %s", (_why, n) => expect(PalName.safeParse(n).success).toBe(false));
  it("is 10 to 23 characters, so a row's title always fits", () => {
    expect(PalName.safeParse("XShinigami").success).toBe(true);
    expect(PalName.safeParse("FaxEmulatorShinigami").success).toBe(true);
    expect(PalName.safeParse("ABCDEFGHIJKLMNShinigami").success).toBe(true);
    expect(PalName.safeParse("ABCDEFGHIJKLMNOShinigami").success).toBe(false);
  });
  it("is the planner's spawn action, with tools deduplicated", () => {
    const p = parseMainAction(JSON.stringify({ action: "spawn", name: "GestureCamShinigami", focus: "camera gestures", blocker: "no webcam", task: "Build a pinch detector.", tools: ["camera", "terminal", "camera"] }));
    expect(p.ok && p.action).toMatchObject({ action: "spawn", name: "GestureCamShinigami", tools: ["camera", "terminal"] });
    expect(MainAction.safeParse({ action: "spawn", name: "Watari", focus: "x x", blocker: "x x x", task: "x x x", tools: ["search"] }).success).toBe(false);
  });
});

describe("a created shinigami's actions", () => {
  it("refuses a tool it was not given, and says which it has", () => {
    const p = parsePalAction('{"action":"camera","url":"http://localhost:5173","question":"is the hand drawn?"}', spec.tools);
    expect(p).toMatchObject({ ok: false });
    expect(!p.ok && p.error).toContain("terminal, look");
  });
  it("always allows post, propose, need_key and finish", () => {
    for (const a of [
      { action: "post", to: "main", text: "the model loads" },
      { action: "propose", question: "Which stand-in?", options: [{ title: "Sample", how: "use a Khronos sample" }, { title: "Built", how: "build one with GLTFExporter" }], recommend: 1 },
      { action: "need_key", service: "ElevenLabs", env: "ELEVENLABS_API_KEY", why: "the narrator voice" },
      { action: "finish", summary: "done" },
    ]) expect(parsePalAction(JSON.stringify(a), ["search"]).ok, a.action).toBe(true);
  });
  it("refuses a recommendation that is not one of the options", () => {
    const p = parsePalAction(JSON.stringify({ action: "propose", question: "Which one?", options: [{ title: "A one", how: "aaa" }, { title: "B one", how: "bbb" }], recommend: 3 }), ["search"]);
    expect(p).toMatchObject({ ok: false });
  });
  it("refuses an env name that is not env-shaped", () => {
    expect(parsePalAction(JSON.stringify({ action: "need_key", service: "X", env: "my key", why: "because" }), ["search"]).ok).toBe(false);
  });
});

describe("its prompt", () => {
  const msgs = buildPalMessages({ spec, parent: "Kira", canConsult: false, previewBase: "https://app.test/preview/s1", kit: "CAPABILITIES: ...", team: "- AudioShinigami: sound", board: "- AudioShinigami -> GLBShinigami: use Web Audio", notes: [] });
  it("is written as the shinigami, by its own name and focus", () => {
    expect(msgs[0].content).toContain("You are GLBShinigami");
    expect(msgs[0].content).toContain("loading and checking .glb 3D models");
  });
  it("lists only the tools it has", () => {
    expect(msgs[0].content).toContain("look {");
    expect(msgs[0].content).not.toContain("camera {");
    expect(msgs[0].content).not.toContain("consult {");
  });
  it("tells it to find software stand-ins for hardware, and where the person can open what it builds", () => {
    expect(msgs[0].content).toMatch(/hardware[\s\S]*software stand-ins/);
    expect(msgs[0].content).toContain("https://app.test/preview/s1");
  });
  it("carries the team, the board and the kit as data", () => {
    expect(msgs[1].content).toContain("AudioShinigami -> GLBShinigami");
    expect(msgs[1].content).toContain("CAPABILITIES");
  });
});

describe("its id and look", () => {
  it("carries the name, so a row shows it without the session", () => {
    expect(palIdFor("GLBShinigami", 4)).toBe("custom-GLBShinigami-4");
    expect(nameInPalId("custom-GLBShinigami-4")).toBe("GLBShinigami");
    expect(palName("custom-3DShinigami-9")).toBe("3DShinigami");
    expect(palName("research-3")).toBe("Watari");
  });
  it("is a shinigami-tier orb with its own colours", () => {
    expect(tierOf("custom")).toBe("pal");
    expect(lookFor("custom-GLBShinigami-4", "custom")).not.toEqual(lookFor("custom-AudioShinigami-5", "custom"));
  });
});
