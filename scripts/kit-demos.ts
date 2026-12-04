import type { RecipeId } from "@/lib/computer/craft";

/**
 * For every recipe in lib/computer/craft.ts: a page that uses it the way a builder would (main.js imports the recipe as "@app/recipe.js"),
 * what a person does on it, and what must be true afterwards. scripts/kit.live.ts runs each in Chromium with WebGL and a fake webcam.
 * `act` and `check` are browser expressions; `check` must come out true. `skip` says why a recipe cannot run outside a conversation.
 */
export interface Demo {
  main?: string;
  act?: string;
  check?: string;
  /** How long `check` may take to come true (a model download, a map's tiles). */
  waitMs?: number;
  skip?: string;
}

const mount = (body: string, render: string) => `import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import { html } from "@app/ui.js";
${body}
createRoot(document.getElementById("root")).render(html\`${render}\`);
`;

export const DEMOS: Readonly<Record<RecipeId, Demo>> = {
  screens: {
    main: mount(`import { useScreen } from "@app/recipe.js";
function App() { const [n, go] = useScreen(); return html\`<div><p id="n">\${n}</p><button id="go" onClick=\${() => go(3)}>go</button></div>\`; }`, "<${App} />"),
    act: `document.querySelector("#go").click()`,
    check: `document.querySelector("#n")?.textContent === "3" && location.hash === "#s3"`,
  },
  flashlight: {
    main: mount(`import { Flashlight } from "@app/recipe.js";`, `<div><p id="under">hidden fragment</p><\${Flashlight} radius=\${100} /></div>`),
    act: `dispatchEvent(new PointerEvent("pointermove", { clientX: 200, clientY: 150 }))`,
    check: `(() => { const d = document.querySelector('[aria-hidden="true"]'); return !!d && /radial-gradient/.test(getComputedStyle(d).maskImage || getComputedStyle(d).webkitMaskImage) && d.style.getPropertyValue("--x") === "200px"; })()`,
  },
  audio: {
    main: mount(`import { chord, hit } from "@app/recipe.js";
import * as Tone from "tone";
window.__tone = Tone;`, `<button id="play" onClick=\${() => chord().then(() => hit())}>play</button>`),
    act: `document.querySelector("#play").click()`,
    check: `window.__tone?.getContext().state === "running"`,
    waitMs: 8000,
  },
  speech: {
    main: mount(`import { useSpeech, Spoken } from "@app/recipe.js";
function App() { const s = useSpeech(); return html\`<div><button id="say" onClick=\${() => s.speak("The ghost speaks softly")}>say</button><\${Spoken} text="The ghost speaks softly" at=\${4} /></div>\`; }`, "<${App} />"),
    act: `document.querySelector("#say").click()`,
    check: `[...document.querySelectorAll("span")].filter((s) => s.className.includes("bg-accent")).map((s) => s.textContent).join() === "ghost"`,
  },
  listen: {
    main: mount(`import { useListen } from "@app/recipe.js";
function App() { const l = useListen(() => {}); return html\`<p id="ok">\${String(l.supported)}</p>\`; }`, "<${App} />"),
    check: `["true", "false"].includes(document.querySelector("#ok")?.textContent)`,
  },
  camera: {
    main: mount(`import { useHands, drawHands } from "@app/recipe.js";
function App() { const c = useRef(null); const { video, status } = useHands((all) => { window.__frames = (window.__frames || 0) + 1; drawHands(c.current, all); }); return html\`<div className="relative"><video ref=\${video} playsInline muted className="w-full -scale-x-100" /><canvas ref=\${c} width="640" height="480" className="absolute inset-0" /><p id="status">\${status}</p></div>\`; }`, "<${App} />"),
    check: `document.querySelector("#status")?.textContent === "Show your hand" && (window.__frames || 0) > 3`,
    waitMs: 60000,
  },
  three: {
    main: mount(`import { Scene } from "@app/recipe.js";`, "<${Scene} />"),
    check: `(() => { const c = document.querySelector("canvas"); return !!c && c.width > 0 && !!(c.getContext("webgl2") || c.getContext("webgl")); })()`,
    waitMs: 20000,
  },
  map: {
    main: mount(`import { WorldMap } from "@app/recipe.js";`, `<\${WorldMap} pins=\${[{ name: "Romania", at: [24.97, 45.94] }]} />`),
    check: `!!document.querySelector(".maplibregl-canvas") && !!document.querySelector(".maplibregl-marker")`,
    waitMs: 20000,
  },
  weather: {
    main: mount(`import { weather } from "@app/recipe.js";
weather(52.52, 13.41).then((w) => { window.__w = w; });`, "<p>weather</p>"),
    check: `typeof window.__w?.temp === "number" && ["storm", "snow", "rain", "fog", "cloud", "clear"].includes(window.__w.sky)`,
    waitMs: 15000,
  },
  game: {
    main: mount(`import { GameCanvas } from "@app/recipe.js";
const s = { x: 10 };`, `<div style=\${{ width: 400, height: 300 }}><\${GameCanvas} update=\${(dt) => { s.x += dt * 100; window.__x = s.x; }} draw=\${(g) => { g.fillStyle = "#ff7a00"; g.fillRect(s.x % 300, 100, 40, 40); }} /></div>`),
    check: `(window.__x || 0) > 20 && (() => { const c = document.querySelector("canvas"); const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; })()`,
    waitMs: 5000,
  },
  physics: {
    main: mount(`import { Physics } from "@app/recipe.js";`, `<\${Physics} onReady=\${({ Bodies, Composite, engine, w }) => { const b = Bodies.circle(w / 2, 20, 24); Composite.add(engine.world, b); window.__ball = b; }} />`),
    check: `!!document.querySelector("canvas") && (window.__ball?.position.y || 0) > 60`,
    waitMs: 5000,
  },
  device: {
    main: mount(`import { Phone } from "@app/recipe.js";`, `<\${Phone} items=\${[{ label: "Home" }, { label: "Feed" }, { label: "Mail" }]} />`),
    act: `dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }))`,
    check: `[...document.querySelectorAll("div")].find((d) => d.className.includes("bg-sky-600"))?.textContent === "Feed"`,
  },
  retro: {
    main: mount(`import { Win } from "@app/recipe.js";`, `<\${Win} title="Notepad"><p>possessed</p></\${Win}>`),
    check: `(() => { const t = document.querySelector(".window .title-bar"); return !!t && getComputedStyle(t).backgroundImage.includes("gradient"); })()`,
  },
  terminal: {
    main: mount(`import { Term } from "@app/recipe.js";`, `<\${Term} run=\${(l) => "you typed " + l} />`),
    check: `!!document.querySelector(".xterm") && (document.querySelector(".xterm-rows")?.textContent || "").includes("$")`,
    waitMs: 5000,
  },
  book: {
    main: mount(`import { Book } from "@app/recipe.js";
function App() { const [at, setAt] = useState(0); return html\`<\${Book} at=\${at} onNext=\${() => setAt((x) => x + 1)} pages=\${[{ front: "One", back: "Two" }, { front: "Three", back: "Four" }]} />\`; }`, "<${App} />"),
    act: `document.querySelector("[class*=perspective]").click()`,
    check: `[...document.querySelectorAll("[class*=origin-left]")][0]?.style.transform === "rotateY(-180deg)"`,
  },
  board: {
    main: mount(`import { SortList } from "@app/recipe.js";
function App() { const [items, setItems] = useState([{ id: "a", t: "Ghost" }, { id: "b", t: "Wraith" }, { id: "c", t: "Revenant" }]); return html\`<\${SortList} items=\${items} setItems=\${setItems} render=\${(x) => x.t} />\`; }`, "<${App} />"),
    check: `document.querySelectorAll("li[role=button]").length === 3`,
  },
  chart: {
    main: mount(`import { Trend } from "@app/recipe.js";`, `<\${Trend} data=\${[{ t: "Mon", v: 3 }, { t: "Tue", v: 7 }, { t: "Wed", v: 4 }, { t: "Thu", v: 9 }]} />`),
    check: `!!document.querySelector(".recharts-surface") && !!document.querySelector(".recharts-area-area")`,
    waitMs: 8000,
  },
  motion: {
    main: mount(`import { Float, Rise, Press } from "@app/recipe.js";`, `<div><\${Float}><p id="f">boo</p></\${Float}><\${Rise} i=\${1}><p>rise</p></\${Rise}><\${Press} id="press">press</\${Press}></div>`),
    check: `(() => { const t = getComputedStyle(document.querySelector("#f").parentElement).transform; return t !== "none" && !!document.querySelector("#press"); })()`,
    waitMs: 4000,
  },
  celebrate: {
    main: mount(`import { celebrate } from "@app/recipe.js";`, `<button id="win" onClick=\${celebrate}>win</button>`),
    act: `document.querySelector("#win").click()`,
    check: `document.querySelectorAll("canvas").length > 0`,
  },
  images: {
    main: mount(`import { pictures } from "@app/recipe.js";
pictures("haunted house", 3).then((p) => { window.__p = p; });`, "<p>pictures</p>"),
    check: `Array.isArray(window.__p) && window.__p.length > 0 && /^https:/.test(window.__p[0].src) && !!window.__p[0].credit`,
    waitMs: 15000,
  },
  save: {
    main: mount(`import { useApp } from "@app/recipe.js";
function App() { const best = useApp((s) => s.best); const setBest = useApp((s) => s.setBest); return html\`<button id="b" onClick=\${() => setBest(7)}>\${best}</button>\`; }`, "<${App} />"),
    act: `document.querySelector("#b").click()`,
    check: `document.querySelector("#b").textContent === "7" && JSON.parse(localStorage.getItem("my-app")).state.best === 7`,
  },
  ai: { skip: "it calls a conversation's own AI PROXY, which only exists inside a chat; lib/computer/craft.test.ts checks its address and token" },
};
