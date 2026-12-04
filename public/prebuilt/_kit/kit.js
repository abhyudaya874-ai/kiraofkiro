// The shared kit of the prebuilt hybrids in /prebuilt: React 19 written with htm (no build step), the same stack as THE KIT the team builds with
// (lib/computer/kit.ts). Every app imports React, htm and canvas-confetti through its page's import map.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";
import confetti from "canvas-confetti";

export const html = htm.bind(React.createElement);
export { React, useCallback, useEffect, useMemo, useRef, useState };
export const HYBRID = window.HYBRID || { id: "app", title: document.title, winners: [] };

export function mount(App) {
  createRoot(document.getElementById("root")).render(html`<${App} />`);
}

/* ───────────── hooks ───────────── */
export function useLocal(key, initial) {
  const k = `prebuilt:${HYBRID.id}:${key}`;
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(k); return s === null ? initial : JSON.parse(s); } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }, [k, v]);
  return [v, setV];
}
export function useInterval(fn, ms) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (ms === null || ms === undefined) return undefined;
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [ms]);
}
export function useKey(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const on = (e) => ref.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}
/** The screen in the address (#s1, #dark ...), so a screen can be linked to and the browser's back button works. */
export function useHash(ids) {
  const read = () => { const h = location.hash.replace(/^#/, ""); return ids.includes(h) ? h : ids[0]; };
  const [cur, setCur] = useState(read);
  useEffect(() => {
    const on = () => setCur(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [ids.join(",")]);
  const go = (id) => { if (location.hash !== `#${id}`) location.hash = id; setCur(id); };
  return [cur, go];
}

/* ───────────── sound and voice ───────────── */
let audio = null;
const ctx = () => {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume().catch(() => undefined);
    return audio;
  } catch { return null; }
};
export function tone(freq = 440, ms = 140, type = "sine", gain = 0.05, at = 0) {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g);
  g.connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}
export const sfx = {
  click: () => tone(420, 40, "square", 0.02),
  good: () => { tone(660, 110, "triangle"); tone(990, 160, "triangle", 0.05, 0.09); },
  bad: () => tone(98, 320, "sawtooth", 0.045),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 190, "triangle", 0.05, i * 0.11)),
  knock: () => { tone(140, 80, "square", 0.08); tone(90, 120, "sine", 0.08, 0.02); },
  boom: () => tone(55, 520, "sawtooth", 0.07),
};
export function speak(text, { rate = 0.92, pitch = 0.55 } = {}) {
  try {
    if (!("speechSynthesis" in window)) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    u.pitch = pitch;
    speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}
export const hush = () => { try { speechSynthesis.cancel(); } catch { /* no voice */ } };
const cssVar = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
export const celebrate = () => confetti({ particleCount: 110, spread: 75, origin: { y: 0.7 }, colors: [cssVar("--accent", "#ffb347"), cssVar("--accent2", "#9b5cff"), "#ffffff"] });

/* ───────────── pieces of UI ───────────── */
export function Button({ children, onClick, kind = "solid", type = "button", disabled, ...rest }) {
  return html`<button type=${type} className=${`btn ${kind}`} disabled=${disabled} onClick=${(e) => { sfx.click(); if (onClick) onClick(e); }} ...${rest}>${children}</button>`;
}
export const Card = ({ title, children, className = "" }) => html`<section className=${`card ${className}`}>${title ? html`<h3 className="card-title">${title}</h3>` : null}${children}</section>`;
export const Stat = ({ label, value }) => html`<div className="stat"><div className="stat-v">${value}</div><div className="stat-l">${label}</div></div>`;
export const Meter = ({ value, label, danger }) => {
  const v = Math.max(0, Math.min(1, value));
  return html`<div className="meter"><div className="meter-top"><span>${label}</span><span>${Math.round(v * 100)}%</span></div><div className="meter-track"><div className=${`meter-fill${danger ? " danger" : ""}`} style=${{ width: `${v * 100}%` }}></div></div></div>`;
};
export const Field = ({ label, value, onChange, placeholder }) => html`<label className="field"><span>${label}</span><input value=${value} placeholder=${placeholder || ""} onChange=${(e) => onChange(e.target.value)} /></label>`;

/** A flashlight that follows the pointer; everything else is dark. */
export function Flashlight({ radius = 150, on = true }) {
  const [p, setP] = useState({ x: -999, y: -999 });
  useEffect(() => {
    const m = (e) => setP({ x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", m);
    return () => window.removeEventListener("pointermove", m);
  }, []);
  if (!on) return null;
  return html`<div className="flashlight" style=${{ background: `radial-gradient(circle ${radius}px at ${p.x}px ${p.y}px, rgba(255,236,190,0.07) 0, rgba(0,0,0,0) ${radius * 0.55}px, rgba(4,3,8,0.95) ${radius}px)` }}></div>`;
}

/** The app's frame: its name, the winners it is a hybrid of, and its screens as tabs (or `children` for one screen). */
export function Shell({ screens, children, right, full = false }) {
  const ids = screens ? screens.map((s) => s.id) : ["main"];
  const [cur, go] = useHash(ids);
  const screen = screens ? screens.find((s) => s.id === cur) : null;
  return html`<div className=${`app${full ? " fullh" : ""}`}>
    <header className="bar">
      <div className="brand">
        <span className="title">${HYBRID.title}</span>
        <span className="of">a hybrid of ${HYBRID.winners.map((w) => html`<span key=${w} className="chip">${w}</span>`)}</span>
      </div>
      ${screens ? html`<nav className="tabs">${screens.map((s) => html`<button key=${s.id} type="button" data-nav=${s.id} className=${`tab${s.id === cur ? " on" : ""}`} onClick=${() => { sfx.click(); go(s.id); }}>${s.label}</button>`)}</nav>` : null}
      ${right || null}
    </header>
    <main className=${`stage${full ? " full" : ""}`}>${screen ? screen.render(go) : children}</main>
  </div>`;
}

const glitch = (t, p) => t.split("").map((c) => (Math.random() < p * 0.35 ? `${c}\u0337` : c)).join("");

/** A Windows 95 desktop (with 98.css on the page): icons, draggable windows, a taskbar. `possession` (0 to 1) slowly takes it over. */
export function Desktop({ apps, possession = 0, startOpen = [], wall = "#0f6b6b" }) {
  const host = useRef(null);
  const z = useRef(10);
  const drag = useRef(null);
  const [wins, setWins] = useState(() => startOpen.map((id, i) => ({ id, x: 130 + i * 70, y: 20 + i * 46, z: i + 1 })));
  const [clock, setClock] = useState(() => new Date());
  useInterval(() => setClock(new Date()), 20000);
  const open = useCallback((id) => setWins((w) => (w.some((x) => x.id === id) ? w.map((x) => (x.id === id ? { ...x, z: ++z.current } : x)) : [...w, { id, x: 130 + (w.length % 5) * 52, y: 20 + (w.length % 5) * 38, z: ++z.current }])), []);
  const close = (id) => setWins((w) => w.filter((x) => x.id !== id));
  const focus = (id) => setWins((w) => w.map((x) => (x.id === id ? { ...x, z: ++z.current } : x)));
  const onMove = (e) => {
    const d = drag.current;
    if (!d || !host.current) return;
    const r = host.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(r.width - 90, e.clientX - r.left - d.dx));
    const y = Math.max(0, Math.min(r.height - 70, e.clientY - r.top - d.dy));
    setWins((w) => w.map((v) => (v.id === d.id ? { ...v, x, y } : v)));
  };
  const p = Math.max(0, Math.min(1, possession));
  return html`<div ref=${host} className=${`desktop${p > 0.6 ? " possessed" : ""}`} style=${{ background: wall, filter: p ? `hue-rotate(${-50 * p}deg) contrast(${1 + p * 0.3}) saturate(${1 + p * 0.8})` : "none" }} onPointerMove=${onMove} onPointerUp=${() => { drag.current = null; }}>
    <div className="icons">${apps.map((a) => html`<button key=${a.id} type="button" className="icon" data-nav=${a.id} onClick=${() => open(a.id)}><span className="icon-glyph">${a.icon}</span><span className="icon-label">${p > 0.7 ? glitch(a.title, p) : a.title}</span></button>`)}</div>
    ${wins.map((w) => {
      const a = apps.find((x) => x.id === w.id);
      if (!a) return null;
      return html`<div key=${w.id} className="window" style=${{ left: w.x, top: w.y, zIndex: w.z, width: a.w || 460 }} onPointerDown=${() => focus(w.id)}>
        <div className="title-bar" onPointerDown=${(e) => { if (e.target.closest("button")) return; const r = e.currentTarget.parentElement.getBoundingClientRect(); drag.current = { id: w.id, dx: e.clientX - r.left, dy: e.clientY - r.top }; }}>
          <div className="title-bar-text">${a.icon} ${a.title}</div>
          <div className="title-bar-controls"><button type="button" aria-label="Close" onClick=${() => close(w.id)}></button></div>
        </div>
        <div className="window-body">${a.render({ open, possession: p })}</div>
      </div>`;
    })}
    <div className="taskbar">
      <button type="button" className="start" onClick=${() => open(apps[0].id)}>${p > 0.8 ? "☠ Sτaяt" : "☠ Start"}</button>
      ${wins.map((w) => html`<button key=${w.id} type="button" className="taskbtn" onClick=${() => focus(w.id)}>${(apps.find((a) => a.id === w.id) || {}).title}</button>`)}
      <span className="clock">${p > 0.85 ? "6:66" : clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
    </div>
  </div>`;
}
