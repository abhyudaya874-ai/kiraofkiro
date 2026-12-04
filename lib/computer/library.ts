import { rebuildPrompt } from "./acceptance";
import { hybridMessage } from "./hybrid";
import { CATEGORIES, type Category } from "./ideas";
import { MAX_SIDES } from "./hybrid";
import { WINNERS, type Winner } from "./winners";

/**
 * The Library: every 2025 Kiroween winner, ready to open, and hybrids of any 1 to 6 of them. Opening one hands the chat a build request (a
 * rebuild for one, a hybrid for two to six), which draws a blueprint first like any other build. Pure and client-safe.
 */
export const MAX_PICK = MAX_SIDES; // the idea grid's cap: up to six apps in one hybrid

/** Pure. The message that opens a pick: a rebuild for one winner, a hybrid for two to six. Empty for none or too many. */
export function libraryMessage(picked: readonly Winner[]): string {
  const list = picked.slice(0, MAX_PICK);
  if (list.length === 0) return "";
  if (list.length === 1) return rebuildPrompt(list[0]);
  return hybridMessage(...list.map((w) => ({ text: `@${w.id} ${w.mechanic}`, shots: 0 })));
}

/** Pure. A short label for a pick, for a button and the history row. */
export function pickLabel(picked: readonly Winner[]): string {
  const list = picked.slice(0, MAX_PICK);
  if (list.length === 0) return "Pick a winner";
  if (list.length === 1) return `Rebuild ${list[0].name}`;
  return `Hybrid of ${list.length}: ${list.map((w) => w.name).join(" + ")}`;
}

export interface LibraryEntry extends Winner {
  /** A short, person-facing kind drawn from its needs, for a filter chip ("camera", "3D", "audio"...). */
  tags: string[];
}

const TAG_FOR: Record<string, string> = {
  camera: "camera", "3d": "3D", audio: "sound", tts: "voice", stt: "voice", image: "images", llm: "AI", vision: "AI",
  maps: "maps", chain: "chain", runtime: "runtime", data: "data", realtime: "multiplayer", auth: "login", mail: "email", hardware: "hardware", payments: "payments", search: "search",
};

/** Pure. Every winner with its tags, in catalog order. */
export function libraryEntries(): LibraryEntry[] {
  return WINNERS.map((w) => ({ ...w, tags: [...new Set(w.needs.map((n) => TAG_FOR[n]).filter(Boolean))] }));
}

/** Pure. The tags that appear across all winners, most common first, for the filter row. */
export function allTags(entries: readonly LibraryEntry[] = libraryEntries()): string[] {
  const count = new Map<string, number>();
  for (const e of entries) for (const t of e.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

export const LIBRARY_CATEGORIES = CATEGORIES;

/** Pure. The winners that match a search and a set of chosen tags (AND across the tags; empty = all). */
export function filterLibrary(entries: readonly LibraryEntry[], query: string, tags: readonly string[], category: Category | null): LibraryEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((e) => {
    if (category && e.category !== category) return false;
    if (tags.length && !tags.every((t) => e.tags.includes(t))) return false;
    if (!q) return true;
    return e.name.toLowerCase().includes(q) || e.id.includes(q) || e.mechanic.toLowerCase().includes(q);
  });
}
