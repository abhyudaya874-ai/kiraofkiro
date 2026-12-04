import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Run } from "@/lib/computer/run";
import { PERSONAS } from "@/lib/arena/personas";
import { CHARACTERS, CHARACTER_IDS, HELPER_CHARACTER, LEVEL_CHARACTER, PACT, PERCH_SCALE, ROLE_CHARACTER, RED_EYE, toneOf, aim, blinkGap, characterOf, eyeIn, eyeOffset, eyesFor, orbSrc, pactPhase, personaOf, tintOf } from "./characters";
import { LOOP_REALMS, REALMS, realmFor } from "./realms";

describe("the cast", () => {
  it("every character has its picture and anchors inside its box", () => {
    for (const id of CHARACTER_IDS) {
      expect(existsSync(`public${orbSrc(id)}`), id).toBe(true);
      for (const e of CHARACTERS[id].eyes) {
        const s = e.scale ?? 1;
        expect(e.x - (e.w * s) / 2, id).toBeGreaterThan(0);
        expect(e.x + (e.w * s) / 2, id).toBeLessThan(1);
        expect(e.y - (e.h * s) / 2, id).toBeGreaterThan(0);
      }
    }
  });
  it("every realm plate exists", () => {
    for (const r of Object.values(REALMS)) expect(existsSync(`public${r.src}`), r.src).toBe(true);
  });
  it("the effort levels are led by the characters they are named after", () => {
    expect(LEVEL_CHARACTER).toEqual({ light: "misa", standard: "near", high: "l", ultra: "light" });
    expect(characterOf("main", "main", "ultra")).toBe("light");
    expect(characterOf("main", undefined, "light")).toBe("misa");
  });
  it("shinigami wear their character, created shinigami a tinted nameless shinigami", () => {
    expect(characterOf("research-3", "research", "standard")).toBe("watari");
    expect(characterOf("browser-2", undefined, "standard")).toBe("mello");
    expect(characterOf("superpal-stripe", undefined, "standard")).toBe("rem");
    expect(characterOf("custom-GLBShinigami-4", "custom", "standard")).toBe("masses");
    expect(tintOf("masses", "custom-GLBShinigami-4")).toBe(tintOf("masses", "custom-GLBShinigami-4"));
    expect(new Set(["custom-GLBShinigami-4", "custom-AudioShinigami-5", "custom-FaxShinigami-6", "custom-KaiOSShinigami-7"].map((id) => tintOf("masses", id))).size).toBeGreaterThan(1);
    expect(tintOf("ryuk", "x")).toBe(0);
    expect(Object.values(ROLE_CHARACTER).every((c) => c in CHARACTERS)).toBe(true);
  });
  it("every Battle persona is led by a shinigami", () => {
    expect(personaOf("c2-skeptic")).toBe("skeptic");
    expect(personaOf("r10-maximalist")).toBe("maximalist");
    for (const p of PERSONAS) expect(CHARACTERS[characterOf(`c1-${p.id}`, "battle", "standard")].kind, p.id).toBe("shinigami");
    expect(CHARACTERS[characterOf("whatever", "battle", "standard")].kind).toBe("shinigami");
  });
});

describe("eye motion", () => {
  const ryuk = CHARACTERS.ryuk;
  it("a pupil never leaves its eye", () => {
    for (const x of [-1, -0.5, 0, 0.5, 1]) for (const y of [-1, 0, 1]) {
      const e = ryuk.eyes[0];
      const o = eyeOffset(e, ryuk.motion, { x, y });
      const pr = ((e.pupilSize ?? 0.35) * e.w) / 2;
      expect(Math.hypot(o.dx / (e.w / 2 - pr), o.dy / (e.h / 2 - pr))).toBeLessThanOrEqual(1.42);
      expect(Math.abs(o.dx)).toBeLessThan(e.w / 2 - pr);
    }
  });
  it("looks right when the pointer is right, and up when it is up (y down on screen)", () => {
    const o = eyeOffset(ryuk.eyes[0], ryuk.motion, { x: 1, y: 1 });
    expect(o.dx).toBeGreaterThan(0);
    expect(o.dy).toBeLessThan(0);
  });
  it("Gelus's empty eye never moves", () => expect(eyeOffset(CHARACTERS.gelus.eyes[0], CHARACTERS.gelus.motion, { x: 1, y: 1 })).toEqual({ dx: 0, dy: 0 }));
  it("Sidoh looks away from the pointer", () => {
    expect(aim(CHARACTERS.sidoh.motion, { x: 1, y: 0 }, { x: 0, y: 0 }).x).toBeLessThan(0);
    expect(aim(CHARACTERS.ryuk.motion, { x: 1, y: 0 }, { x: 0, y: 0 }).x).toBe(1);
  });
  it("L rests looking down; a glance is clamped", () => {
    expect(aim(CHARACTERS.l.motion, null, { x: 0, y: 0 }).y).toBeLessThan(0);
    expect(aim(CHARACTERS.l.motion, null, { x: 2, y: -2 })).toEqual({ x: 1, y: -1 });
  });
  it("Mikami and the King never blink; Misa blinks fastest", () => {
    expect(blinkGap(CHARACTERS.mikami.motion.blink, 0.5)).toBeNull();
    expect(blinkGap(CHARACTERS.king.motion.blink, 0.5)).toBeNull();
    expect(blinkGap("fast", 1)!).toBeLessThan(blinkGap("slow", 0)!);
  });
});

describe("the pact", () => {
  it("the shinigami bar is led by the shinigami it is named after", () => {
    expect(HELPER_CHARACTER).toEqual({ light: "rem", standard: "ryuk", high: "armonia", ultra: "king" });
  });
  it("every level wears its character's colour, and the perched shinigami grows with its level", () => {
    expect(toneOf(LEVEL_CHARACTER.light).fill).toBe("#e2c893");
    expect(toneOf(LEVEL_CHARACTER.standard).fill).toBe("#f4efea");
    expect(toneOf("l").ring).toBeDefined();
    for (const l of ["light", "standard", "high", "ultra"] as const) expect(toneOf(HELPER_CHARACTER[l]).fill).toMatch(/^#[0-9a-f]{6}$/i);
    expect([PERCH_SCALE.light, PERCH_SCALE.standard, PERCH_SCALE.high, PERCH_SCALE.ultra]).toEqual([...[PERCH_SCALE.light, PERCH_SCALE.standard, PERCH_SCALE.high, PERCH_SCALE.ultra]].sort((a, b) => a - b));
  });
  it("plays in order: own eyes, the shinigami arrives on the right, only then the red flash, then the eyes stay lit, then it fades", () => {
    expect(pactPhase(0)).toMatchObject({ eyes: "normal", shinigami: "hidden", done: false });
    expect(pactPhase(PACT.arrive + 1)).toMatchObject({ eyes: "normal", shinigami: "arriving" });
    expect(pactPhase(PACT.kira + 1)).toMatchObject({ eyes: "kira", shinigami: "here" });
    expect(pactPhase(PACT.deal + 1)).toMatchObject({ eyes: "deal", shinigami: "here", fading: false });
    expect(pactPhase(PACT.fade + 1).fading).toBe(true);
    expect(pactPhase(PACT.end).done).toBe(true);
    // the eyes never turn while the shinigami is still hidden or sliding in (its slide takes 520 ms)
    for (let ms = 0; ms < PACT.end; ms += 25) { const p = pactPhase(ms); if (p.eyes !== "normal") expect(p.shinigami).toBe("here"); }
    expect(PACT.kira - PACT.arrive).toBeGreaterThanOrEqual(520);
  });
  it("Kira and the eye deal keep each human's own eye shape, size and place, and light it red with a shine (no round iris, no pupil)", () => {
    for (const id of ["light", "l", "misa", "near"] as const) {
      for (const mode of ["kira", "deal"] as const) {
        for (const [i, e] of CHARACTERS[id].eyes.entries()) {
          const r = eyesFor(CHARACTERS[id], mode)[i];
          expect(r).toMatchObject({ kind: e.kind, x: e.x, y: e.y, w: e.w, h: e.h, ...RED_EYE });
          expect(r.pupil).toBe(e.pupil);
        }
      }
    }
    expect(eyeIn(CHARACTERS.light.eyes[0], "normal")).toBe(CHARACTERS.light.eyes[0]);
  });
  it("a shinigami's own eyes never change", () => {
    expect(eyesFor(CHARACTERS.ryuk, "deal")).toBe(CHARACTERS.ryuk.eyes);
  });
});

describe("realms", () => {
  const arena = (mode: "battle" | "loop", states: string[], phase = "running", status = "running") => ({ status, arena: { mode, phase, contenders: states.map((state) => ({ state })) } }) as unknown as Run;
  it("chat is in the Shinigami Realm, a Battle in the King's Court", () => {
    expect(realmFor(undefined)).toBe("wasteland");
    expect(realmFor({ arena: undefined } as unknown as Run)).toBe("wasteland");
    expect(realmFor(arena("battle", ["running"]))).toBe("court");
  });
  it("a Loop moves one realm per round and ends in Mu", () => {
    expect(realmFor(arena("loop", ["running"]), "loop")).toBe(LOOP_REALMS[0]);
    expect(realmFor(arena("loop", ["ok", "ok", "running"]), "loop")).toBe(LOOP_REALMS[2]);
    expect(realmFor(arena("loop", Array(12).fill("ok")), "loop")).toBe("court");
    expect(realmFor(arena("loop", ["ok"], "done", "done"), "loop")).toBe("mu");
  });
  it("with nothing running, the picked mode decides", () => {
    expect(realmFor(undefined, "battle")).toBe("court");
    expect(realmFor(undefined, "loop")).toBe("human");
    expect(realmFor(arena("loop", ["ok"], "done", "done"), "battle")).toBe("court");
    // a contest still running keeps its realm even if the person changes the mode meanwhile
    expect(realmFor(arena("battle", ["running"]), "chat")).toBe("court");
  });
});
