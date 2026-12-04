/**
 * The kinds of Battle and Loop. "research" is the original (teams defend opposite predictions with sources; a Loop tries scenarios); every other
 * kind builds or designs an app. Pure and client-safe: the prompt box's dropdown and the server's dispatch both read this table.
 */
export const BATTLE_VARIANTS = ["research", "sections", "blueprint", "design", "speed", "style", "stack", "break"] as const;
export const LOOP_VARIANTS = ["research", "polish", "ladder", "features", "persona", "evolution", "gauntlet"] as const;
export type BattleVariant = (typeof BATTLE_VARIANTS)[number];
export type LoopVariant = (typeof LOOP_VARIANTS)[number];
export type Variant = BattleVariant | LoopVariant;

export interface VariantInfo {
  title: string;
  blurb: string;
  /** About how long it runs, for the menu. */
  time: string;
  /** The person approves one blueprint before it starts (every team builds that one app). */
  blueprint: boolean;
  /** The most teams or rounds it takes (cloud computers are capped at 6 at once for the whole server). */
  max: number;
  /** The Hybrid Ladder reads the idea grid's boxes, so the grid stays open in this kind. */
  grid?: boolean;
}

export const BATTLE_INFO: Record<BattleVariant, VariantInfo> = {
  research: { title: "Research", blurb: "Teams defend opposite predictions with sources; a knockout picks the best-supported", time: "3 to 6 min", blueprint: false, max: 6 },
  sections: { title: "Section Duels", blurb: "Two teams duel for every section; the winners are stitched into one app", time: "5 to 15 min", blueprint: true, max: 2 },
  blueprint: { title: "Blueprint Battle", blurb: "Each team draws its own blueprint with pictures; you or the judge pick one to build", time: "1 to 2 min", blueprint: false, max: 4 },
  design: { title: "System Design", blurb: "Architectures, no code; then an attack round; scored on clarity, cost, scale and risk", time: "3 to 5 min", blueprint: false, max: 4 },
  speed: { title: "Speed Battle", blurb: "Every team builds the same blueprint; the first to pass every must-check wins", time: "10 to 25 min", blueprint: true, max: 3 },
  style: { title: "Style Battle", blurb: "Same features, a different look per team; you vote on the live previews", time: "10 to 25 min", blueprint: true, max: 4 },
  stack: { title: "Stack Battle", blurb: "Plain JS, React, canvas, three.js: judged on checks, load time and size", time: "10 to 25 min", blueprint: true, max: 4 },
  break: { title: "Build vs Break", blurb: "Half the teams build, half attack; points for bugs found and for surviving", time: "10 to 25 min", blueprint: true, max: 4 },
};

export const LOOP_INFO: Record<LoopVariant, VariantInfo> = {
  research: { title: "Research", blurb: "One team per round on a new scenario, until the answer stops improving", time: "5 to 10 min", blueprint: false, max: 6 },
  polish: { title: "Polish Loop", blurb: "Build once, then each round fixes only the weakest point, until the score stops rising", time: "15 to 40 min", blueprint: true, max: 6 },
  ladder: { title: "Hybrid Ladder", blurb: "Grows a hybrid one app at a time from the boxes: A, then A+B, then A+B+C", time: "15 to 40 min", blueprint: false, max: 6, grid: true },
  features: { title: "Feature Ladder", blurb: "The blueprint's features become versions v1, v2, v3, each checked and kept", time: "15 to 40 min", blueprint: true, max: 6 },
  persona: { title: "Persona Loop", blurb: "Each round a different person uses the app and the next round fixes what got in their way", time: "15 to 40 min", blueprint: true, max: 6 },
  evolution: { title: "Evolution Loop", blurb: "Each round tries one bold change; it stays only if the score goes up", time: "15 to 40 min", blueprint: true, max: 6 },
  gauntlet: { title: "Winner Gauntlet", blurb: "Round N rebuilds Kiroween winner N, with the scoreboard filling in live", time: "10 to 25 min a round", blueprint: false, max: 6 },
};

export const DEFAULT_VARIANT = "research" as const;

/** Pure. The kinds a mode offers, in menu order. */
export const variantsFor = (kind: "battle" | "loop"): readonly Variant[] => (kind === "battle" ? BATTLE_VARIANTS : LOOP_VARIANTS);
/** Pure. A kind's info, or null when it does not belong to this mode. */
export function variantInfo(kind: "chat" | "battle" | "loop", v: Variant): VariantInfo | null {
  if (kind === "battle") return (BATTLE_VARIANTS as readonly string[]).includes(v) ? BATTLE_INFO[v as BattleVariant] : null;
  if (kind === "loop") return (LOOP_VARIANTS as readonly string[]).includes(v) ? LOOP_INFO[v as LoopVariant] : null;
  return null;
}
/** Pure. Whether a kind builds or designs an app (anything but the research Battle and Loop). */
export const isAppVariant = (v: Variant): boolean => v !== "research";
/** Pure. A posted or saved kind, read without trusting it: one that is not this mode's falls back to research. */
export function parseVariant(kind: "chat" | "battle" | "loop", raw: unknown): Variant {
  if (kind === "chat") return DEFAULT_VARIANT;
  return (variantsFor(kind) as readonly unknown[]).includes(raw) ? (raw as Variant) : DEFAULT_VARIANT;
}
