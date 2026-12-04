import { kitLine, type LibId } from "./kit";

/**
 * How the team makes an app look and feel finished, for whoever writes it: the craft rules every app build gets, and working code for the
 * things the 2025 Kiroween winners did (a cursor flashlight, narration with word highlighting, a 3D scene, a map with no key...), each as a
 * React component or hook in THE KIT (lib/computer/kit.ts: React 19 with htm, no build step). Builders get the rules and only the recipes
 * their task needs, so a free model's window is not spent on all of them. scripts/kit.live.ts runs every recipe in a real browser; a test
 * checks every URL here was checked and every import is in the kit's import map. Pure: no clock, no network.
 */
export const RECIPE_IDS = [
  "screens", "flashlight", "audio", "speech", "listen", "camera", "three", "map", "weather", "game", "physics", "device", "retro", "terminal",
  "book", "board", "chart", "motion", "celebrate", "images", "save", "ai",
] as const;
export type RecipeId = (typeof RECIPE_IDS)[number];

export interface Recipe {
  id: RecipeId;
  /** Words in a task that mean it is needed. */
  when: RegExp;
  /** The kit's libraries it imports (core is always there). */
  libs: LibId[];
  /** Working code: an ES module that imports what it uses (html from the project's own @app/ui.js). */
  code: string;
}

export const CRAFT =
  "CRAFT (what makes an app look finished, like the winners):\n" +
  `- THE KIT: ${kitLine([])}. Components are written with htm, not JSX (JSX needs a compiler): html\`<div className="p-4">\${title}</div>\`, a component is html\`<\${Card} title=\${t} />\`, a list is \${items.map((x) => html\`<li key=\${x.id}>\${x.name}</li>\`)}. Import bare names from the import map (import { useState } from "react"; import { html } from "@app/ui.js"). No npm install, Vite, Next.js or bundler: they fail here.\n` +
  "- The palette is CSS variables (--bg --surface --accent --accent-2 --text --muted) and Tailwind colours (bg-bg bg-surface text-text text-accent text-muted border-accent...): use them everywhere. One corner radius, one shadow or glow.\n" +
  "- Two fonts: font-display for titles, font-body for text.\n" +
  "- Fill the screen (min-h-screen), backgrounds with depth (layered radial gradients, a fog or vignette layer), content on a grid with gap-4 or gap-6.\n" +
  "- Every control looks pressable and answers: hover:, active: and focus-visible: styles, transition, cursor-pointer. One primary action per screen, the biggest. Mark the 1 to 3 main controls with data-demo.\n" +
  "- One ambient animation that sells the theme (Motion, or @keyframes in style.css); respect prefers-reduced-motion.\n" +
  "- Real content: short labels in the app's own voice and believable sample data. Never lorem ipsum or \"Item 1\". No placeholder image services: art as inline SVG, CSS shapes, canvas, emoji, or Openverse pictures.\n" +
  "- Draw empty, loading and error states; never leave an area blank.\n" +
  "- One short whole file per write: screens/s1.js ... one per screen, shared parts in ui.js, state in store.js. A reply cut off half way is lost.";

/* Recipes are ES modules written as TS template literals: \` and \${ are the module's own backticks and htm holes. */
export const RECIPES: readonly Recipe[] = [
  { id: "screens", when: /\bscreens?\b|\bviews?\b|\bpages?\b|\btabs?\b|\bmodes?\b/i, libs: [],
    code: `// SCREENS BY ADDRESS: index.html#s1 ... #sN opens screen N (the design check opens each one); go(2) moves
import { useEffect, useState } from "react";
export function useScreen() {
  const read = () => Number((/^#s(\\d)/.exec(location.hash) || [0, "1"])[1]);
  const [n, setN] = useState(read);
  useEffect(() => { const f = () => setN(read()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return [n, (k) => { location.hash = "#s" + k; }];
}` },
  { id: "flashlight", when: /flashlight|torch|spotlight|dark mode|lights? out|reveal|hidden/i, libs: [],
    code: `// FLASHLIGHT: a dark layer with a hole that follows the pointer; whatever is under the hole shows through
import { useEffect, useRef } from "react";
import { html } from "@app/ui.js";
export function Flashlight({ radius = 120, on = true }) {
  const ref = useRef(null);
  useEffect(() => {
    const move = (e) => { ref.current?.style.setProperty("--x", e.clientX + "px"); ref.current?.style.setProperty("--y", e.clientY + "px"); };
    addEventListener("pointermove", move);
    return () => removeEventListener("pointermove", move);
  }, []);
  const mask = \`radial-gradient(circle at var(--x,50%) var(--y,50%), transparent 0 \${radius}px, #000 \${radius * 1.7}px)\`;
  return on ? html\`<div ref=\${ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 bg-black/95" style=\${{ WebkitMaskImage: mask, maskImage: mask }} />\` : null;
}` },
  { id: "audio", when: /sound|audio|music|ambient|sfx|synth|knock|scream|thunder|chord|melod|creak/i, libs: ["tone"],
    code: `// SOUND WITH TONE.JS: browsers play audio only after a click or key, so every sound starts from one
import * as Tone from "tone";
let started = false;
const ready = async () => { if (!started) { await Tone.start(); started = true; } };
export async function chord(notes = ["C3", "Eb3", "G3"], length = "2n") { await ready(); new Tone.PolySynth(Tone.Synth).toDestination().triggerAttackRelease(notes, length); }
export async function hit(note = "C2") { await ready(); new Tone.MembraneSynth().toDestination().triggerAttackRelease(note, "8n"); }
export async function drone(volume = -26) { await ready(); const f = new Tone.AutoFilter("8m").toDestination().start(); const n = new Tone.Noise("brown").connect(f).start(); n.volume.value = volume; return () => n.stop(); }` },
  { id: "speech", when: /speak|spoken|narrat|read(?:s)? aloud|voice|tts|text to speech|audiobook|talking/i, libs: [],
    code: `// SPEECH: read text aloud with each word lit as it is spoken (start it from a click; voices load late)
import { useEffect, useState } from "react";
import { html } from "@app/ui.js";
export function useSpeech() {
  const [at, setAt] = useState(-1);
  const [voice, setVoice] = useState(null);
  useEffect(() => { const pick = () => setVoice(speechSynthesis.getVoices().find((v) => /^en/i.test(v.lang)) ?? null); pick(); speechSynthesis.onvoiceschanged = pick; }, []);
  const speak = (text, { rate = 0.9, pitch = 0.7 } = {}) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); Object.assign(u, { rate, pitch, voice }); u.onboundary = (e) => e.name === "word" && setAt(e.charIndex); u.onend = () => setAt(-1); speechSynthesis.speak(u); };
  return { speak, at, stop: () => speechSynthesis.cancel() };
}
export function Spoken({ text, at }) {
  let i = 0;
  return html\`<p className="text-xl leading-relaxed">\${text.split(/(\\s+)/).map((w, k) => { const s = i; i += w.length; return html\`<span key=\${k} className=\${at >= s && at < i && w.trim() ? "rounded bg-accent/40 text-white" : ""}>\${w}</span>\`; })}</p>\`;
}` },
  { id: "listen", when: /microphone|\bmic\b|voice command|speech recognition|dictat|\bstt\b|listens?\b|asked aloud/i, libs: [],
    code: `// LISTENING: Chrome's SpeechRecognition; show a text box too, for browsers without it or a refused mic
import { useRef, useState } from "react";
export function useListen(onText) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  const [on, setOn] = useState(false);
  const rec = useRef(null);
  const start = () => { if (!R) return false; const r = new R(); r.lang = "en-US"; r.interimResults = true; r.onresult = (e) => onText([...e.results].map((x) => x[0].transcript).join("")); r.onend = r.onerror = () => setOn(false); r.start(); rec.current = r; setOn(true); return true; };
  return { supported: !!R, on, start, stop: () => rec.current?.stop() };
}` },
  { id: "camera", when: /camera|webcam|hand|gesture|pinch|face|blink|pose|mediapipe/i, libs: ["mediapipe"],
    code: `// CAMERA AND HAND TRACKING: ask for the webcam at once (before anything loads), then MediaPipe, then track every frame
import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"; // faces: .../face_landmarker/face_landmarker/float16/1/face_landmarker.task with FaceLandmarker
export function useHands(onHands) {
  const video = useRef(null), cb = useRef(onHands); cb.current = onHands;
  const [status, setStatus] = useState("Asking for the camera…");
  useEffect(() => {
    let stop = false, raf = 0, last = -1, stream = null;
    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } }).catch(() => null);
      if (!stream || stop) return setStatus("No camera: use the mouse instead");
      // the screen's <video ref={video}> when it is drawn; else a hidden one, so tracking never waits on a video the screen has not drawn yet
      const v = video.current ?? Object.assign(document.createElement("video"), { muted: true, playsInline: true });
      v.srcObject = stream; await v.play().catch(() => undefined);
      setStatus("Loading hand tracking…");
      const vision = await FilesetResolver.forVisionTasks(WASM);
      const hands = await HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: MODEL, delegate: "CPU" }, runningMode: "VIDEO", numHands: 2 });
      setStatus("Show your hand");
      const loop = () => { if (stop) return; if (v.currentTime !== last) { last = v.currentTime; cb.current(hands.detectForVideo(v, performance.now()).landmarks); } raf = requestAnimationFrame(loop); };
      loop();
    })().catch((e) => setStatus("Hand tracking could not start: " + (e?.message ?? e)));
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { video, status };
}
// landmarks are 0..1 of the video; a mirrored (selfie) view draws x as 1 - x. Pinch: thumb tip 4 near index tip 8.
export const pinched = (h) => Math.hypot(h[4].x - h[8].x, h[4].y - h[8].y) < 0.06;
export function drawHands(canvas, all, color = "#39ff14") { const g = canvas.getContext("2d"); g.clearRect(0, 0, canvas.width, canvas.height); g.fillStyle = color; for (const h of all) for (const p of h) { g.beginPath(); g.arc((1 - p.x) * canvas.width, p.y * canvas.height, 5, 0, 7); g.fill(); } }
// render: html\`<div className="relative"><video ref=\${video} playsInline muted className="w-full -scale-x-100 rounded-2xl" /><canvas ref=\${overlay} width="640" height="480" className="absolute inset-0 h-full w-full" /></div>\`` },
  { id: "three", when: /\b3d\b|three\.?js|webgl|\bglb\b|gltf|\bscene\b|corridor|model viewer|first.person|fiber/i, libs: ["three"],
    code: `// 3D WITH REACT THREE FIBER: three.js objects are lowercase tags, useFrame animates, the Canvas fills its box
import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { html } from "@app/ui.js";
function Controls() { const { camera, gl } = useThree(); const c = useRef(null); useEffect(() => { c.current = new OrbitControls(camera, gl.domElement); c.current.enableDamping = true; return () => c.current.dispose(); }, [camera, gl]); useFrame(() => c.current?.update()); return null; }
function Pumpkin(props) {
  const m = useRef(null);
  useFrame((_, dt) => { m.current.rotation.y += dt * 0.6; });
  return html\`<mesh ref=\${m} ...\${props}><sphereGeometry args=\${[1, 48, 32]} /><meshStandardMaterial color="#ff7a00" roughness=\${0.55} /></mesh>\`;
}
export function Scene() {
  return html\`<div className="h-[70vh] w-full"><\${Canvas} camera=\${{ position: [0, 1.4, 4], fov: 55 }}>
    <color attach="background" args=\${["#0b0614"]} /><fogExp2 attach="fog" args=\${["#0b0614", 0.12]} />
    <hemisphereLight args=\${["#9a7bff", "#110011", 1.2]} /><pointLight position=\${[2, 3, 2]} intensity=\${30} color="#ffb347" />
    <\${Pumpkin} position=\${[0, 0, 0]} /><\${Controls} />
  </\${Canvas}></div>\`;
}
// a model: import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"; new GLTFLoader().load("https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/glTF-Binary/Duck.glb", (g) => setModel(g.scene)); then html\`<primitive object=\${model} />\`` },
  { id: "map", when: /\bmaps?\b|globe|geo|location|\bpins?\b|countr|world/i, libs: ["maplibre"],
    code: `// A MAP WITH NO KEY: MapLibre with OpenFreeMap tiles (styles dark, liberty, positron); its box needs a height
import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl"; // version 6 has named exports only: no default
import { html } from "@app/ui.js";
export function WorldMap({ pins = [], center = [0, 20], zoom = 1.6, onPick }) {
  const box = useRef(null);
  useEffect(() => {
    const map = new maplibregl.Map({ container: box.current, style: "https://tiles.openfreemap.org/styles/dark", center, zoom, attributionControl: { compact: true } });
    for (const p of pins) { const m = new maplibregl.Marker({ color: "#ff7a00" }).setLngLat(p.at).setPopup(new maplibregl.Popup({ offset: 24 }).setText(p.name)).addTo(map); m.getElement().addEventListener("click", () => onPick?.(p)); }
    return () => map.remove();
  }, []);
  return html\`<div ref=\${box} className="h-[70vh] w-full overflow-hidden rounded-2xl" />\`;
}
// pins: [{ name: "Romania", at: [24.97, 45.94] }] (longitude first)` },
  { id: "weather", when: /weather|forecast|\brain\b|storm|temperature|\bsky\b/i, libs: [],
    code: `// WEATHER WITH NO KEY (Open-Meteo); WMO codes: 0 clear, 1-3 cloud, 45 and 48 fog, 51-67 and 80-82 rain, 71-77 and 85-86 snow, 95-99 thunder
export async function weather(lat, lon) {
  const r = await fetch(\`https://api.open-meteo.com/v1/forecast?latitude=\${lat}&longitude=\${lon}&current=temperature_2m,weather_code,wind_speed_10m,is_day\`);
  const c = (await r.json()).current, k = c.weather_code;
  const sky = k >= 95 ? "storm" : (k >= 71 && k <= 77) || k === 85 || k === 86 ? "snow" : (k >= 51 && k <= 67) || (k >= 80 && k <= 82) ? "rain" : k === 45 || k === 48 ? "fog" : k > 0 ? "cloud" : "clear";
  return { temp: c.temperature_2m, wind: c.wind_speed_10m, day: c.is_day === 1, sky };
}
// where: navigator.geolocation.getCurrentPosition((p) => weather(p.coords.latitude, p.coords.longitude)), with a city picker as the fallback` },
  { id: "game", when: /\bgames?\b|arcade|shoot|dodge|reflex|\bscore\b|\blevels?\b|player|enemy|enemies|monster|go\/no-go|canvas/i, libs: [],
    code: `// GAME LOOP: a canvas that fits its box and runs at the same speed on any machine; React draws the menus and the score around it
import { useEffect, useRef } from "react";
import { html } from "@app/ui.js";
export function GameCanvas({ update, draw }) {
  const ref = useRef(null), fns = useRef({ update, draw }); fns.current = { update, draw };
  useEffect(() => {
    const c = ref.current, g = c.getContext("2d"), keys = new Set();
    const fit = () => { c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio; g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); };
    const down = (e) => keys.add(e.key), up = (e) => keys.delete(e.key);
    fit(); addEventListener("resize", fit); addEventListener("keydown", down); addEventListener("keyup", up);
    let last = performance.now(), raf = 0;
    const frame = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; fns.current.update?.(dt, keys); fns.current.draw?.(g, c.clientWidth, c.clientHeight); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);
  return html\`<canvas ref=\${ref} className="block h-full w-full" />\`;
}
// keep what moves every frame in a useRef; put score, lives and best (saved) in the store so the screen around the canvas updates` },
  { id: "physics", when: /physics|bounce|throw|ragdoll|stack|fall(?:s|ing)?\b|matter\.js/i, libs: ["matter"],
    code: `// PHYSICS WITH MATTER.JS: a world in a box with a floor and mouse dragging; add bodies from onReady
import { useEffect, useRef } from "react";
import Matter from "matter-js";
import { html } from "@app/ui.js";
export function Physics({ onReady }) {
  const box = useRef(null);
  useEffect(() => {
    const { Engine, Render, Runner, Bodies, Composite, Mouse, MouseConstraint } = Matter;
    const el = box.current, w = el.clientWidth, h = el.clientHeight;
    const engine = Engine.create(), render = Render.create({ element: el, engine, options: { width: w, height: h, wireframes: false, background: "transparent" } });
    Composite.add(engine.world, [Bodies.rectangle(w / 2, h + 20, w, 40, { isStatic: true }), MouseConstraint.create(engine, { mouse: Mouse.create(render.canvas) })]);
    onReady?.({ engine, Bodies, Composite, w, h });
    const runner = Runner.create(); Render.run(render); Runner.run(runner, engine);
    return () => { Render.stop(render); Runner.stop(runner); Engine.clear(engine); render.canvas.remove(); };
  }, []);
  return html\`<div ref=\${box} className="h-[70vh] w-full" />\`;
}` },
  { id: "device", when: /phone|kaios|\bfax|device|handheld|gameboy|tamagotchi|emulator|d-pad/i, libs: [],
    code: `// A DEVICE ON SCREEN: its body in CSS around a fixed screen; the keys and the drawn buttons do the same thing
import { useEffect, useState } from "react";
import { html } from "@app/ui.js";
export function Phone({ items, onPick }) {
  const [i, setI] = useState(0);
  const move = (d) => setI((x) => (x + d + items.length) % items.length);
  useEffect(() => { const k = (e) => { if (e.key === "ArrowDown") move(1); if (e.key === "ArrowUp") move(-1); if (e.key === "Enter") onPick?.(items[i]); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  const press = (b) => (b === "▲" ? move(-1) : b === "▼" ? move(1) : b === "OK" ? onPick?.(items[i]) : null);
  return html\`<div className="mx-auto w-[300px] rounded-[42px] bg-gradient-to-b from-zinc-700 to-zinc-900 p-5 shadow-2xl ring-1 ring-white/10">
    <div className="h-[320px] overflow-hidden rounded-lg bg-black font-mono text-[13px] text-sky-100">\${items.map((it, k) => html\`<div key=\${k} className=\${"px-3 py-2 " + (k === i ? "bg-sky-600" : "")}>\${it.label}</div>\`)}</div>
    <div className="mt-5 grid grid-cols-3 gap-2">\${["", "▲", "", "◀", "OK", "▶", "", "▼", ""].map((b, k) => (b ? html\`<button key=\${k} data-demo className="h-10 rounded-full bg-zinc-600 text-white active:bg-zinc-500" onClick=\${() => press(b)}>\${b}</button>\` : html\`<span key=\${k} />\`))}</div>
  </div>\`;
}` },
  { id: "retro", when: /windows 9[58]|win9[58]|\bretro\b|ms paint|\bdesktop\b|\b90s\b|ie ?6|internet explorer|bsod|geocities/i, libs: ["retro"],
    code: `// WINDOWS 95: 98.css styles these classes (index.html loads it); drag a window by its title bar
import { useRef } from "react";
import { html } from "@app/ui.js";
export function Win({ title, x = 80, y = 60, width = 420, children, onClose }) {
  const ref = useRef(null);
  const drag = (e) => { const el = ref.current, ox = e.clientX - el.offsetLeft, oy = e.clientY - el.offsetTop; const mv = (m) => { el.style.left = m.clientX - ox + "px"; el.style.top = m.clientY - oy + "px"; }; addEventListener("pointermove", mv); addEventListener("pointerup", () => removeEventListener("pointermove", mv), { once: true }); };
  return html\`<div ref=\${ref} className="window absolute" style=\${{ left: x, top: y, width }}>
    <div className="title-bar" onPointerDown=\${drag}><div className="title-bar-text">\${title}</div><div className="title-bar-controls"><button aria-label="Minimize" /><button aria-label="Maximize" /><button aria-label="Close" onClick=\${onClose} /></div></div>
    <div className="window-body">\${children}</div></div>\`;
}
// the desktop: a full-screen teal (#008080) area with icons, a taskbar with a Start button and a clock` },
  { id: "terminal", when: /\bcli\b|terminal|command line|\bshell\b|console|ascii|mainframe|cobol/i, libs: ["xterm"],
    code: `// A TERMINAL IN THE PAGE: xterm.js (index.html loads its CSS); run(line) returns what to print
import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { html } from "@app/ui.js";
export function Term({ run, prompt = "$ " }) {
  const box = useRef(null);
  useEffect(() => {
    const t = new Terminal({ theme: { background: "#0b0b10", foreground: "#c8ffb0", cursor: "#c8ffb0" }, fontFamily: "VT323, monospace", fontSize: 20, cursorBlink: true });
    t.open(box.current); t.write(prompt); let line = "";
    t.onData((d) => { if (d === "\\r") { t.write("\\r\\n"); const out = run(line); if (out) t.write(String(out).replace(/\\n/g, "\\r\\n") + "\\r\\n"); line = ""; t.write(prompt); } else if (d === "\\u007f") { if (line) { line = line.slice(0, -1); t.write("\\b \\b"); } } else { line += d; t.write(d); } });
    return () => t.dispose();
  }, []);
  return html\`<div ref=\${box} className="h-[60vh] rounded-xl bg-[#0b0b10] p-3" />\`;
}` },
  { id: "book", when: /\bbooks?\b|storybook|grimoire|journal|diary|page.?flip|flips? (?:the |a )?page/i, libs: [],
    code: `// PAGE FLIP: pages turn on their left edge and show their back; at is how many are turned (going back is at - 1)
import { html } from "@app/ui.js";
export function Book({ pages, at, onNext }) {
  return html\`<div className="relative mx-auto h-[70vh] w-[min(900px,92vw)] [perspective:1800px]" onClick=\${onNext}>
    \${pages.map((p, i) => html\`<div key=\${i} className="absolute inset-y-0 right-0 w-1/2 origin-left transition-transform duration-[900ms] [transform-style:preserve-3d]" style=\${{ transform: i < at ? "rotateY(-180deg)" : "none", zIndex: i < at ? i : pages.length - i }}>
      <div className="absolute inset-0 rounded-r-xl bg-[#f3e6c8] p-8 text-[#2b1a0e] shadow-[inset_12px_0_24px_rgba(0,0,0,.25)] [backface-visibility:hidden]">\${p.front}</div>
      <div className="absolute inset-0 rounded-l-xl bg-[#efdfbd] p-8 text-[#2b1a0e] [backface-visibility:hidden] [transform:rotateY(180deg)]">\${p.back}</div>
    </div>\`)}
  </div>\`;
}` },
  { id: "board", when: /kanban|\bboard\b|drag|sortable|columns|pipeline|\bnodes?\b|cards? you move|poker/i, libs: ["dnd"],
    code: `// DRAG AND DROP WITH DND KIT: a sortable list (a board is one SortableContext per column), mouse and keyboard
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, arrayMove, verticalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { html } from "@app/ui.js";
function Item({ id, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return html\`<li ref=\${setNodeRef} ...\${attributes} ...\${listeners} style=\${{ transform: CSS.Transform.toString(transform), transition }} className=\${"cursor-grab rounded-xl bg-surface p-3 shadow " + (isDragging ? "opacity-60 ring-2 ring-accent" : "")}>\${children}</li>\`;
}
export function SortList({ items, setItems, render }) {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const end = ({ active, over }) => over && active.id !== over.id && setItems((xs) => arrayMove(xs, xs.findIndex((x) => x.id === active.id), xs.findIndex((x) => x.id === over.id)));
  return html\`<\${DndContext} sensors=\${sensors} collisionDetection=\${closestCenter} onDragEnd=\${end}><\${SortableContext} items=\${items} strategy=\${verticalListSortingStrategy}><ul className="space-y-2">\${items.map((x) => html\`<\${Item} key=\${x.id} id=\${x.id}>\${render(x)}</\${Item}>\`)}</ul></\${SortableContext}></\${DndContext}>\`;
}
// wires between nodes: one SVG <path d=\${\`M\${x1} \${y1} C\${x1 + 80} \${y1}, \${x2 - 80} \${y2}, \${x2} \${y2}\`} /> per link, drawn again when a node moves` },
  { id: "chart", when: /chart|graph|stats|analytics|dashboard|metrics|predict|reaction.time|ticker|price/i, libs: ["recharts"],
    code: `// CHARTS WITH RECHARTS: in the palette's colours; the box needs a height
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { html } from "@app/ui.js";
export function Trend({ data, x = "t", y = "v" }) {
  return html\`<div className="h-64 w-full"><\${ResponsiveContainer} width="100%" height="100%"><\${AreaChart} data=\${data}>
    <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=\${0.5} /><stop offset="1" stopColor="var(--accent)" stopOpacity=\${0} /></linearGradient></defs>
    <\${CartesianGrid} stroke="rgba(255,255,255,.08)" /><\${XAxis} dataKey=\${x} stroke="var(--muted)" /><\${YAxis} stroke="var(--muted)" /><\${Tooltip} />
    <\${Area} type="monotone" dataKey=\${y} stroke="var(--accent)" fill="url(#fill)" strokeWidth=\${2} />
  </\${AreaChart}></\${ResponsiveContainer}></div>\`;
}` },
  { id: "motion", when: /animat|float|ghosts?\b|flicker|drift|glitch|possessed|swirl|transition/i, libs: [],
    code: `// MOTION FOR REACT: an ambient loop, entrances in turn, and pressable buttons
import { motion } from "motion/react";
import { html } from "@app/ui.js";
export const Float = ({ children }) => html\`<\${motion.div} animate=\${{ y: [0, -14, 0] }} transition=\${{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>\${children}</\${motion.div}>\`;
export const Rise = ({ i = 0, children }) => html\`<\${motion.div} initial=\${{ opacity: 0, y: 24 }} animate=\${{ opacity: 1, y: 0 }} transition=\${{ delay: i * 0.06, type: "spring", stiffness: 260, damping: 24 }}>\${children}</\${motion.div}>\`;
export const Press = ({ children, ...p }) => html\`<\${motion.button} whileHover=\${{ scale: 1.04 }} whileTap=\${{ scale: 0.96 }} ...\${p}>\${children}</\${motion.button}>\`;
// screens swap with html\`<\${AnimatePresence} mode="wait"><\${motion.div} key=\${n} initial=... exit=...>...</\${motion.div}></\${AnimatePresence}>\`` },
  { id: "celebrate", when: /\bwins?\b|reward|badge|\bxp\b|level up|celebrat|confetti|achievement|streak/i, libs: ["confetti"],
    code: `// A WIN MOMENT: confetti in the palette, with a sound and a badge that pops in
import confetti from "canvas-confetti";
export const celebrate = () => confetti({ particleCount: 140, spread: 80, origin: { y: 0.7 }, colors: ["#ff7a00", "#8a2be2", "#39ff14"] });` },
  { id: "images", when: /photos?\b|gallery|posters?|thumbnails?|illustrat|costume|rental|listing/i, libs: [],
    code: `// REAL PICTURES WITH NO KEY: Openverse (show each picture's credit under it)
export async function pictures(q, n = 8) {
  const r = await fetch(\`https://api.openverse.org/v1/images/?q=\${encodeURIComponent(q)}&page_size=\${n}\`);
  return (await r.json()).results.map((i) => ({ src: i.thumbnail || i.url, credit: i.attribution, alt: i.title }));
}` },
  { id: "save", when: /\bsaves?\b|journal|\bnotes?\b|history|leaderboard|progress|collection|favou?rite|streak|diary|best score|remember|score/i, libs: [],
    code: `// STATE THAT IS KEPT: a Zustand store saved in localStorage; components read it with useApp((s) => s.best)
import { create } from "zustand";
import { persist } from "zustand/middleware";
export const useApp = create(persist((set) => ({
  best: 0, notes: [],
  setBest: (n) => set((s) => ({ best: Math.max(s.best, n) })),
  addNote: (text) => set((s) => ({ notes: [...s.notes, { text, at: Date.now() }] })),
  reset: () => set({ best: 0, notes: [] }),
}), { name: "my-app" }));` },
  // the code is written per conversation (aiRecipe): it carries this conversation's AI PROXY address and token
  { id: "ai", when: /\bai\b|\bllm\b|chatbot|assistant|oracle|tutor|critique|\bgpt\b|claude|gemini/i, libs: [], code: "" },
];

/** Pure. The AI recipe with this conversation's own AI PROXY in it: relative from the person's preview (same origin), absolute from anywhere else. */
export function aiRecipe(o: { appUrl: string; sessionId: string; token: string } | undefined): string {
  if (!o) return "// AI IN THE APP: call AI PROXY (OpenAI-compatible chat completions); ask the lead for its base URL and token.";
  const origin = o.appUrl.replace(/\/+$/, "");
  return `// AI IN THE APP through AI PROXY (every model name works; the token is fine in client code); put model text in as text, never as HTML
const AI = (location.pathname.startsWith("/preview/") ? "" : "${origin}") + "/api/ai/${o.sessionId}/v1";
export async function ask(messages) {
  const r = await fetch(AI + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer ${o.token}" }, body: JSON.stringify({ model: "any", messages }) });
  if (!r.ok) throw new Error("no answer (" + r.status + ")");
  return (await r.json()).choices[0].message.content;
}
// setBusy(true); ask([{ role: "system", content: "<who it is, in the app's voice>" }, { role: "user", content: q }]).then(setReply, () => setReply("<a line in the app's voice>")).finally(() => setBusy(false));`;
}

export const CRAFT_MAX = 6000;

/** Pure. The recipes a build needs: the ones asked for first (a winner's own, the screens), then the ones the task's words call for, in catalog order. */
export function pickRecipes(text: string, asked: readonly RecipeId[] = []): RecipeId[] {
  return [...asked, ...RECIPES.filter((r) => r.when.test(text)).map((r) => r.id)].filter((id, i, all) => all.indexOf(id) === i && RECIPES.some((r) => r.id === id));
}

/** Pure. The kit's libraries these recipes import. */
export const recipeLibs = (ids: readonly RecipeId[]): LibId[] => [...new Set(ids.flatMap((id) => RECIPES.find((r) => r.id === id)?.libs ?? []))];

/**
 * Pure. CRAFT and the recipes this build needs, in pickRecipes order, while they fit in `max` characters. `used` says which made it in, so
 * the project's import map can carry their libraries.
 */
export function craftPlan(text: string, o: { recipes?: readonly RecipeId[]; ai?: { appUrl: string; sessionId: string; token: string }; max?: number } = {}): { text: string; used: RecipeId[] } {
  const max = o.max ?? CRAFT_MAX;
  const head = "\n\nRECIPES (working code in THE KIT; copy it into the project and adapt it):";
  let out = CRAFT + head;
  const used: RecipeId[] = [];
  for (const id of pickRecipes(text, o.recipes)) {
    const r = RECIPES.find((x) => x.id === id)!;
    const code = r.id === "ai" ? aiRecipe(o.ai) : r.code;
    if (out.length + code.length + 2 > max) continue;
    out += `\n\n${code}`;
    used.push(id);
  }
  return used.length ? { text: out, used } : { text: CRAFT, used };
}

/** Pure. CRAFT and the recipes this build needs, as text. */
export const craftFor = (text: string, o: Parameters<typeof craftPlan>[1] = {}): string => craftPlan(text, o).text;

/* ───────────────────────── recipes as files of the project ───────────────────────── */

/** Recipes a project already has in its own files (app.js routes the screens, store.js is the saved store), so they are not added as parts. */
export const IN_PROJECT: readonly RecipeId[] = ["screens", "save"];

/** Pure. The recipe's code for a project file: the AI recipe carries this conversation's AI PROXY. */
export const recipeCode = (id: RecipeId, ai?: { appUrl: string; sessionId: string; token: string }): string => (id === "ai" ? aiRecipe(ai) : RECIPES.find((r) => r.id === id)?.code ?? "");

/** Pure. Parameters without their default values, at any depth: `{ radius = 120, on = true }` is `{ radius, on }`, `notes = ["C3", "G3"]` is `notes`. */
export function paramNames(p: string): string {
  let out = "";
  let depth = 0;
  let skipAt: number | null = null;
  for (const ch of p) {
    const open = "([{".includes(ch);
    const close = ")]}".includes(ch);
    if (skipAt !== null) {
      if (open) depth++;
      else if (close && depth > skipAt) depth--;
      else if ((close && depth === skipAt) || (ch === "," && depth === skipAt)) {
        skipAt = null;
        if (close) depth--;
        out += ch;
      }
      continue;
    }
    if (ch === "=") { skipAt = depth; out = out.trimEnd(); continue; }
    if (open) depth++;
    if (close) depth--;
    out += ch;
  }
  return out.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/\{\s*/g, "{ ").replace(/\s*\}/g, " }").trim();
}

/** Pure. What a module exports, as a builder would call it: useHands(onHands), Flashlight({ radius, on }), celebrate(), useApp. */
export function exportsOf(code: string): string[] {
  const out = new Map<string, string>();
  for (const m of code.matchAll(/^export\s+(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/gm)) out.set(m[1], `${m[1]}(${paramNames(m[2])})`);
  for (const m of code.matchAll(/^export\s+const\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/gm)) out.set(m[1], `${m[1]}(${paramNames(m[2])})`);
  // a value, not a function (the lookahead sits right after "=", so spaces cannot slip past it)
  for (const m of code.matchAll(/^export\s+const\s+(\w+)\s*=(?!\s*(?:async\s*)?\()/gm)) if (!out.has(m[1])) out.set(m[1], m[1]);
  return [...out.values()];
}

/** Pure. One line about a part: its file, what it is (the recipe's first comment), and what to import from it. */
export function partLine(id: RecipeId, ai?: { appUrl: string; sessionId: string; token: string }): string {
  const code = recipeCode(id, ai);
  const what = /^\/\/\s*([^\n]+)/.exec(code)?.[1]?.replace(/\s+/g, " ").trim() ?? id;
  return `- parts/${id}.js: ${what}. Exports ${exportsOf(code).join(", ")}.`;
}
