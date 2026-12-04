/**
 * THE KIT: how every app here is built. A React 19 app with no build step: an import map pins each library on esm.sh (React stays one copy:
 * every library that uses it is fetched with ?external=react, so it imports the import map's React), htm writes the components (JSX needs a
 * compiler, htm is a tagged template), and Tailwind's browser build styles them. The libraries are the ones the 2025 Kiroween winners needed,
 * one line each in the import map. Every URL answered 200 on 2026-12-03, React + htm + Motion + Zustand ran in Chromium with no errors
 * (.vitest/look/kit-smoke.mjs), and scripts/kit.live.ts runs every recipe in lib/computer/craft.ts in a real browser.
 * Pure: no clock, no network.
 */
export const REACT = "19.3.1";

export type LibId = "core" | "three" | "tone" | "maplibre" | "recharts" | "dnd" | "xterm" | "confetti" | "matter" | "mediapipe" | "retro";

export interface Lib {
  /** Import map entries: a bare specifier (or a prefix ending in "/") and the URL it loads. */
  imports: Record<string, string>;
  /** Stylesheets the library needs, as <link> hrefs. */
  css?: string[];
  /** What it is for, in the words a plan uses. */
  for: string;
}

const esm = (spec: string) => `https://esm.sh/${spec}`;

export const LIBS: Readonly<Record<LibId, Lib>> = {
  core: {
    for: "React with htm, Motion for animation, Zustand for state",
    imports: {
      react: esm(`react@${REACT}`),
      "react/": esm(`react@${REACT}/`),
      "react-dom": esm(`react-dom@${REACT}?external=react`),
      // esm.sh's form for a query on a prefix: "&" after the version (its README, "Using Import Maps")
      "react-dom/": esm(`react-dom@${REACT}&external=react/`),
      htm: esm("htm@3.1.1"),
      "motion/react": esm("motion@14.14.0/react?external=react,react-dom"),
      zustand: esm("zustand@5.1.0?external=react"),
      "zustand/": esm("zustand@5.1.0&external=react/"),
    },
  },
  three: {
    for: "React Three Fiber and three.js for 3D",
    imports: {
      three: esm("three@0.187.0"),
      "three/addons/": esm("three@0.187.0/examples/jsm/"),
      "@react-three/fiber": esm("@react-three/fiber@9.8.2?external=react,react-dom,three"),
    },
  },
  tone: { for: "Tone.js for music and sound", imports: { tone: esm("tone@15.1.22") } },
  maplibre: { for: "MapLibre for maps with no key", imports: { "maplibre-gl": esm("maplibre-gl@6.20.0") }, css: ["https://unpkg.com/maplibre-gl@6.20.0/dist/maplibre-gl.css"] },
  recharts: { for: "Recharts for charts", imports: { recharts: esm("recharts@3.11.3?external=react,react-dom") } },
  dnd: {
    for: "dnd kit for drag and drop",
    imports: {
      "@dnd-kit/core": esm("@dnd-kit/core@6.3.1?external=react,react-dom"),
      "@dnd-kit/sortable": esm("@dnd-kit/sortable@10.0.0?external=react,react-dom,@dnd-kit/core"),
      "@dnd-kit/utilities": esm("@dnd-kit/utilities@3.2.2?external=react"),
    },
  },
  xterm: { for: "xterm.js for terminals", imports: { "@xterm/xterm": esm("@xterm/xterm@6.0.0") }, css: ["https://cdn.jsdelivr.net/npm/@xterm/xterm@6.0.0/css/xterm.css"] },
  confetti: { for: "canvas-confetti for wins", imports: { "canvas-confetti": esm("canvas-confetti@1.9.4") } },
  matter: { for: "Matter.js for physics", imports: { "matter-js": esm("matter-js@0.20.0") } },
  // the version and files of the camera recipe in lib/computer/capabilities.ts, checked 2026-11-24 and again 2026-12-03
  mediapipe: { for: "MediaPipe for hand and face tracking", imports: { "@mediapipe/tasks-vision": "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs" } },
  retro: { for: "98.css for a Windows 95 look", imports: {}, css: ["https://unpkg.com/98.css@0.1.21/dist/98.css"] },
};
export const LIB_IDS = Object.keys(LIBS) as LibId[];

/** Tailwind's browser build: it reads the classes on the page and writes the CSS (tailwindcss.com/docs/installation/play-cdn). */
export const TAILWIND = "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4";
export const MEDIAPIPE_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

/** Pure. The libraries with core first, each once. */
export const withCore = (ids: readonly LibId[]): LibId[] => [...new Set<LibId>(["core", ...ids])];

/**
 * Pure. The import map for these libraries (core always), and "@app/" for the project's own files: an import map's relative address
 * resolves against the page, so "@app/ui.js" is the same file from app.js and from screens/s2.js (no "../" to get wrong).
 */
export function importMap(ids: readonly LibId[]): { imports: Record<string, string> } {
  return { imports: { ...(Object.assign({}, ...withCore(ids).map((id) => LIBS[id].imports)) as Record<string, string>), "@app/": "./" } };
}

/** Pure. The stylesheets these libraries need. */
export const libCss = (ids: readonly LibId[]): string[] => [...new Set(withCore(ids).flatMap((id) => LIBS[id].css ?? []))];

/** Pure. What the kit is, in one paragraph for a plan or a prompt. */
export function kitLine(ids: readonly LibId[] = LIB_IDS): string {
  const extra = withCore(ids).filter((id) => id !== "core").map((id) => LIBS[id].for);
  return `a React 19 app in the browser with no build step: ${LIBS.core.for}, Tailwind for styling${extra.length ? `, and ${extra.join(", ")}` : ""}`;
}

/** Pure. The bare specifiers an import map answers: "react", and any "react-dom/..." under a prefix entry. */
export function resolves(map: { imports: Record<string, string> }, spec: string): boolean {
  if (spec in map.imports) return true;
  return Object.keys(map.imports).some((k) => k.endsWith("/") && spec.startsWith(k) && spec.length > k.length);
}

/* ───────────────────────── the look: palette and type ───────────────────────── */

export interface Palette { bg: string; surface: string; accent: string; accent2: string; text: string; muted: string }
export const DEFAULT_PALETTE: Palette = { bg: "#0b0710", surface: "#1a1224", accent: "#ff7a00", accent2: "#8a2be2", text: "#f4ecff", muted: "#a493b8" };

const HEX = "#(?:[0-9a-f]{6}|[0-9a-f]{3})\\b";
const pick = (text: string, label: string): string | null => new RegExp(`(?:^|[,:;(])\\s*${label}\\s*(?:colou?r)?\\s*[:=]?\\s*(${HEX})`, "im").exec(text)?.[1]?.toLowerCase() ?? null;

/** Pure. The palette a design spec gives ("palette: background #0a0a12, surface #1a1a2e, accent #3fd4c4, ..."); the kit's for anything it does not. */
export function paletteOf(text: string): Palette {
  const line = /palette\s*:([^\n]*)/i.exec(text)?.[1] ?? "";
  const from = (label: string) => (line ? pick(line, label) : null);
  return {
    bg: from("background") ?? from("bg") ?? DEFAULT_PALETTE.bg,
    surface: from("surface") ?? from("card") ?? DEFAULT_PALETTE.surface,
    accent: from("(?<!second )accent") ?? from("primary") ?? DEFAULT_PALETTE.accent,
    accent2: from("second(?:ary)? accent") ?? from("secondary") ?? DEFAULT_PALETTE.accent2,
    text: from("(?<!muted )text") ?? DEFAULT_PALETTE.text,
    muted: from("muted(?: text)?") ?? DEFAULT_PALETTE.muted,
  };
}

/** Pure. Relative luminance of a hex colour, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Google Fonts families that load (each answered 200 in one css2 URL on 2026-12-02 and 2026-12-03). */
export const DISPLAY_FONTS = ["Cinzel", "Creepster", "Nosifer", "IM Fell English", "Special Elite", "VT323", "Press Start 2P", "Pirata One", "Bebas Neue", "Nunito"] as const;
export type DisplayFont = (typeof DISPLAY_FONTS)[number];
const BY_WORD: readonly [RegExp, DisplayFont][] = [
  [/pixel|8-?bit|arcade|retro game/i, "Press Start 2P"],
  [/terminal|monospace|\bmono\b|crt|green.on.black|mainframe/i, "VT323"],
  [/typewriter|courier|typed|case file|dossier/i, "Special Elite"],
  [/drip|dripping|blood|slasher|b-movie/i, "Nosifer"],
  [/horror|hand-?lettered|scratch|creep|spooky lettering|scrawl/i, "Creepster"],
  [/pirate|ship|sea shanty/i, "Pirata One"],
  [/old book|storybook|grimoire|folklore|parchment|antique|engraved|victorian/i, "IM Fell English"],
  [/rounded|playful|friendly|kids|child|cute|soft sans/i, "Nunito"],
  [/condensed|poster|tall sans|bold sans|headline sans/i, "Bebas Neue"],
  [/serif|gothic|blackletter|medieval|occult|carved|elegant/i, "Cinzel"],
];

/** Pure. The display face for a design's words (its "type:" line first, then its whole look), Cinzel when nothing fits. */
export function displayFont(text: string): DisplayFont {
  const type = /type\s*:([^\n]*)/i.exec(text)?.[1] ?? "";
  for (const t of [type, text]) for (const [re, font] of BY_WORD) if (t && re.test(t)) return font;
  return "Cinzel";
}

/** Pure. The fonts stylesheet: the display face and Inter for text. */
export const fontsHref = (display: DisplayFont): string =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(display).replace(/%20/g, "+")}${display === "Nunito" ? ":wght@400;700;900" : ""}&family=Inter:wght@400;500;600;800&display=swap`;

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Pure. A page of THE KIT. The import map names every library of the kit (an entry loads nothing until something imports it, so a task
 * that later needs a chart still resolves "recharts"); only the stylesheets of `libs` are linked, since those load at once (98.css
 * restyles every button). `pretty` spreads the import map over lines, for a file a person reads.
 */
export function pageHtml(o: { title: string; libs: readonly LibId[]; palette: Palette; font: DisplayFont; pretty?: boolean }): string {
  const p = o.palette;
  const generic = /Cinzel|IM Fell|Pirata/.test(o.font) ? "serif" : /VT323|Special Elite|Press Start/.test(o.font) ? "monospace" : "sans-serif";
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escHtml(o.title)}</title>`,
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    `<link rel="stylesheet" href="${fontsHref(o.font)}">`,
    ...libCss(o.libs).map((h) => `<link rel="stylesheet" href="${h}">`),
    "<!-- THE KIT: React 19 with htm, no build step. Add a library as one more line here, from https://esm.sh/<package>@<version>?external=react,react-dom -->",
    '<script type="importmap">',
    o.pretty ? JSON.stringify(importMap(LIB_IDS), null, 2) : JSON.stringify(importMap(LIB_IDS)),
    "</script>",
    `<script src="${TAILWIND}"></script>`,
    '<style type="text/tailwindcss">',
    "@theme {",
    `  --color-bg: ${p.bg};`,
    `  --color-surface: ${p.surface};`,
    `  --color-accent: ${p.accent};`,
    `  --color-accent-2: ${p.accent2};`,
    `  --color-text: ${p.text};`,
    `  --color-muted: ${p.muted};`,
    `  --font-display: "${o.font}", ${generic};`,
    '  --font-body: "Inter", system-ui, sans-serif;',
    "}",
    "</style>",
    '<link rel="stylesheet" href="style.css">',
    "</head>",
    '<body class="min-h-screen bg-bg font-body text-text antialiased">',
    '<div id="root"></div>',
    '<script type="module" src="app.js"></script>',
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
