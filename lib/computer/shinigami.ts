import { LEVELS, type Level } from "./models";

/**
 * The second intelligence bar: the shinigami that backs the human lead. The human level (Misa, Near, L, Light) runs the planner; the shinigami
 * level runs everyone the planner hands work to (Watari, Mello, Mikami and the shinigami it creates). Same four steps as the human
 * bar (which models go first, how many race), so a fast planner can lead strong helpers, or the other way round.
 */
export const SHINIGAMI_INFO: Record<Level, { label: string; blurb: string }> = {
  light: { label: "Rem", blurb: "loyal and quick. The shinigami take the fastest models." },
  standard: { label: "Ryuk", blurb: "watches and helps when it is fun. The shinigami rotate across every free model." },
  high: { label: "Armonia", blurb: "the King's jewelled right hand. The shinigami lead with stronger models." },
  ultra: { label: "Shinigami King", blurb: "the strongest shinigami: they race three model families." },
};

/** Pure. The shinigami level a request asked for, or null when it did not ask (then the shinigami use the lead's models, as before). */
export function parseHelper(v: unknown): Level | null {
  return typeof v === "string" && (LEVELS as readonly string[]).includes(v) ? (v as Level) : null;
}
