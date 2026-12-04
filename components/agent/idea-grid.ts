import { MAX_SIDE_IMAGES, SIDE_IDS, hybridMessage, shotName, sideReady, type SideId } from "@/lib/computer/hybrid";
import { MAX_IMAGES } from "@/lib/computer/images";

/**
 * The idea grid on the home screen: the prompt box is cell (0,0); a + on its right edge or its bottom edge opens another box there, and each new
 * box offers its own + in turn, up to 2 rows by 3 columns. Every box is one app; two or more filled boxes are sent as one hybrid of them all.
 * Pure and client-safe.
 */
export const ROWS = 2;
export const COLS = 3;

export interface Cell { r: number; c: number }
export type Dir = "right" | "down";
export const keyOf = (x: Cell): string => `${x.r}:${x.c}`;
const has = (cells: readonly Cell[], x: Cell) => cells.some((y) => y.r === x.r && y.c === x.c);
const inside = (x: Cell) => x.r >= 0 && x.r < ROWS && x.c >= 0 && x.c < COLS;
export const next = (x: Cell, d: Dir): Cell => (d === "right" ? { r: x.r, c: x.c + 1 } : { r: x.r + 1, c: x.c });

/** Pure. Boxes in reading order (row by row), the order their apps get letters A, B, C... */
export const reading = (cells: readonly Cell[]): Cell[] => [...cells].sort((a, b) => a.r - b.r || a.c - b.c);

/**
 * Pure. The + buttons to show: for each box, right and then down, into a free cell inside the grid. A free cell two boxes could open (one on
 * its left, one above it) gets one button only, from the first of them in reading order, so no cell ever has two + pointing at it.
 */
export function plusSpots(cells: readonly Cell[]): { from: Cell; dir: Dir; to: Cell }[] {
  const offered = new Set<string>();
  const out: { from: Cell; dir: Dir; to: Cell }[] = [];
  for (const from of reading(cells)) {
    for (const dir of ["right", "down"] as const) {
      const to = next(from, dir);
      if (!inside(to) || has(cells, to) || offered.has(keyOf(to))) continue;
      offered.add(keyOf(to));
      out.push({ from, dir, to });
    }
  }
  return out;
}

/** Pure. Opens a box at the cell a + points at, if that cell is inside the grid and free. */
export function addCell(cells: readonly Cell[], from: Cell, dir: Dir): Cell[] {
  const to = next(from, dir);
  return inside(to) && !has(cells, to) && has(cells, from) ? [...cells, to] : [...cells];
}

/** Pure. Closes a box (never the prompt box at 0,0). The others keep their places. */
export const removeCell = (cells: readonly Cell[], x: Cell): Cell[] => (x.r === 0 && x.c === 0 ? [...cells] : cells.filter((y) => !(y.r === x.r && y.c === x.c)));

/** Pure. How many columns and rows the boxes span, so one box is full width and the grid only grows as far as boxes reach. */
export const span = (cells: readonly Cell[]): { cols: number; rows: number } => ({ cols: Math.max(1, ...cells.map((x) => x.c + 1)), rows: Math.max(1, ...cells.map((x) => x.r + 1)) });

/** What a box holds: its words, and the screenshots attached to it. */
export interface BoxContent<I> { text: string; images: I[] }

/** Pure. How many more screenshots a box may take: two per app, and the request's cap across all boxes. */
export const roomFor = (box: { images: unknown[]; busy?: number }, total: number): number => Math.max(0, Math.min(MAX_SIDE_IMAGES - box.images.length - (box.busy ?? 0), MAX_IMAGES - total));

/**
 * Pure. What the grid sends. Boxes that say nothing are skipped. One filled box is a normal message (its own words and pictures); two or more
 * are a hybrid, lettered in reading order, with each screenshot renamed after its app. Null when nothing is filled.
 */
export function compose<I extends { name: string }>(boxes: readonly { cell: Cell; content: BoxContent<I> }[]): { message: string; images: I[]; apps: number } | null {
  // letters come from each box's place, as its label shows them, so an empty box in between leaves a gap (A, C) rather than relabelling C
  const placed = reading(boxes.map((b) => b.cell)).map((cell, i) => ({ id: SIDE_IDS[i], content: boxes.find((b) => b.cell.r === cell.r && b.cell.c === cell.c)!.content }));
  const filled = placed.filter((b) => sideReady({ text: b.content.text, shots: b.content.images.length }));
  if (!filled.length) return null;
  if (filled.length === 1) {
    const only = filled[0].content;
    return { message: only.text.trim() || "Describe the attached image.", images: only.images, apps: 1 };
  }
  const message = hybridMessage(...filled.map((b) => ({ id: b.id, text: b.content.text, shots: Math.min(MAX_SIDE_IMAGES, b.content.images.length) })));
  const images = filled.flatMap((b) => b.content.images.slice(0, MAX_SIDE_IMAGES).map((im, k) => ({ ...im, name: shotName(b.id, k) }))).slice(0, MAX_IMAGES);
  return { message, images, apps: filled.length };
}

/** Pure. A box's letter on screen: its place in reading order. */
export const letterOf = (cells: readonly Cell[], x: Cell): SideId => SIDE_IDS[reading(cells).findIndex((y) => y.r === x.r && y.c === x.c)] ?? "A";
