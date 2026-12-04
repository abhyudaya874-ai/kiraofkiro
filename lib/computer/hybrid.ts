/**
 * The idea grid: the home prompt box and up to five more beside and below it (2 rows by 3 columns), each one app in words, a link,
 * screenshots, or all three. Two or more filled boxes become ONE message asking for a hybrid of them all, in the 2000 characters a message
 * may have. The screenshots travel with it, named "App A 1.png", "App C 2.png"..., so the vision step says which app each one shows.
 */
export const MAX_SIDE_IMAGES = 2;
/** The most apps one hybrid joins: the grid's 2 rows by 3 columns. */
export const MAX_SIDES = 6;
export const SIDE_IDS = ["A", "B", "C", "D", "E", "F"] as const;
export type SideId = (typeof SIDE_IDS)[number];
const SIDE_CHARS = 760;

export interface HybridSide {
  text: string;
  /** How many screenshots this side has (they are sent with the message). */
  shots: number;
  /** Its letter as the person sees it on its box. Default: its place in the list (A, B, C...). */
  id?: SideId;
}

/** Pure. The picture name for screenshot `i` (0-based) of side "A" to "F". */
export const shotName = (side: SideId, i: number): string => `App ${side} ${i + 1}.png`;

/** Pure. Whether a side says anything: some words or a link, or a screenshot. */
export const sideReady = (s: HybridSide): boolean => s.text.trim().length >= 2 || s.shots > 0;

const URL_RE = /https?:\/\/[^\s)]+/gi;
const COUNT = ["", "one", "two", "three", "four", "five", "six"];

function side(name: SideId, s: HybridSide, chars: number): string {
  const text = s.text.trim().replace(/\s+/g, " ").slice(0, chars);
  const links = [...new Set(text.match(URL_RE) ?? [])];
  const shots = s.shots ? ` Screenshots: ${Array.from({ length: s.shots }, (_, i) => shotName(name, i)).join(", ")}.` : "";
  const open = links.length ? ` Open ${links.join(" and ")} in the live browser and look at it before planning.` : "";
  return `APP ${name}: ${text || "(only screenshots)"}${shots}${open}`;
}

/** Pure. The message the planner gets for 2 to 6 apps, in the order given (A, B, C...). Always under 2000 characters. */
export function hybridMessage(...sides: HybridSide[]): string {
  const list = sides.slice(0, MAX_SIDES);
  const n = list.length;
  const head = `Build a HAUNTED HYBRID of these ${COUNT[n] ?? n} apps for Kiroween: one new web app that keeps the best idea of each, joins them into something none of them is alone, and gives it a spooky soul of your own choosing (its own name, look and twist).`;
  const tail = `Draw up its blueprint first (what each app is for, what the hybrid takes from each, its screens) for me to approve. Then build it, serve it, look at it, and give me the preview link. Where a part needs a paid key or hardware, create a specialist agent for it.`;
  // each app gets an equal share of what is left, so six apps still fit one message
  const chars = Math.max(80, Math.min(SIDE_CHARS, Math.floor((2000 - head.length - tail.length - n * 150) / Math.max(1, n))));
  return [head, ...list.map((s, i) => side(s.id ?? SIDE_IDS[i], s, chars)), tail].join("\n").slice(0, 2000);
}
