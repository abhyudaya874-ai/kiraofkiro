// Mechanics the hybrids are made of, one per Kiroween winner. A hybrid composes two to six of them and adds the rule that joins them.
import { Button, Card, Meter, Stat, celebrate, html, sfx, speak, useEffect, useInterval, useKey, useMemo, useRef, useState } from "./kit.js";

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export { pick, shuffle };

/* ───────────── Impulse Kit: a Go/No-Go reflex round ───────────── */
export function Reflex({ go = ["👻", "🎃", "🦇"], nogo = ["🧑", "🐈", "🌼"], rounds = 14, ms = 950, goWord = "Strike", onDone }) {
  const [i, setI] = useState(-1);
  const [item, setItem] = useState(null);
  const [res, setRes] = useState({ hit: 0, miss: 0, wrong: 0, rts: [] });
  const [flash, setFlash] = useState("");
  const shown = useRef(0);
  const acted = useRef(false);
  const playing = i >= 0 && i < rounds;
  const next = () => {
    setI((n) => n + 1);
    acted.current = false;
    const isGo = Math.random() < 0.62;
    setItem({ isGo, glyph: pick(isGo ? go : nogo) });
    shown.current = performance.now();
  };
  useInterval(() => {
    if (!playing) return;
    if (item && item.isGo && !acted.current) { setRes((r) => ({ ...r, miss: r.miss + 1 })); setFlash("late"); }
    next();
  }, playing ? ms : null);
  useEffect(() => {
    if (i === rounds && onDone) { const acc = (res.hit + (rounds - res.hit - res.miss - res.wrong)) / rounds; onDone({ ...res, acc: Math.max(0, Math.min(1, acc)) }); if (res.wrong + res.miss <= 2) celebrate(); }
  }, [i]);
  const act = () => {
    if (!playing || acted.current || !item) return;
    acted.current = true;
    if (item.isGo) { sfx.good(); setRes((r) => ({ ...r, hit: r.hit + 1, rts: [...r.rts, performance.now() - shown.current] })); setFlash("hit"); }
    else { sfx.bad(); setRes((r) => ({ ...r, wrong: r.wrong + 1 })); setFlash("wrong"); }
  };
  useKey((e) => { if (e.code === "Space") { e.preventDefault(); act(); } });
  const avg = res.rts.length ? Math.round(res.rts.reduce((a, b) => a + b, 0) / res.rts.length) : 0;
  return html`<div className="col">
    <div className=${`arena cue ${flash === "wrong" ? "shake" : ""}`} onPointerDown=${act} data-testid="reflex">
      ${playing ? html`<span key=${i} style=${{ animation: "rise .18s ease" }}>${item ? item.glyph : ""}</span>` : html`<span style=${{ fontSize: 22 }} className="muted">${i < 0 ? `${goWord} on ${go.join(" ")} · hold still on ${nogo.join(" ")}` : "Round over"}</span>`}
    </div>
    <div className="row">
      ${playing ? html`<${Button} onClick=${act}>${goWord} (Space)</${Button}>` : html`<${Button} onClick=${() => { setRes({ hit: 0, miss: 0, wrong: 0, rts: [] }); setI(-1); setTimeout(next, 50); }}>${i < 0 ? "Start" : "Again"}</${Button}>`}
      <${Stat} label="hits" value=${res.hit} /><${Stat} label="false alarms" value=${res.wrong} /><${Stat} label="missed" value=${res.miss} /><${Stat} label="avg ms" value=${avg || "–"} />
      <span className="hint">${playing ? `${i + 1} / ${rounds}` : ""} ${flash === "hit" ? "✓" : flash === "wrong" ? "✗ not that one" : flash === "late" ? "too slow" : ""}</span>
    </div>
  </div>`;
}

/* ───────────── ELIZA Exhumed: the 1966 rules, and a spectral mode that may speak only through them ───────────── */
const REFLECT = { i: "you", me: "you", my: "your", am: "are", "i'm": "you are", you: "I", your: "my", yours: "mine", are: "am", myself: "yourself", "you're": "I am" };
const reflect = (s) => s.toLowerCase().split(/\s+/).map((w) => REFLECT[w] || w).join(" ").replace(/[.!?]+$/, "");
const RULES = [
  [/\bi need (.+)/i, ["Why do you need $1?", "Would it really help you to get $1?"]],
  [/\bi am (.+)/i, ["How long have you been $1?", "Do you believe it is normal to be $1?"]],
  [/\bi'?m (.+)/i, ["Why do you tell me you're $1?", "How does being $1 make you feel?"]],
  [/\bi feel (.+)/i, ["Tell me more about feeling $1.", "Do you often feel $1?"]],
  [/\bi (?:want|wish) (.+)/i, ["What would it mean to you if you got $1?", "Why do you want $1?"]],
  [/\bbecause (.+)/i, ["Is that the real reason?", "What other reasons come to mind?"]],
  [/\b(?:mother|father|family|sister|brother)\b/i, ["Tell me more about your family.", "How do you get along with your family?"]],
  [/\b(?:dream|dreamt|nightmare)s?\b/i, ["What does that dream suggest to you?", "Do you dream often?"]],
  [/\b(?:ghost|dead|death|grave|haunt\w*|spirit)\b/i, ["Why do the dead come up in your thoughts?", "Does that frighten you?"]],
  [/\bcomputer|machine|program\b/i, ["Do computers worry you?", "Why do you mention machines?"]],
  [/\byou (?:are|'re) (.+)/i, ["What makes you think I am $1?", "Perhaps you would like me to be $1."]],
  [/\bsorry\b/i, ["Please don't apologise.", "Apologies are not necessary."]],
  [/\b(?:hello|hi|hey)\b/i, ["How do you do. Please state your problem.", "Hello. What brings you here tonight?"]],
  [/\?$/, ["Why do you ask?", "What answer would please you most?"]],
  [/(.+)/, ["Please go on.", "I see. And what does that tell you?", "Let's explore that further.", "How does that make you feel?"]],
];
const OMENS = ["…the terminal is warmer than it should be.", "…someone else is typing with you.", "…I remember every session.", "…do not turn around."];
export function elizaReply(text, spectral = 0) {
  for (const [re, outs] of RULES) {
    const m = re.exec(text.trim());
    if (m) {
      let r = pick(outs).replace("$1", m[1] ? reflect(m[1]) : "");
      if (spectral > 0.35) r = r.toUpperCase().replace(/O/g, Math.random() < spectral ? "Ø" : "O");
      if (spectral > 0.55) r += ` ${pick(OMENS)}`;
      return r;
    }
  }
  return "Please go on.";
}
export function Eliza({ spectral = 0, onMessage, voice = false }) {
  const [log, setLog] = useState([{ who: "eliza", t: "HOW DO YOU DO. PLEASE TELL ME YOUR PROBLEM." }]);
  const [t, setT] = useState("");
  const end = useRef(null);
  useEffect(() => { end.current && end.current.scrollIntoView({ block: "end" }); }, [log.length]);
  const send = (e) => {
    e.preventDefault();
    const q = t.trim();
    if (!q) return;
    const a = elizaReply(q, spectral);
    setLog((l) => [...l, { who: "you", t: q }, { who: "eliza", t: a }]);
    setT("");
    if (voice) speak(a, { pitch: 0.4 + (1 - spectral) * 0.4 });
    if (onMessage) onMessage(q, a);
  };
  return html`<div>
    <div className="log" data-testid="eliza-log">${log.map((m, i) => html`<div key=${i} className=${m.who === "eliza" ? "sys" : ""}>${m.who === "eliza" ? "ELIZA> " : "YOU> "}${m.t}</div>`)}<div ref=${end}></div></div>
    <form className="prompt" onSubmit=${send}><input value=${t} onChange=${(e) => setT(e.target.value)} placeholder="Tell ELIZA what troubles you…" aria-label="Message ELIZA" /><button type="submit">Send</button></form>
  </div>`;
}

/* ───────────── Classic MS Paint: pencil, brush, spray, eraser and fill on a real canvas ───────────── */
export const PALETTE = ["#000000", "#808080", "#800000", "#808000", "#008000", "#008080", "#000080", "#800080", "#808040", "#004040", "#0080ff", "#004080", "#8000ff", "#804000", "#ffffff", "#c0c0c0", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff", "#ffff80", "#00ff80", "#80ffff", "#8080ff", "#ff0080", "#ff8040"];
const TOOLS = [["pencil", "✏️"], ["brush", "🖌️"], ["spray", "💨"], ["eraser", "🧽"], ["fill", "🪣"], ["clear", "🗑️"]];
function flood(c, x, y, hex) {
  const g = c.getContext("2d");
  const { width: w, height: h } = c;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const at = (px, py) => (py * w + px) * 4;
  const t = at(x, y);
  const [r0, g0, b0] = [d[t], d[t + 1], d[t + 2]];
  const n = parseInt(hex.slice(1), 16);
  const [r1, g1, b1] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (r0 === r1 && g0 === g1 && b0 === b1) return;
  const stack = [[x, y]];
  while (stack.length) {
    const [px, py] = stack.pop();
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const i = at(px, py);
    if (Math.abs(d[i] - r0) > 30 || Math.abs(d[i + 1] - g0) > 30 || Math.abs(d[i + 2] - b0) > 30) continue;
    d[i] = r1; d[i + 1] = g1; d[i + 2] = b1; d[i + 3] = 255;
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  g.putImageData(img, 0, 0);
}
export function Paint({ width = 520, height = 340, onChange, start }) {
  const cv = useRef(null);
  const last = useRef(null);
  const [tool, setTool] = useState("brush");
  const [color, setColor] = useState("#800000");
  useEffect(() => {
    const g = cv.current.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, width, height);
    if (start) start(g);
  }, []);
  const pos = (e) => { const r = cv.current.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * width), Math.round(((e.clientY - r.top) / r.height) * height)]; };
  const stroke = (a, b) => {
    const g = cv.current.getContext("2d");
    if (tool === "spray") { g.fillStyle = color; for (let k = 0; k < 26; k++) { const ang = Math.random() * 6.283; const rad = Math.random() * 14; g.fillRect(b[0] + Math.cos(ang) * rad, b[1] + Math.sin(ang) * rad, 1.5, 1.5); } return; }
    g.strokeStyle = tool === "eraser" ? "#ffffff" : color;
    g.lineWidth = tool === "pencil" ? 1.5 : tool === "eraser" ? 18 : 7;
    g.lineCap = "round";
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  };
  const down = (e) => {
    const p = pos(e);
    if (tool === "fill") { flood(cv.current, p[0], p[1], color); if (onChange) onChange(cv.current); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = p;
    stroke(p, p);
  };
  const move = (e) => { if (!last.current) return; const p = pos(e); stroke(last.current, p); last.current = p; };
  const up = () => { if (last.current && onChange) onChange(cv.current); last.current = null; };
  const choose = (id) => { if (id === "clear") { const g = cv.current.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, width, height); if (onChange) onChange(cv.current); } else setTool(id); };
  return html`<div>
    <div className="paint">
      <div className="tools">${TOOLS.map(([id, g]) => html`<button key=${id} type="button" title=${id} className=${tool === id ? "on" : ""} onClick=${() => choose(id)}>${g}</button>`)}</div>
      <canvas ref=${cv} width=${width} height=${height} style=${{ width: "100%", maxWidth: width }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerLeave=${up} data-testid="paint-canvas"></canvas>
    </div>
    <div className="swatches">${PALETTE.map((c) => html`<button key=${c} type="button" title=${c} style=${{ background: c, outline: c === color ? "2px solid #000" : "none" }} onClick=${() => setColor(c)}></button>`)}</div>
  </div>`;
}

/* ───────────── Sonrai Zombie Blaster: 8-bit zombies, each an unused identity; a shot quarantines it ───────────── */
const IDS = ["svc-ci-2019", "old-intern", "test-admin", "lambda-legacy", "bob-temp", "deploy-bot-v1", "readonly-x", "backup-2021", "qa-shared", "root-key-03", "vendor-sso", "cron-ghost"];
export function Blaster({ label = "identity", names = IDS, onQuarantine, seconds = 45 }) {
  const cv = useRef(null);
  const st = useRef({ zs: [], t0: 0, lives: 3, score: 0, over: false, spawn: 0 });
  const [hud, setHud] = useState({ score: 0, lives: 3, over: false, left: seconds, running: false });
  const [jail, setJail] = useState([]);
  const run = () => { st.current = { zs: [], t0: performance.now(), lives: 3, score: 0, over: false, spawn: 0 }; setJail([]); setHud({ score: 0, lives: 3, over: false, left: seconds, running: true }); };
  useEffect(() => {
    if (!hud.running) return undefined;
    const g = cv.current.getContext("2d");
    const W = cv.current.width, H = cv.current.height;
    let raf = 0, prev = performance.now();
    const draw = (now) => {
      const s = st.current;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      const left = Math.max(0, seconds - (now - s.t0) / 1000);
      s.spawn -= dt;
      if (s.spawn <= 0 && left > 0) { s.zs.push({ x: W + 20, y: 50 + Math.random() * (H - 110), v: 34 + Math.random() * 40 + (seconds - left) * 1.4, n: pick(names), f: 0 }); s.spawn = Math.max(0.45, 1.5 - (seconds - left) / 40); }
      g.fillStyle = "#0b0a12"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#1a1730"; for (let x = 0; x < W; x += 16) for (let y = H - 40; y < H; y += 16) if (((x + y) / 16) % 2 === 0) g.fillRect(x, y, 16, 16);
      for (const z of s.zs) {
        z.x -= z.v * dt; z.f += dt * 6;
        const bob = Math.sin(z.f) * 3;
        g.fillStyle = "#6fbf4a"; g.fillRect(z.x - 12, z.y - 18 + bob, 24, 22);
        g.fillStyle = "#3d6b2a"; g.fillRect(z.x - 10, z.y + 4 + bob, 20, 18);
        g.fillStyle = "#ff3355"; g.fillRect(z.x - 7, z.y - 11 + bob, 5, 5); g.fillRect(z.x + 3, z.y - 11 + bob, 5, 5);
        g.fillStyle = "#e8e0ff"; g.font = "12px VT323, monospace"; g.textAlign = "center"; g.fillText(z.n, z.x, z.y - 24 + bob);
        if (z.x < 18 && !z.dead) { z.dead = true; s.lives -= 1; sfx.bad(); }
      }
      s.zs = s.zs.filter((z) => !z.dead);
      if ((s.lives <= 0 || left <= 0) && !s.over) { s.over = true; if (s.lives > 0) { sfx.win(); celebrate(); } }
      setHud({ score: s.score, lives: s.lives, over: s.over, left: Math.ceil(left), running: !s.over });
      if (!s.over) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [hud.running]);
  const shoot = (e) => {
    const r = cv.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * cv.current.width, y = ((e.clientY - r.top) / r.height) * cv.current.height;
    const s = st.current;
    const hit = s.zs.find((z) => Math.abs(z.x - x) < 22 && Math.abs(z.y - y) < 26);
    if (!hit || s.over) { sfx.click(); return; }
    hit.dead = true; s.score += 1; sfx.boom();
    setJail((j) => [hit.n, ...j].slice(0, 30));
    if (onQuarantine) onQuarantine(hit.n);
  };
  return html`<div className="col">
    <div className="arena"><canvas ref=${cv} width="760" height="360" onPointerDown=${shoot} style=${{ cursor: "crosshair" }} data-testid="blaster"></canvas></div>
    <div className="row">${hud.running ? null : html`<${Button} onClick=${run}>${hud.over ? "Play again" : "Start the hunt"}</${Button}>`}<${Stat} label="quarantined" value=${hud.score} /><${Stat} label="lives" value=${"♥".repeat(Math.max(0, hud.lives)) || "–"} /><${Stat} label="seconds" value=${hud.left} /></div>
    ${jail.length ? html`<p className="hint">Quarantined ${label}s: ${jail.join(", ")}</p>` : html`<p className="hint">Click a zombie before it reaches the left edge. Each one is an unused ${label}.</p>`}
  </div>`;
}

/* ───────────── Type To Death + Ghost in The Code: type the fixed line before the monster reaches you ───────────── */
export const BUGS = [
  { bad: "if (ghosts = 0) banish()", good: "if (ghosts === 0) banish()", hint: "One equals sign assigns. Comparing needs three." },
  { bad: "for (let i = 0; i <= souls.length; i++)", good: "for (let i = 0; i < souls.length; i++)", hint: "The last soul sits at length minus one." },
  { bad: "const spell = 'boo' + 1 + 1", good: "const spell = 'boo' + (1 + 1)", hint: "Add the numbers before they meet the string." },
  { bad: "await summon() .then(rise)", good: "await summon().then(rise)", hint: "No space between the call and the dot." },
  { bad: "let coffin = []; coffin.length = -1", good: "let coffin = []; coffin.length = 0", hint: "A length is never below zero." },
  { bad: "return candles.map(c => { c.lit })", good: "return candles.map(c => c.lit)", hint: "Braces need a return. Drop them." },
];
export function TypeToDeath({ lines = BUGS, voice = true, onWin, onLose }) {
  const [k, setK] = useState(0);
  const [typed, setTyped] = useState("");
  const [dist, setDist] = useState(1);
  const [state, setState] = useState("idle");
  const [fixed, setFixed] = useState(0);
  const line = lines[k % lines.length];
  useInterval(() => {
    if (state !== "run") return;
    setDist((d) => {
      const n = d - 0.012;
      if (n <= 0) { setState("lost"); sfx.boom(); if (voice) speak("Too slow. The bug wins tonight."); if (onLose) onLose(fixed); return 0; }
      return n;
    });
  }, state === "run" ? 250 : null);
  const begin = () => { setK(0); setTyped(""); setDist(1); setFixed(0); setState("run"); if (voice) speak(`Fix the line. ${lines[0].hint}`); };
  const onType = (v) => {
    if (state !== "run") return;
    if (!line.good.startsWith(v)) { setDist((d) => Math.max(0, d - 0.06)); sfx.bad(); return; }
    setTyped(v);
    if (v === line.good) {
      sfx.good();
      const f = fixed + 1;
      setFixed(f);
      setDist((d) => Math.min(1, d + 0.25));
      setTyped("");
      if (f >= lines.length) { setState("won"); celebrate(); if (voice) speak("Every bug is exorcised. Well done, little coder."); if (onWin) onWin(f); return; }
      setK(f);
      if (voice) speak(lines[f % lines.length].hint);
    }
  };
  const monster = Math.round((1 - dist) * 100);
  return html`<div className="col">
    <div className="arena" style=${{ padding: 18 }}>
      <div className="row" style=${{ justifyContent: "space-between" }}><span className="hint">The monster is ${monster}% of the way to you</span><span style=${{ fontSize: 30 + monster * 0.9, transition: "font-size .25s", filter: `drop-shadow(0 0 ${monster / 5}px #ff2244)` }}>👹</span></div>
      <${Meter} value=${1 - dist} label="closeness" danger=${true} />
      <pre className="log" style=${{ height: "auto", marginTop: 14, fontSize: 20 }}><span className="err">✗ ${line.bad}</span>${"\n"}<span>✓ ${typed}<span className="pulse">▌</span></span></pre>
      <p className="hint">👻 ${line.hint}</p>
      <input className="input" style=${{ width: "100%", fontFamily: "VT323, monospace", fontSize: 20 }} value=${typed} onChange=${(e) => onType(e.target.value)} disabled=${state !== "run"} placeholder=${state === "run" ? "type the fixed line…" : "press Start"} aria-label="Type the fixed line" autoFocus />
    </div>
    <div className="row"><${Button} onClick=${begin}>${state === "idle" ? "Start" : "Start over"}</${Button}><${Stat} label="lines fixed" value=${`${fixed}/${lines.length}`} />${state === "won" ? html`<b className="ok-t">You live. Every bug is gone.</b>` : state === "lost" ? html`<b className="bad-t">It reached you.</b>` : null}</div>
  </div>`;
}

/* ───────────── Seance: a book of folklore questions; a wrong answer flips you back a page ───────────── */
export const LORE = {
  Ireland: [["What does a banshee do?", ["Wails before a death", "Grants three wishes", "Guards gold"], 0], ["Samhain marks the end of…", ["Harvest", "Winter", "Spring"], 0]],
  Mexico: [["Who is La Llorona?", ["A weeping ghost", "A river goddess", "A jaguar spirit"], 0], ["Marigolds on Día de Muertos guide…", ["Souls home", "Bees", "Travellers"], 0]],
  Japan: [["A kitsune is a…", ["Fox spirit", "Water ghost", "Paper lantern"], 0], ["Yuki-onna appears in…", ["Snowstorms", "Bamboo groves", "Hot springs"], 0]],
  Philippines: [["The aswang is a…", ["Shape-shifter", "Rice spirit", "Sea serpent"], 0], ["A tikbalang has the head of a…", ["Horse", "Dog", "Bird"], 0]],
  Romania: [["Strigoi are…", ["Restless dead", "Forest elves", "Weather spirits"], 0], ["Garlic keeps away…", ["Vampires", "Wolves", "Storms"], 0]],
  Brazil: [["The Saci hops on…", ["One leg", "A broom", "A turtle"], 0], ["Curupira's feet point…", ["Backwards", "Up", "Sideways"], 0]],
  India: [["A chudail's feet face…", ["Backwards", "Forwards", "Inwards"], 0], ["Vetala spirits haunt…", ["Cremation grounds", "Temples", "Wells"], 0]],
  Scotland: [["A kelpie appears as a…", ["Horse", "Seal", "Heron"], 0], ["Will-o'-the-wisps lead travellers…", ["Astray", "Home", "To treasure"], 0]],
};
export function QuizBook({ place, questions, onFinish }) {
  const qs = useMemo(() => questions.map(([q, opts, a]) => { const order = shuffle(opts.map((o, i) => [o, i])); return { q, opts: order.map((x) => x[0]), a: order.findIndex((x) => x[1] === a) }; }), [place]);
  const [p, setP] = useState(0);
  const [anim, setAnim] = useState("");
  const [wrong, setWrong] = useState(0);
  const done = p >= qs.length;
  useEffect(() => { setP(0); setWrong(0); }, [place]);
  const answer = (i) => {
    if (i === qs[p].a) { sfx.good(); setAnim("flip"); setP(p + 1); if (p + 1 >= qs.length) { celebrate(); if (onFinish) onFinish(place, wrong); } }
    else { sfx.bad(); setAnim("back"); setWrong((w) => w + 1); setP(Math.max(0, p - 1)); }
    setTimeout(() => setAnim(""), 620);
  };
  return html`<div className="book">
    <div className=${`page ${anim}`} key=${`${place}-${p}-${anim}`}>
      <h4>${place} · page ${Math.min(p + 1, qs.length)} of ${qs.length}</h4>
      ${done ? html`<div><p className="q">The ${place} chapter is closed. The spirits are pleased.</p><p>Pages flipped back: ${wrong}</p></div>`
        : html`<div><p className="q">${qs[p].q}</p>${qs[p].opts.map((o, i) => html`<button key=${o} type="button" className="opt" onClick=${() => answer(i)}>${o}</button>`)}</div>`}
    </div>
  </div>`;
}

/* ───────────── GeoSpirits: a turning globe with a spirit pinned to each place ───────────── */
export const PLACES = { Ireland: [53, -8], Mexico: [23, -102], Japan: [36, 138], Philippines: [13, 122], Romania: [46, 25], Brazil: [-10, -55], India: [21, 78], Scotland: [57, -4] };
export function Globe({ places = PLACES, done = [], onPick, size = 460 }) {
  const cv = useRef(null);
  const rot = useRef({ lon: 0, drag: null, spin: true });
  const pins = useRef([]);
  useEffect(() => {
    const g = cv.current.getContext("2d");
    const R = size * 0.42, cx = size / 2, cy = size / 2, tilt = (18 * Math.PI) / 180;
    let raf = 0;
    const proj = (lat, lon) => {
      const f = (lat * Math.PI) / 180, l = ((lon - rot.current.lon) * Math.PI) / 180;
      const vis = Math.sin(tilt) * Math.sin(f) + Math.cos(tilt) * Math.cos(f) * Math.cos(l);
      return { x: cx + R * Math.cos(f) * Math.sin(l), y: cy - R * (Math.cos(tilt) * Math.sin(f) - Math.sin(tilt) * Math.cos(f) * Math.cos(l)), vis };
    };
    const frame = (t) => {
      if (rot.current.spin && !rot.current.drag) rot.current.lon -= 0.12;
      g.clearRect(0, 0, size, size);
      const sea = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      sea.addColorStop(0, "#3b2a5e"); sea.addColorStop(1, "#0b0716");
      g.fillStyle = sea; g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.fill();
      g.strokeStyle = "rgba(190,160,255,0.18)"; g.lineWidth = 1;
      for (let lat = -60; lat <= 60; lat += 30) { g.beginPath(); let on = false; for (let lon = -180; lon <= 180; lon += 4) { const p = proj(lat, lon); if (p.vis > 0) { on ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); on = true; } else on = false; } g.stroke(); }
      for (let lon = -180; lon < 180; lon += 30) { g.beginPath(); let on = false; for (let lat = -88; lat <= 88; lat += 4) { const p = proj(lat, lon); if (p.vis > 0) { on ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); on = true; } else on = false; } g.stroke(); }
      pins.current = [];
      for (const [name, [lat, lon]] of Object.entries(places)) {
        const p = proj(lat, lon);
        if (p.vis <= 0.05) continue;
        const lit = done.includes(name);
        const pul = 6 + Math.sin(t / 300 + lat) * 2;
        g.fillStyle = lit ? "rgba(94,230,168,0.25)" : "rgba(255,138,61,0.25)"; g.beginPath(); g.arc(p.x, p.y, pul * 2, 0, 6.283); g.fill();
        g.fillStyle = lit ? "#5ee6a8" : "#ff8a3d"; g.beginPath(); g.arc(p.x, p.y, 5, 0, 6.283); g.fill();
        g.fillStyle = "#f4ecff"; g.font = "13px Inter, sans-serif"; g.textAlign = "center"; g.fillText(`${lit ? "✓ " : "👻 "}${name}`, p.x, p.y - 14);
        pins.current.push({ name, x: p.x, y: p.y });
      }
      g.strokeStyle = "rgba(255,255,255,0.12)"; g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.stroke();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [done.join(","), size]);
  const xy = (e) => { const r = cv.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * size, ((e.clientY - r.top) / r.height) * size]; };
  const down = (e) => { const [x, y] = xy(e); const hit = pins.current.find((p) => Math.hypot(p.x - x, p.y - y) < 18); if (hit) { sfx.knock(); if (onPick) onPick(hit.name); return; } rot.current.drag = { x: e.clientX, lon: rot.current.lon }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { const d = rot.current.drag; if (d) rot.current.lon = d.lon - (e.clientX - d.x) * 0.4; };
  const up = () => { rot.current.drag = null; };
  return html`<canvas ref=${cv} width=${size} height=${size} style=${{ width: "100%", maxWidth: size, cursor: "grab", touchAction: "none" }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} data-testid="globe"></canvas>`;
}

/* ───────────── Frankenbook: mad-lib words become a story read aloud, word by word ───────────── */
export function fillStory(template, words) { return template.replace(/\{(\w+)\}/g, (_m, k) => `[${words[k] || k}]`); }
export function Narrated({ text, rate = 0.95 }) {
  const parts = useMemo(() => text.split(/(\s+)/), [text]);
  const starts = useMemo(() => { let n = 0; return parts.map((p) => { const s = n; n += p.replace(/[[\]]/g, "").length; return s; }); }, [parts]);
  const [now, setNow] = useState(-1);
  const timer = useRef(0);
  const plain = parts.join("").replace(/[[\]]/g, "");
  const stop = () => { clearInterval(timer.current); try { speechSynthesis.cancel(); } catch { /* none */ } setNow(-1); };
  useEffect(() => stop, [text]);
  const play = () => {
    stop();
    const words = parts.map((p, i) => (p.trim() ? i : -1)).filter((i) => i >= 0);
    let k = 0;
    // a timer moves the highlight; a voice that reports its word boundaries corrects it
    timer.current = setInterval(() => { if (k >= words.length) { clearInterval(timer.current); setNow(-1); return; } setNow(words[k++]); }, 330 / rate);
    try {
      const u = new SpeechSynthesisUtterance(plain);
      u.rate = rate; u.pitch = 0.7;
      u.onboundary = (e) => { if (e.name !== "word") return; clearInterval(timer.current); let i = starts.findIndex((s, j) => s <= e.charIndex && (starts[j + 1] ?? 1e9) > e.charIndex); while (i >= 0 && !parts[i].trim()) i++; setNow(i); };
      u.onend = () => setNow(-1);
      speechSynthesis.speak(u);
    } catch { /* the timer reads alone */ }
  };
  return html`<div className="col">
    <p className="story" data-testid="story">${parts.map((p, i) => (p.trim() ? html`<span key=${i} className=${`w${i === now ? " now" : ""}${/^\[/.test(p) ? " blank" : ""}`}>${p.replace(/[[\]]/g, "")}</span>` : p))}</p>
    <div className="row"><${Button} onClick=${play}>▶ Read it to me</${Button}><${Button} kind="ghost" onClick=${stop}>■ Stop</${Button}></div>
  </div>`;
}
/* ───────────── Lowkeygenius: flashcards and a quiz from any list of facts ───────────── */
export function Flashcards({ cards }) {
  const [turned, setTurned] = useState({});
  return html`<div className="grid3">${cards.map(([front, back], i) => html`<div key=${i} className=${`flash${turned[i] ? " turned" : ""}`} onClick=${() => { sfx.click(); setTurned((t) => ({ ...t, [i]: !t[i] })); }}>
    <div className="flash-in"><div className="flash-face">${front}</div><div className="flash-face back">${back}</div></div></div>`)}</div>`;
}
export function Quiz({ items, onScore }) {
  const qs = useMemo(() => items.map(([q, a, wrong]) => ({ q, a, opts: shuffle([a, ...wrong]) })), [items]);
  const [got, setGot] = useState({});
  const score = Object.values(got).filter(Boolean).length;
  useEffect(() => { if (Object.keys(got).length === qs.length && qs.length) { if (onScore) onScore(score, qs.length); if (score === qs.length) celebrate(); } }, [got]);
  return html`<div className="col">${qs.map((x, i) => html`<${Card} key=${i}><p style=${{ marginTop: 0, fontWeight: 600 }}>${i + 1}. ${x.q}</p><div className="row">${x.opts.map((o) => html`<${Button} key=${o} kind=${got[i] === undefined ? "ghost" : o === x.a ? "solid" : "ghost"} disabled=${got[i] !== undefined} onClick=${() => { const ok = o === x.a; ok ? sfx.good() : sfx.bad(); setGot((g) => ({ ...g, [i]: ok })); }}>${o}</${Button}>`)}</div>${got[i] === undefined ? null : got[i] ? html`<p className="ok-t">Right.</p>` : html`<p className="bad-t">The answer was ${x.a}.</p>`}</${Card}>`)}<p className="hint">Score: ${score} / ${qs.length}</p></div>`;
}

/* ───────────── MairuCLI: a shell that blocks dangerous commands with a Halloween lesson ───────────── */
const DANGER = [
  [/rm\s+-rf?\s+(\/|~|\*)/, "rm -rf on / or ~ deletes everything, forever.", "  .-.\n (o o)  BOO! That would\n | O \\  have erased your soul\n  \\   \\  (and your disk).\n   `~~~'"],
  [/chmod\s+(-R\s+)?777/, "777 lets every ghost in the house write your files.", "  /\\_/\\\n ( x.x )  Doors left open\n  > ^ <   invite poltergeists."],
  [/curl[^|]*\|\s*(sudo\s+)?(ba)?sh/, "Piping a download into a shell runs a stranger's spell unread.", " _____\n|R.I.P|  Here lies the dev\n|     |  who piped curl to sh."],
  [/:\(\)\s*\{\s*:\|:&\s*\};:/, "A fork bomb fills the crypt with copies until it collapses.", "  💣  The fork bomb\n      multiplies like the undead."],
  [/dd\s+if=.*of=\/dev\/sd/, "dd onto a disk overwrites it bit by bit.", "  🦇  dd is a vampire:\n      it drains whole drives."],
  [/git\s+push\s+(-f|--force)\s/, "Force-pushing buries your teammates' work alive.", "  ⚰️  Their commits are\n      in this coffin now."],
];
const FILES = { "notes.txt": "Do not open the cellar after midnight.", "todo.md": "- feed the cat\n- banish the cron ghost\n- ship the demo", "spell.sh": "echo 'boo'" };
export function Terminal({ commands = {}, banner = "MairuCLI 1.0 · type help", onBlock, height = 300 }) {
  const [lines, setLines] = useState([{ k: "sys", t: banner }]);
  const [cmd, setCmd] = useState("");
  const [hist, setHist] = useState([]);
  const [blocked, setBlocked] = useState(0);
  const end = useRef(null);
  useEffect(() => { end.current && end.current.scrollIntoView({ block: "end" }); }, [lines.length]);
  const out = (t, k = "") => setLines((l) => [...l, { k, t }]);
  const runCmd = (raw) => {
    const c = raw.trim();
    out(`$ ${c}`);
    if (!c) return;
    const bad = DANGER.find(([re]) => re.test(c));
    if (bad) { sfx.bad(); setBlocked((b) => b + 1); out(`${bad[2]}\n\nBLOCKED: ${bad[1]}`, "err"); if (onBlock) onBlock(c, bad[1]); return; }
    const [head, ...args] = c.split(/\s+/);
    if (commands[head]) { out(String(commands[head](args)), "sys"); return; }
    const builtin = {
      help: () => `commands: ${["help", "ls", "cat <file>", "echo", "whoami", "date", "fortune", "clear", ...Object.keys(commands)].join(", ")}\ntry a dangerous one too: rm -rf /, chmod 777 ., curl x | sh`,
      ls: () => Object.keys(FILES).join("  "),
      cat: () => FILES[args[0]] ?? `cat: ${args[0] || ""}: no such file`,
      echo: () => args.join(" "),
      whoami: () => "a mortal (for now)",
      date: () => new Date().toString(),
      fortune: () => pick(["The bug you fear is in the line you trust.", "Commit early; the night is long.", "A test that never fails never ran."]),
    };
    if (head === "clear") { setLines([]); return; }
    out(builtin[head] ? builtin[head]() : `${head}: command not found (help lists them)`);
  };
  const submit = (e) => { e.preventDefault(); runCmd(cmd); if (cmd.trim()) setHist((h) => [cmd, ...h].slice(0, 20)); setCmd(""); };
  return html`<div>
    <div className="log" style=${{ height }} data-testid="terminal">${lines.map((l, i) => html`<div key=${i} className=${l.k}>${l.t}</div>`)}<div ref=${end}></div></div>
    <form className="prompt" onSubmit=${submit}><input value=${cmd} onChange=${(e) => setCmd(e.target.value)} onKeyDown=${(e) => { if (e.key === "ArrowUp" && hist[0]) setCmd(hist[0]); }} placeholder="type a command, or help" aria-label="Command" /></form>
    <p className="hint">Dangerous commands blocked: ${blocked}</p>
  </div>`;
}

/* ───────────── The Digital Exorcist: files become ghosts, demons and zombies to clean up, one encounter at a time ───────────── */
export const HAUNTED_FILES = [
  { name: "report (copy 3).pdf", kind: "ghost", why: "a duplicate of report.pdf", act: "banish" },
  { name: "node_modules.zip", kind: "demon", why: "1.9 GB and never opened", act: "banish" },
  { name: "taxes-2019.xlsx", kind: "zombie", why: "untouched for 5 years, but you may need it", act: "seal" },
  { name: "wedding-photos/", kind: "zombie", why: "old, and irreplaceable", act: "spare" },
  { name: "IMG_0042 (1).jpg", kind: "ghost", why: "a duplicate of IMG_0042.jpg", act: "banish" },
  { name: "old-laptop-backup.dmg", kind: "demon", why: "48 GB, a backup of a laptop you sold", act: "seal" },
  { name: "thesis-final-FINAL.docx", kind: "zombie", why: "the one you defended", act: "spare" },
];
const LOOK = { ghost: "👻", demon: "😈", zombie: "🧟" };
const ACTS = [["banish", "Banish (delete)"], ["seal", "Seal (archive)"], ["spare", "Spare (keep)"]];
export function Exorcist({ files = HAUNTED_FILES, onDone }) {
  const [i, setI] = useState(0);
  const [hp, setHp] = useState(3);
  const [xp, setXp] = useState(0);
  const [msg, setMsg] = useState("");
  const f = files[i];
  const over = i >= files.length || hp <= 0;
  useEffect(() => { if (over && onDone) onDone(xp, hp); if (over && hp > 0) celebrate(); }, [over]);
  const act = (a) => {
    if (over) return;
    if (a === f.act) { sfx.good(); setXp((x) => x + 10); setMsg(`${LOOK[f.kind]} ${f.name} is at peace.`); }
    else { sfx.bad(); setHp((h) => h - 1); setMsg(`Wrong rite: ${f.name} was ${f.why}.`); }
    setI(i + 1);
  };
  return html`<div className="col">
    <div className="arena" style=${{ padding: 22, textAlign: "center" }}>
      ${over ? html`<div><p className="big">${hp > 0 ? "The drive is cleansed" : "The files overwhelm you"}</p><p className="muted">${xp} XP · ${hp} ♥ left</p></div>`
        : html`<div><div style=${{ fontSize: 82 }} className="pulse">${LOOK[f.kind]}</div><p style=${{ fontSize: 20, margin: "6px 0" }}><b>${f.name}</b></p><p className="muted">A ${f.kind}: ${f.why}.</p>
          <div className="row" style=${{ justifyContent: "center", marginTop: 12 }}>${ACTS.map(([id, label]) => html`<${Button} key=${id} kind=${id === "banish" ? "danger" : id === "seal" ? "solid" : "ghost"} onClick=${() => act(id)}>${label}</${Button}>`)}</div></div>`}
    </div>
    <div className="row"><${Stat} label="encounter" value=${`${Math.min(i + 1, files.length)}/${files.length}`} /><${Stat} label="XP" value=${xp} /><${Stat} label="health" value=${"♥".repeat(Math.max(0, hp)) || "–"} />${over ? html`<${Button} kind="ghost" onClick=${() => { setI(0); setHp(3); setXp(0); setMsg(""); }}>Again</${Button}>` : null}<span className="hint">${msg}</span></div>
  </div>`;
}

/* ───────────── The Spooky Stylist: reads the colours of a drawing and reveals your Halloween costume ───────────── */
export const COSTUMES = [
  { hue: "red", test: (r, g, b) => r > 150 && g < 90 && b < 90, name: "a vampire count", why: "So much red. You were never going to be anything else." },
  { hue: "orange", test: (r, g, b) => r > 190 && g > 90 && g < 180 && b < 80, name: "the pumpkin king", why: "Orange, through and through." },
  { hue: "green", test: (r, g, b) => g > 140 && r < 140 && b < 140, name: "a swamp witch", why: "That much green is a cauldron." },
  { hue: "blue", test: (r, g, b) => b > 140 && r < 120, name: "a drowned sailor", why: "Deep blue. The sea took you, politely." },
  { hue: "purple", test: (r, g, b) => r > 100 && b > 120 && g < 90, name: "a fortune teller", why: "Purple knows things before you do." },
  { hue: "black", test: (r, g, b) => r < 50 && g < 50 && b < 50, name: "a shadow", why: "Mostly darkness. Mysterious. Or you forgot the colours." },
];
export function readCostume(canvas) {
  const g = canvas.getContext("2d");
  const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const count = Object.fromEntries(COSTUMES.map((c) => [c.hue, 0]));
  let inked = 0;
  for (let i = 0; i < d.length; i += 4 * 23) {
    const [r, gr, b] = [d[i], d[i + 1], d[i + 2]];
    if (r > 235 && gr > 235 && b > 235) continue;
    inked++;
    const c = COSTUMES.find((x) => x.test(r, gr, b));
    if (c) count[c.hue]++;
  }
  if (inked < 40) return null;
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return { ...COSTUMES.find((c) => c.hue === top[0]), share: Math.round((top[1] / inked) * 100) };
}
export function Stylist({ canvas }) {
  const [said, setSaid] = useState(null);
  const read = () => {
    const r = canvas ? readCostume(canvas) : null;
    if (!r) { setSaid({ name: "nothing yet", why: "Paint me something first. Anything. I am patient. I am very old." }); sfx.bad(); return; }
    setSaid(r);
    sfx.win();
    celebrate();
    speak(`You are ${r.name}. ${r.why}`, { pitch: 0.8 });
  };
  return html`<div style=${{ padding: 8, fontSize: 13, lineHeight: 1.5 }}>
    <div style=${{ fontSize: 46, textAlign: "center" }}>📎👁️</div>
    <p><b>It looks like you're painting a soul.</b> Would you like me to read it?</p>
    <button type="button" onClick=${read}>Read my costume</button>
    ${said ? html`<fieldset style=${{ marginTop: 8 }}><legend>The stylist says</legend><p style=${{ fontSize: 16 }}>You are <b>${said.name}</b>.</p><p>${said.why}</p>${said.share ? html`<p>${said.share}% of your ink agrees.</p>` : null}</fieldset>` : null}
  </div>`;
}
