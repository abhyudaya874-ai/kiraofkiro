import { MAX_SLOTS, MIN_SLOTS, PLAN_MODES, type PlanMode } from "./plan";
import { DEFAULT_VARIANT, parseVariant, variantInfo, type Variant } from "./variants";
/** What the input box is set to: a normal chat, an Kira of Kiro Battle, or an Kira of Kiro Loop. */
export const MODE_KINDS = ["chat", "battle", "loop"] as const;
export type ModeKind = (typeof MODE_KINDS)[number];
export interface ArenaMode {
  kind: ModeKind;
  /** Battle: how many teams. Loop: the most rounds it may run. */
  n: number;
  plan: PlanMode;
  /** Which kind of Battle or Loop (lib/arena/variants.ts). Absent means "research", the original; chat ignores it. */
  variant?: Variant;
}
export const DEFAULT_MODE: ArenaMode = { kind: "chat", n: 4, plan: "auto" };
/** Pure. The kind a mode runs, with the original as the default. */
export const variantOf = (m: Pick<ArenaMode, "kind" | "variant">): Variant => parseVariant(m.kind, m.variant ?? DEFAULT_VARIANT);
export const COUNTS = Array.from({ length: MAX_SLOTS - MIN_SLOTS + 1 }, (_, i) => MIN_SLOTS + i);
export const MODE_INFO: Record<ModeKind, { title: string; blurb: string; unit: string }> = {
  chat: { title: "Chat", blurb: "One Kira answers", unit: "" },
  battle: { title: "Battle", blurb: "Teams compete; pick the kind of battle next to it", unit: "teams" },
  loop: { title: "Loop", blurb: "Round after round, until it stops improving; pick the kind of loop next to it", unit: "rounds" },
};
/** Pure. How many a new Battle or Loop starts with. */
export const defaultCount = (kind: ModeKind): number => (kind === "loop" ? 5 : 4);
/** Pure. Reads a saved or posted mode without trusting it: anything wrong falls back to the default for that field. A count is capped by its kind. */
export function parseMode(raw: unknown): ArenaMode {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kind = (MODE_KINDS as readonly unknown[]).includes(o.kind) ? (o.kind as ModeKind) : "chat";
  const variant = parseVariant(kind, o.variant);
  const cap = variantInfo(kind, variant)?.max ?? MAX_SLOTS;
  const n = typeof o.n === "number" && Number.isFinite(o.n) ? Math.min(cap, MAX_SLOTS, Math.max(MIN_SLOTS, Math.round(o.n))) : Math.min(cap, defaultCount(kind));
  const plan = (PLAN_MODES as readonly unknown[]).includes(o.plan) ? (o.plan as PlanMode) : "auto";
  return variant === DEFAULT_VARIANT ? { kind, n, plan } : { kind, n, plan, variant };
}
/** Pure. What a count means in words, for the menu: a Battle of 4 is semi-finals and a final; a Loop of 5 may stop early. */
export function countHint(kind: ModeKind, n: number, variant: Variant = DEFAULT_VARIANT): string {
  if (variant !== "research") return kind === "loop" ? `up to ${n} rounds` : `${n} teams`;
  if (kind === "loop") return n === 2 ? "the base case, then one test" : `up to ${n} rounds, stops early once it stops improving`;
  if (kind !== "battle") return "";
  if (n === 2) return "a head-to-head final";
  if (n === 3) return "one bye, a semi-final and a final";
  if (n === 4) return "semi-finals, a third-place match and a final";
  return `quarter-finals with ${8 - n} bye${8 - n === 1 ? "" : "s"}, then the rest of the bracket`;
}
