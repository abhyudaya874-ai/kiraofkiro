import { z } from "zod";
import type { Level } from "@/lib/computer/models";
import DATA from "./characters.json";
import { hash } from "./palette";

/**
 * The Death Note cast as orbs. Each orb is a picture with a blank face plate (public/orbs/<id>.webp, made by scripts/prepare-characters.py), and
 * its eyes are drawn on top by CharacterOrb so they follow the pointer. characters.json holds, per character, where each eye sits on the
 * picture (fractions of its box), what it is made of (a capsule, a round eye with a pupil, a glowing socket, a gem, an empty stitched hole),
 * its colours and how it moves. The same file is read by the preparation script's preview, so the art and the anchors are checked together.
 */
export const EyeKind = z.enum(["capsule", "round", "socket", "gem", "hole"]);
const Hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const Frac = z.number().min(0).max(1);
export const EyeSpec = z.object({
  x: Frac, y: Frac, w: z.number().min(0.01).max(0.4), h: z.number().min(0.01).max(0.4),
  tilt: z.number().min(-30).max(30).optional(),
  kind: EyeKind,
  fill: Hex,
  ring: Hex.optional(),
  pupil: Hex.optional(),
  pupilSize: z.number().min(0.05).max(0.9).optional(),
  glint: Hex.optional(),
  glow: Hex.optional(),
  /** A lit eye (Kira, the eye deal): the bright core its fill fades from. */
  shine: Hex.optional(),
  under: Hex.optional(),
  scale: z.number().min(0.5).max(1.6).optional(),
});
export type EyeSpec = z.infer<typeof EyeSpec>;
export const Motion = z.object({
  /** How far the moving part travels, as a share of the room it has (0..1). */
  travel: z.number().min(0).max(1),
  /** How quickly it catches up with where it wants to look, per frame (0..1): Ryuk is lazy, Mikami snaps. */
  lag: z.number().min(0.01).max(1),
  blink: z.enum(["fast", "normal", "slow", "never"]),
  rest: z.object({ x: z.number(), y: z.number() }).optional(),
  squint: z.number().min(0).max(0.8).optional(),
  /** Random tremble added to the look (Sidoh is nervous). */
  jitter: z.number().min(0).max(0.5).optional(),
  /** Looks away from the pointer instead of at it. */
  shy: z.boolean().optional(),
  /** The glow breathes (the King's sockets). */
  pulse: z.boolean().optional(),
});
export type Motion = z.infer<typeof Motion>;
export const Character = z.object({
  name: z.string(),
  kind: z.enum(["human", "shinigami"]),
  accent: Hex,
  motion: Motion,
  overlay: z.enum(["glasses"]).optional(),
  eyes: z.array(EyeSpec).min(1).max(2),
});
export type Character = z.infer<typeof Character>;

export const CHARACTER_IDS = ["light", "l", "misa", "near", "mello", "watari", "matsuda", "soichiro", "mikami", "ryuk", "rem", "gelus", "sidoh", "king", "armonia", "masses"] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
export const CHARACTERS: Record<CharacterId, Character> = z.record(z.enum(CHARACTER_IDS), Character).parse(DATA) as Record<CharacterId, Character>;
export const orbSrc = (id: CharacterId): string => `/orbs/${id}.webp`;

/** The effort pill's levels, by the character each one is named after (lib/computer/models.ts LEVEL_INFO). */
export const LEVEL_CHARACTER: Record<Level, CharacterId> = { light: "misa", standard: "near", high: "l", ultra: "light" };

/**
 * Who wears which orb. The lead takes the character of the effort level, so changing the pill changes who leads. The shinigami are the humans who
 * fit their work; shinigami that stand between the team and the outside are shinigami. A shinigami the planner created and named is a nameless
 * shinigami, tinted by its own id so two of them never look alike.
 */
export const ROLE_CHARACTER: Record<string, CharacterId> = {
  research: "watari",
  browser: "mello",
  terminal: "mikami",
  promise: "soichiro",
  situation: "matsuda",
  rival: "ryuk",
  superpal: "rem",
  sandbox: "gelus",
  custom: "masses",
};

/** Battle teams and Loop rounds are led by shinigami, one per persona. Two personas share the nameless shinigami, each in its own tint. */
export const PERSONA_SHINIGAMI: Record<string, CharacterId> = {
  maximalist: "armonia",
  pragmatist: "rem",
  creative: "gelus",
  rigorist: "king",
  compliance: "sidoh",
  contrarian: "ryuk",
  skeptic: "masses",
  cost: "masses",
};
const SHINIGAMI: CharacterId[] = ["ryuk", "rem", "gelus", "sidoh", "armonia", "king", "masses"];

/** Pure. "c2-skeptic" or "r1-maximalist" -> the persona id, else null. */
export const personaOf = (id: string): string | null => /^[cr]\d+-(.+)$/.exec(id)?.[1] ?? null;

/** Pure. The character for an agent id. `level` decides the lead; a Battle or Loop contender gets its persona's shinigami. */
export function characterOf(id: string, role: string | undefined, level: Level): CharacterId {
  if (id === "main" || role === "main") return LEVEL_CHARACTER[level];
  const persona = personaOf(id);
  if (persona || role === "battle") return (persona && PERSONA_SHINIGAMI[persona]) || SHINIGAMI[hash(id) % SHINIGAMI.length];
  const r = role ?? (id.startsWith("superpal-") ? "superpal" : id.replace(/-.*$/, ""));
  return ROLE_CHARACTER[r] ?? "masses";
}

/** The shinigami bar's levels, weakest to strongest, by the shinigami each one is named after (lib/computer/shinigami.ts SHINIGAMI_INFO). */
export const HELPER_CHARACTER: Record<Level, CharacterId> = { light: "rem", standard: "ryuk", high: "armonia", ultra: "king" };

/**
 * The colour a level wears in the pill: the character's own. `fill` is the slider's fill, `text` the label and dots drawn on the dark popover,
 * `ring` an outline for a fill too dark to see on the dark popover (L's black).
 */
export interface Tone { fill: string; text: string; ring?: string }
export const CHARACTER_TONE: Partial<Record<CharacterId, Tone>> = {
  misa: { fill: "#e2c893", text: "#e2c893" },
  near: { fill: "#f4efea", text: "#f4efea" },
  l: { fill: "#2f2d2c", text: "#b9b4d6", ring: "#d9ceba" },
  light: { fill: "#a1856c", text: "#c9a586" },
  rem: { fill: "#b39ddb", text: "#c8b8e6" },
  ryuk: { fill: "#5b6491", text: "#9aa3cf" },
  armonia: { fill: "#c9a23a", text: "#e0bf5c" },
  king: { fill: "#c0302a", text: "#ef5a4c" },
};
export const toneOf = (c: CharacterId): Tone => CHARACTER_TONE[c] ?? { fill: CHARACTERS[c].accent, text: CHARACTERS[c].accent };

/** How big the shinigami perched on the lead is, as a share of the lead's size: it grows with its level (Rem, Ryuk, Armonia, the King). */
export const PERCH_SCALE: Record<Level, number> = { light: 0.3, standard: 0.36, high: 0.43, ultra: 0.52 };

/**
 * What a human's eyes are. normal: their own. kira: the moment a message is sent, they flash red, the way Light's do when he writes. deal: after
 * the shinigami arrives, the human has made the eye deal and keeps the red for the rest of the work. Both keep the character's own eye shape
 * (never a round iris with a pupil): lit from inside (a bright core over deep red), a white shine, and a red glow that lights the face around
 * them; Kira flashes, the deal glows steadily. A shinigami's own eyes never change.
 */
export type EyeMode = "normal" | "kira" | "deal";

/** The lit red eye: `shine` is the bright core, `fill` the red, `ring` the deep edge the core fades to. */
export const RED_EYE = { shine: "#ff6b78", fill: "#d1001f", ring: "#5c0010", glint: "#ffffff", glow: "#ff1f3d" } as const;

/** Pure. One eye in a mode: the same shape, place and size, lit red. */
export function eyeIn(e: EyeSpec, mode: EyeMode): EyeSpec {
  if (mode === "normal") return e;
  return { ...e, ...RED_EYE };
}

/** Pure. A character's eyes in a mode; only humans change. */
export const eyesFor = (c: Character, mode: EyeMode): EyeSpec[] => (c.kind === "human" ? c.eyes.map((e) => eyeIn(e, mode)) : c.eyes);

/**
 * The pact, in ms after a message is sent, in this order: the human with their own eyes; the shinigami arrives on their right (its slide-in
 * takes 520 ms, so it has landed by `kira`); only then do the eyes flash red; then they stay lit red (the deal); then the scene fades.
 */
export const PACT = { arrive: 700, kira: 1350, deal: 1950, fade: 3100, end: 3600 } as const;

/** Pure. What the pact scene shows `ms` after it began. The eyes never turn before the shinigami is there. */
export function pactPhase(ms: number): { eyes: EyeMode; shinigami: "hidden" | "arriving" | "here"; fading: boolean; done: boolean } {
  return {
    eyes: ms < PACT.kira ? "normal" : ms < PACT.deal ? "kira" : "deal",
    shinigami: ms < PACT.arrive ? "hidden" : ms < PACT.kira ? "arriving" : "here",
    fading: ms >= PACT.fade,
    done: ms >= PACT.end,
  };
}

/** Pure. A tint for the nameless shinigami, from the agent's id (a hue turn in degrees); the named characters keep their own colours. */
export const tintOf = (character: CharacterId, id: string): number => (character === "masses" ? (hash(id) % 12) * 30 : 0);

/* ───────────────────────── eye motion (pure) ───────────────────────── */

export interface Look { x: number; y: number }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Pure. Where the moving part of an eye sits, in the eye's own units (fractions of the orb), for a look in -1..1 (y up). */
export function eyeOffset(e: EyeSpec, m: Motion, look: Look): { dx: number; dy: number } {
  const lx = clamp(look.x, -1, 1);
  const ly = clamp(look.y, -1, 1);
  const s = e.scale ?? 1;
  const w = e.w * s;
  const h = e.h * s;
  switch (e.kind) {
    case "round": {
      // the pupil rolls inside the white, and never leaves it
      const pr = (e.pupilSize ?? 0.35) * Math.min(w, h) / 2;
      return { dx: lx * (w / 2 - pr) * 0.82 * m.travel, dy: -ly * (h / 2 - pr) * 0.82 * m.travel };
    }
    case "socket":
      return { dx: lx * w * 0.22 * m.travel, dy: -ly * h * 0.22 * m.travel };
    case "gem":
      return { dx: lx * w * 0.28 * m.travel, dy: -ly * h * 0.28 * m.travel };
    case "hole":
      return { dx: 0, dy: 0 };
    case "capsule":
      // a painted face does not turn, so a capsule eye slides a little across it
      return { dx: lx * w * 0.55 * m.travel, dy: -ly * h * 0.22 * m.travel };
  }
}

/** Pure. The look an eye aims for: at the pointer (or away from it, when shy), from rest when nothing steers it. */
export function aim(m: Motion, steer: Look | null, glance: Look, jitter: Look = { x: 0, y: 0 }): Look {
  const base = steer ? (m.shy ? { x: -steer.x * 0.9, y: -0.4 - Math.abs(steer.y) * 0.3 } : steer) : { x: glance.x + (m.rest?.x ?? 0), y: glance.y + (m.rest?.y ?? 0) };
  const j = m.jitter ?? 0;
  return { x: clamp(base.x + jitter.x * j, -1, 1), y: clamp(base.y + jitter.y * j, -1, 1) };
}

/** Pure. The gap before the next blink, in ms, from a random number in 0..1; null when the character never blinks. */
export function blinkGap(blink: Motion["blink"], r: number): number | null {
  switch (blink) {
    case "never": return null;
    case "fast": return 1300 + r * 1500;
    case "normal": return 2400 + r * 3600;
    case "slow": return 4200 + r * 5200;
  }
}
