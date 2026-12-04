import type { Blueprint } from "./blueprint";
import { CRAFT, IN_PROJECT, partLine, recipeCode, recipeLibs, type RecipeId } from "./craft";
import { LIBS, LIB_IDS, displayFont, luminance, pageHtml, paletteOf, withCore, type LibId, type Palette } from "./kit";

/**
 * The project an approved blueprint is built in, written by code before any model writes a line: index.html with THE KIT (the import map,
 * Tailwind, the fonts and the palette read from the pictures), app.js that opens screen N at index.html#sN, ui.js and store.js, and one
 * file per screen with its picture's design spec as a comment. The builders then write each screen whole, one short file at a time, on a
 * page that already looks like the app (and that the person sees in the live browser at once). Pure: no clock, no network.
 */
export interface Project {
  /** The folder under /workspace. */
  dir: string;
  /** path under /workspace -> content */
  files: Record<string, string>;
  libs: LibId[];
  /** The recipes (lib/computer/craft.ts) written into parts/, each run in a real browser by scripts/kit.live.ts. */
  parts: RecipeId[];
  palette: Palette;
  font: string;
  /** The screens have pictures to match (an approved blueprint); false for a build nobody approved a blueprint for. */
  pictured: boolean;
  ai?: { appUrl: string; sessionId: string; token: string };
}

/** Parts per project: the winners' own recipes come first, so a cap cuts only the ones the plan's words merely brushed against. */
export const MAX_PARTS = 8;

/** Pure. A folder name: lower case with dashes ("Haunt & Gesture Hub" -> "haunt-and-gesture-hub"), or null when too little is left. */
const slug = (s: string): string | null => {
  const out = s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return out.length >= 2 ? out : null;
};

/** Pure. The project folder for a blueprint: its title in lower case with dashes ("Haunt & Gesture Hub" -> "haunt-and-gesture-hub"). */
export function projectDir(b: Pick<Blueprint, "title" | "id">): string {
  return slug(b.title) ?? `app-${b.id.slice(0, 6)}`;
}

/** Pure. The project folder a task names ("in /workspace/haunted-stay", "/workspace/spookbnb/index.html"), or null. A file at the top (/workspace/index.html) is not one. */
export function folderIn(task: string): string | null {
  // a full stop may end the sentence ("in /workspace/spookbnb."), but a dot inside a name is a file ("/workspace/index.html")
  const m = /\/workspace\/([a-z0-9][a-z0-9_-]{1,40})(?=\/|\s|[,;:)'"`]|\.(?:\s|$)|$)/i.exec(task);
  return m && !/^(?:tmp|node_modules|artifacts)$/i.test(m[1]) ? m[1].toLowerCase() : null;
}

/** Pure. Whether a task changes the conversation's app: it names the project's folder, or asks for a change (add, fix, restyle...). */
export const changesApp = (task: string, dir: string): boolean =>
  task.includes(`/${dir}`) || task.includes(`${dir}/`) || /\b(?:add|change|fix|update|improve|polish|restyle|redesign|rework|move|remove|replace|tweak|rename)\b/i.test(task);

/**
 * Pure. A blueprint for a build nobody approved one for (a Battle with no blueprint, an automation, the acceptance check): one screen with
 * the request as its words and no picture, so the project still starts in THE KIT. The builders add screens as the task needs.
 */
export function starterBlueprint(o: { id: string; title: string; request: string; at: number }): Blueprint {
  const shows = o.request.replace(/\s+/g, " ").trim().slice(0, 300) || "The app";
  const title = o.title.replace(/\s+/g, " ").trim().slice(0, 60) || "App";
  return {
    id: o.id, kind: "chat", request: o.request.slice(0, 2000), imageNotes: [], at: o.at,
    title, pitch: shows, twist: "", intro: "", takes: [], features: [], tasks: [], style: "",
    screens: [{ n: 1, key: "s1", title, shows, picture: "", version: 1, drawn: "pending", stale: false }],
    redraws: 0, planEdits: 0, changes: [],
  };
}

/**
 * A JS string literal for untrusted text (a title the model wrote): JSON is a valid JS string, so nothing in it can end the string. JSON
 * leaves U+2028 and U+2029 as they are; they are escaped too, so no tool that reads them as line ends can misread the file.
 */
const str = (s: string) => JSON.stringify(s).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
/**
 * Pure. Untrusted text (what a model wrote about a screen) as // comment lines. JavaScript ends a line comment at any line terminator, so
 * the text is split on all four (\n, \r, U+2028, U+2029) and none is left inside a comment: nothing in it can become code.
 */
export const comment = (s: string, width = 150): string =>
  s.split(/[\n\r\u2028\u2029]+/).flatMap((line) => line.match(new RegExp(`.{1,${width}}(\\s|$)`, "g")) ?? [line]).map((l) => `// ${l.trim()}`).join("\n");
/** Pure. A component name for a screen title ("Cabin Escape" -> CabinEscape), or ScreenN when the title has no letters to use. */
export function componentName(title: string, n: number): string {
  const name = title.normalize("NFKD").replace(/[^A-Za-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("").replace(/^[0-9]+/, "").slice(0, 32);
  return /^[A-Z][A-Za-z0-9]*$/.test(name) && name !== "App" ? name : `Screen${n}`;
}

/** Pure. The project's style.css: the palette as CSS variables, a background with depth, focus rings, and the ambient animations. */
export function styleCss(p: Palette): string {
  const light = luminance(p.bg) > 0.45;
  return `/* The look, shared by every screen. The palette is also Tailwind's: bg-bg bg-surface text-text text-accent text-muted bg-accent-2 */
:root {
  --bg: ${p.bg};
  --surface: ${p.surface};
  --accent: ${p.accent};
  --accent-2: ${p.accent2};
  --text: ${p.text};
  --muted: ${p.muted};
  --radius: 18px;
  --glow: 0 0 28px color-mix(in srgb, var(--accent) 45%, transparent);
  color-scheme: ${light ? "light" : "dark"};
}
body {
  background:
    radial-gradient(1100px 650px at 12% -12%, color-mix(in srgb, var(--accent-2) ${light ? 14 : 24}%, transparent), transparent 62%),
    radial-gradient(900px 600px at 108% 108%, color-mix(in srgb, var(--accent) ${light ? 10 : 16}%, transparent), transparent 60%),
    var(--bg);
  background-attachment: fixed;
}
::selection { background: var(--accent); color: var(--bg); }
button, [role="button"] { cursor: pointer; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.glow { box-shadow: var(--glow); }
.vignette { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 55%, rgba(0, 0, 0, ${light ? 0.12 : 0.55})); }
@keyframes flicker { 0%, 100% { opacity: 1 } 46% { opacity: .9 } 50% { opacity: .45 } 54% { opacity: .95 } }
@keyframes float { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-12px) } }
@keyframes drift { from { transform: translateX(-6%) } to { transform: translateX(6%) } }
.flicker { animation: flicker 4.5s infinite; }
.float { animation: float 6s ease-in-out infinite; }
.drift { animation: drift 18s ease-in-out infinite alternate; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
}
`;
}

/** The project's ui.js (the recipes import html from it; scripts/kit.live.ts runs them with this very file). */
export const SCAFFOLD_UI = `import React from "react";
import htm from "htm";

/** htm bound to React: html\`<div className="p-4">\${x}</div>\`, a component is html\`<\${Card} title=\${t} />\`. No JSX here: it needs a compiler. */
export const html = htm.bind(React.createElement);
export const cx = (...c) => c.filter(Boolean).join(" ");
/** A colour of the palette, for code that needs the value (a canvas, a chart): token("accent"). */
export const token = (name, fallback = "#ff7a00") => getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim() || fallback;

export function Panel({ className = "", children }) {
  return html\`<div className=\${cx("rounded-[var(--radius)] border border-white/10 bg-surface/80 p-6 shadow-2xl backdrop-blur", className)}>\${children}</div>\`;
}
export function Button({ className = "", kind = "primary", children, ...rest }) {
  const look = kind === "primary" ? "bg-accent text-bg hover:brightness-110 glow" : "border border-white/15 bg-white/5 text-text hover:bg-white/10";
  return html\`<button type="button" className=\${cx("rounded-xl px-5 py-2.5 font-semibold transition active:scale-95", look, className)} ...\${rest}>\${children}</button>\`;
}
`;

const store = (dir: string) => `import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * What the app keeps between visits (localStorage ${str(dir)}). Any screen can share a value through vals:
 * read: useApp((s) => s.vals.slices ?? 0); change: useApp.getState().bump("slices"), useApp.getState().setVal("mode", "dark").
 */
export const useApp = create(persist((set) => ({
  score: 0,
  vals: {},
  add: (n = 1) => set((s) => ({ score: s.score + n })),
  setVal: (k, v) => set((s) => ({ vals: { ...s.vals, [k]: v } })),
  bump: (k, n = 1) => set((s) => ({ vals: { ...s.vals, [k]: (Number(s.vals[k]) || 0) + n } })),
  reset: () => set({ score: 0, vals: {} }),
}), { name: ${str(dir)} }));
`;

/**
 * The project's app.js. Each screen is its own lazily loaded module behind its own error boundary: a screen that fails to load (a syntax
 * error) or throws while it draws shows a panel saying so, and every other screen still works. Seen 2026-12-03: one broken screen file
 * stopped the whole module graph, the page was blank, and every screen scored 0 out of 10.
 */
function appJs(b: Blueprint): string {
  return `import { createRoot } from "react-dom/client";
import React, { Suspense, lazy, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { html } from "@app/ui.js";

const SCREENS = [
${b.screens.map((s) => `  { n: ${s.n}, title: ${str(s.title)}, View: lazy(() => import("@app/screens/s${s.n}.js")) },`).join("\n")}
];

/** Screen N opens at index.html#sN (the design check opens each one); go(n) moves to it. */
function useScreen() {
  const read = () => Math.min(SCREENS.length, Math.max(1, Number((/^#s(\\d+)/.exec(location.hash) || [0, "1"])[1])));
  const [n, setN] = useState(read);
  useEffect(() => { const f = () => setN(read()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return [n, (k) => { location.hash = "#s" + k; }];
}

class Guard extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error("screen " + this.props.n + " failed:", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return html\`<section className="grid min-h-screen place-items-center p-8"><div className="max-w-lg rounded-[var(--radius)] border border-white/10 bg-surface/80 p-6 text-center shadow-2xl">
      <p className="font-display text-2xl text-accent">\${this.props.title} is still being summoned</p>
      <p className="mt-2 text-sm text-muted">\${String(this.state.error?.message ?? this.state.error).slice(0, 180)}</p>
      <div className="mt-4 flex justify-center gap-2">\${SCREENS.filter((s) => s.n !== this.props.n).map((s) => html\`<button key=\${s.n} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10" onClick=\${() => this.props.go(s.n)}>\${s.title}</button>\`)}</div>
    </div></section>\`;
  }
}

function App() {
  const [n, go] = useScreen();
  const { View, title } = SCREENS[n - 1];
  return html\`<\${AnimatePresence} mode="wait">
    <\${motion.main} key=\${n} data-screen=\${n} initial=\${{ opacity: 0, y: 10 }} animate=\${{ opacity: 1, y: 0 }} exit=\${{ opacity: 0, y: -10 }} transition=\${{ duration: 0.25 }} className="min-h-screen">
      <\${Guard} key=\${n} n=\${n} title=\${title} go=\${go}>
        <\${Suspense} fallback=\${html\`<div className="grid min-h-screen place-items-center text-muted">Summoning \${title}…</div>\`}>
          <\${View} go=\${go} n=\${n} />
        </\${Suspense}>
      </\${Guard}>
    </\${motion.main}>
  </\${AnimatePresence}>\`;
}

createRoot(document.getElementById("root")).render(html\`<\${App} />\`);
`;
}

function screenJs(b: Blueprint, i: number, name: string): string {
  const s = b.screens[i];
  const next = b.screens[(i + 1) % b.screens.length];
  const spec = b.design?.screens[s.key]?.text;
  return `import { html, Panel, Button } from "@app/ui.js";
import { useApp } from "@app/store.js";

// SCREEN ${s.n} of ${b.screens.length}, at index.html#s${s.n}. A placeholder: write this whole file${s.drawn === "ok" ? " to match the screen's picture" : " to do what the task says"}.
${comment(`WHAT IT DOES: ${s.shows}`)}
${spec ? comment(`DESIGN (read from its picture): ${spec}`) : "// DESIGN: follow the plan and the look in index.html"}
const TITLE = ${str(s.title)};
const SHOWS = ${str(s.shows)};

export default function ${name}({ go }) {
  const score = useApp((x) => x.score);
  return html\`<section className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-6 p-8">
    <p className="text-sm uppercase tracking-[0.3em] text-muted">${b.screens.length > 1 ? `${s.n} / ${b.screens.length}` : ""}</p>
    <h1 className="font-display text-5xl text-accent flicker">\${TITLE}</h1>
    <\${Panel} className="max-w-2xl"><p className="text-lg text-text/80">\${SHOWS}</p><p className="mt-3 text-sm text-muted">Score \${score}</p></\${Panel}>
    <div className="flex gap-3"><\${Button} data-demo onClick=\${() => go(${next.n})}>${next.n === s.n ? "Again" : "Next"}</\${Button}></div>
  </section>\`;
}
`;
}

/**
 * Pure. Every file of the project for an approved blueprint. `recipes` are the ones its build needs: each becomes parts/<id>.js (but the
 * router and the store, which the project has already), and their libraries' stylesheets are linked.
 */
export function scaffold(b: Blueprint, o: { recipes?: readonly RecipeId[]; ai?: Project["ai"]; dir?: string } = {}): Project {
  const dir = (o.dir && slug(o.dir)) || projectDir(b);
  const source = [b.design?.look ?? "", b.style].join("\n");
  const palette = paletteOf(b.design?.look ?? "");
  const font = displayFont(source);
  // the AI part carries this conversation's own AI PROXY, so it is written only when there is one to put in it
  const parts = [...new Set(o.recipes ?? [])].filter((id) => !IN_PROJECT.includes(id) && (id !== "ai" || !!o.ai) && recipeCode(id, o.ai)).slice(0, MAX_PARTS);
  const all = withCore(recipeLibs(parts));
  const names = b.screens.map((s, i) => componentName(s.title, s.n)).map((n, i, arr) => (arr.indexOf(n) === i ? n : `${n}${i + 1}`));
  const files: Record<string, string> = {
    [`${dir}/index.html`]: pageHtml({ title: b.title, libs: all, palette, font, pretty: true }),
    [`${dir}/style.css`]: styleCss(palette),
    [`${dir}/ui.js`]: SCAFFOLD_UI,
    [`${dir}/store.js`]: store(dir),
    [`${dir}/app.js`]: appJs(b),
    ...Object.fromEntries(b.screens.map((s, i) => [`${dir}/screens/s${s.n}.js`, screenJs(b, i, names[i])])),
    ...Object.fromEntries(parts.map((id) => [`${dir}/parts/${id}.js`, `${recipeCode(id, o.ai)}\n`])),
  };
  return { dir, files, libs: all, parts, palette, font, pictured: b.screens.some((s) => s.drawn === "ok"), ...(o.ai ? { ai: o.ai } : {}) };
}

/** Pure. The craft a builder of the project gets: the rules, and the parts it can import (their code is in the project, so not here). */
export function projectCraft(p: Project): string {
  if (!p.parts.length) return CRAFT;
  return `${CRAFT}\n\nPARTS (working code already in the project, each checked in a real browser; import what you need, for example import { ${(p.parts.map((id) => p.files[`${p.dir}/parts/${id}.js`]).join("\n").match(/^export\s+(?:async\s+)?(?:function|const)\s+(\w+)/m)?.[1]) ?? "x"} } from "@app/parts/${p.parts[0]}.js"; read a part with the file tool before you change it):\n${p.parts.map((id) => partLine(id, p.ai)).join("\n")}`;
}

/** Pure. For a change to an app built earlier in the conversation: where it is, so the change is made there and not in a new folder. */
export const projectNote = (dir: string): string =>
  `THE PROJECT of this conversation's app is /workspace/${dir} (THE KIT: React with htm and an import map, no build step; app.js routes index.html#sN to screens/sN.js). Read the files you change and make the change there; do not start a new folder.`;

/** Pure. What the builders are told about the project: where it is, what each file is for, and how it is served. */
export function projectBrief(p: Project, o: { preview: string; live: string }): string {
  const screens = Object.keys(p.files).filter((k) => k.includes("/screens/")).map((k) => k.slice(p.dir.length + 1));
  const other = p.libs.filter((l) => l !== "core" && LIBS[l].css?.length);
  const palette = `bg ${p.palette.bg}, surface ${p.palette.surface}, accent ${p.palette.accent}, accent-2 ${p.palette.accent2}, text ${p.palette.text}, muted ${p.palette.muted}`;
  return [
    `THE PROJECT is set up in /workspace/${p.dir} (code wrote it; it already opens${p.pictured ? " and looks like the app" : ""}). Build there, whatever folder the task names:`,
    `- index.html: THE KIT, an import map with ${LIB_IDS.map((l) => LIBS[l].for).join("; ")}; Tailwind; the fonts (${p.font} for titles, Inter for text); ${p.pictured ? `the palette from the pictures (${palette})` : `a spooky palette (${palette}): change the colours in index.html and style.css if the app wants another look`}${other.length ? `; the stylesheets of ${other.join(", ")}` : ""}. Keep its <head>.`,
    "- app.js opens screen N at index.html#sN and passes go(n). ui.js has html (htm for React), Panel, Button, cx and token(name). store.js is a Zustand store kept in localStorage.",
    p.pictured
      ? `- ${screens.join(", ")}: one file per screen, placeholders now, each with its picture's design as a comment. Write each one whole (one write per screen) to match its picture, importing shared parts from "@app/ui.js" and state from "@app/store.js". New files go beside them (for example "@app/parts/flashlight.js").`
      : `- ${screens.join(", ")}: a placeholder screen. Write it whole as the app's first screen, importing shared parts from "@app/ui.js" and state from "@app/store.js". New files go beside it (for example "@app/parts/flashlight.js").`,
    "- Another screen: write screens/s<N>.js (export default function <Name>({ go })) and add it to the imports and the SCREENS list in app.js.",
    `Do not serve it and do not run npm: every file under /workspace is already served at ${o.live}/<path>, so it opens at ${o.live}/${p.dir}/index.html; the person opens ${o.preview}/${p.dir}/index.html.`,
  ].join("\n");
}
