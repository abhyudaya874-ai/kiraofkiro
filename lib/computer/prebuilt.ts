import { WINNERS } from "./winners";

/**
 * Hybrids that are already built: React apps (THE KIT's stack, React 19 with htm and an import map, no build step) in public/prebuilt/<id>/,
 * made of the Kiroween winners named here. The Library opens one with a click, in the live cloud browser or in this browser. Each app is a
 * shell of its own around the shared mechanics in public/prebuilt/_kit/parts.js (one per winner) plus the rule that joins them.
 * The pages are written from this list by scripts/prebuilt-pages.mts. Pure and client-safe.
 */
export interface Prebuilt {
  id: string;
  title: string;
  /** Winner ids (lib/computer/winners.ts), two, four or six of them. */
  winners: string[];
  /** One line: what the hybrid does with what it takes from each. */
  pitch: string;
  /** Its palette: background, accent, second accent, and the display font. */
  look: { bg: string; accent: string; accent2: string; display: string };
  /** A Windows 95 look (98.css) for the apps that are a desktop. */
  retro?: boolean;
}

export const PREBUILT: readonly Prebuilt[] = [
  { id: "nightshift-cabin", title: "Nightshift Cabin", winners: ["spookbnb", "impulsekit"], pitch: "A cabin rental whose dark mode turns it haunted: a flashlight follows the cursor and four reflex trials earn the escape-room fragments.", look: { bg: "#0c0a09", accent: "#ffb347", accent2: "#7a3cff", display: "Creepster" } },
  { id: "eliza-exe", title: "ELIZA.EXE", winners: ["eliza", "necroos"], pitch: "A Windows 95 desktop with the 1966 ELIZA on it; every message you send possesses the machine a little more.", look: { bg: "#008080", accent: "#ff3b3b", accent2: "#000080", display: "VT323" }, retro: true },
  { id: "spirit-atlas", title: "Spirit Atlas", winners: ["seance", "geospirits"], pitch: "A turning globe with a spirit pinned to each country; each opens a page-flipping book of folklore where a wrong answer flips you back.", look: { bg: "#0b0716", accent: "#ff8a3d", accent2: "#5ee6a8", display: "IM Fell English" } },
  { id: "costume-paint", title: "Costume.paint", winners: ["mspaint", "spookystylist"], pitch: "Windows 95 Paint with a stylist that reads the colours of your drawing and reveals your Halloween costume.", look: { bg: "#3a6ea5", accent: "#ff7a00", accent2: "#000080", display: "VT323" }, retro: true },
  { id: "debug-or-die", title: "Debug or Die", winners: ["typetodeath", "ghostinthecode"], pitch: "A talking ghost reads you a bug; type the fixed line before the monster reaches you, and every typo lets it closer.", look: { bg: "#070a07", accent: "#7dff6a", accent2: "#ff2244", display: "VT323" } },
  { id: "tale-tutor", title: "Tale Tutor", winners: ["frankenbook", "lowkeygenius"], pitch: "Mad-lib words become a story read aloud word by word, then turn into flashcards and a quiz about it.", look: { bg: "#120c08", accent: "#e8b04b", accent2: "#b45cff", display: "IM Fell English" } },
  { id: "knock-arcade", title: "Knock Knock Arcade", winners: ["hauntedhouse", "impulsekit", "zombieblaster", "exorcist"], pitch: "Knock three times and a door opens on a random room: a reflex trial, a zombie hunt of unused accounts, or an exorcism of your files.", look: { bg: "#0d0610", accent: "#ff4fa3", accent2: "#4fd1ff", display: "Creepster" } },
  { id: "crypt-ops", title: "Crypt Ops", winners: ["grimrepo", "specterflow", "poltergeist", "mairucli"], pitch: "A repo as a graveyard, its tasks on a haunted kanban, a poltergeist that stress-tests the page, and a shell that blocks dangerous commands.", look: { bg: "#06090d", accent: "#57f2c1", accent2: "#ff5d73", display: "Creepster" } },
  { id: "folklore-academy", title: "Folklore Academy", winners: ["seance", "geospirits", "lowkeygenius", "studybuddy"], pitch: "Travel the spirit globe, pass each country's chapter, and earn XP and badges, then revise the lore on flashcards.", look: { bg: "#0a0b18", accent: "#ffd166", accent2: "#ef476f", display: "IM Fell English" } },
  { id: "necro-os", title: "NecroOS 6", winners: ["necroos", "eliza", "mspaint", "mairucli", "exorcist", "spookystylist"], pitch: "A possessed Windows 95: ELIZA, Paint with a costume stylist, a shell that blocks dangerous commands and an exorcist for your files, all in draggable windows.", look: { bg: "#008080", accent: "#ff3b3b", accent2: "#000080", display: "VT323" }, retro: true },
  { id: "carnival-of-souls", title: "Carnival of Souls", winners: ["hauntedhouse", "impulsekit", "zombieblaster", "typetodeath", "seance", "exorcist"], pitch: "A haunted carnival of five booths behind knocking doors; win a ticket at each booth to free your soul.", look: { bg: "#0f0508", accent: "#ff6b35", accent2: "#f7c548", display: "Creepster" } },
];

const byId = new Map(WINNERS.map((w) => [w.id, w]));
/** Pure. The winners of a prebuilt hybrid, in its order. */
export const prebuiltWinners = (p: Prebuilt) => p.winners.map((id) => byId.get(id)).filter((w) => w !== undefined);
/** Pure. Its page, relative to the site (and to /workspace in the cloud computer). */
export const prebuiltPage = (id: string): string => `prebuilt/${id}/index.html`;
/** Pure. The files a hybrid needs, relative to public/: its own page and app, and the shared kit. */
export const prebuiltFiles = (id: string): string[] => [`prebuilt/${id}/index.html`, `prebuilt/${id}/app.js`];
export const PREBUILT_KIT = ["prebuilt/_kit/kit.js", "prebuilt/_kit/parts.js", "prebuilt/_kit/kit.css"] as const;
export const findPrebuilt = (id: string): Prebuilt | undefined => PREBUILT.find((p) => p.id === id);
