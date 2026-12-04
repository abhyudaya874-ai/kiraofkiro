import { Button, Card, Meter, Shell, Stat, html, mount, sfx, useLocal, useState } from "../_kit/kit.js";
import { Terminal, pick } from "../_kit/parts.js";

// Grim Repo's graveyard (old files crumble, open issues rise), SpecterFlow's haunted kanban, Poltergeist QA's chaos run that clicks and
// floods everything on the page and scores how it held up, and MairuCLI's shell that blocks dangerous commands. One repo, four views.
const FILES = [["README.md", 2], ["src/coffin.ts", 40], ["src/legacy/cron.js", 900], ["tests/old.spec.js", 620], ["docs/setup.md", 180], ["scripts/deploy.sh", 365], ["src/ghost.tsx", 9], ["package.json", 5]];
const START = { todo: ["Exorcise the flaky test", "Upgrade the crypt to Node 22"], doing: ["Raise the dead links"], done: ["Bury the v1 API"] };
function Graveyard() {
  return html`<div className="grid3">${FILES.map(([f, days]) => { const age = Math.min(1, days / 900); return html`<${Card} key=${f}><div style=${{ fontSize: 46, filter: `grayscale(${age}) blur(${age * 0.6}px)`, transform: `rotate(${(age - 0.4) * 10}deg)` }}>🪦</div><b style=${{ wordBreak: "break-all" }}>${f}</b><p className="hint">last touched ${days} day${days === 1 ? "" : "s"} ago</p><${Meter} value=${age} label="crumbling" danger=${age > 0.6} /></${Card}>`; })}</div>`;
}
function Kanban() {
  const [cols, setCols] = useLocal("kanban", START);
  const [t, setT] = useState("");
  const move = (from, i, to) => { sfx.click(); const c = { ...cols, [from]: cols[from].filter((_x, j) => j !== i), [to]: [...cols[to], cols[from][i]] }; setCols(c); if (to === "done") sfx.good(); };
  const names = { todo: "⚰️ Buried (to do)", doing: "🕯️ Haunting (doing)", done: "👻 Released (done)" };
  return html`<div className="col">
    <form className="row" onSubmit=${(e) => { e.preventDefault(); if (t.trim()) { setCols({ ...cols, todo: [...cols.todo, t.trim()] }); setT(""); } }}><input className="input" value=${t} onChange=${(e) => setT(e.target.value)} placeholder="A new task to bury…" aria-label="New task" /><${Button} type="submit">Bury it</${Button}></form>
    <div className="grid3">${Object.keys(names).map((k, ci, all) => html`<${Card} key=${k} title=${names[k]}>${cols[k].map((x, i) => html`<div key=${x + i} className="card" style=${{ padding: 10, marginBottom: 8 }}><p style=${{ margin: "0 0 8px" }}>${x}</p><div className="row">${ci > 0 ? html`<${Button} kind="ghost" onClick=${() => move(k, i, all[ci - 1])}>←</${Button}>` : null}${ci < 2 ? html`<${Button} kind="ghost" onClick=${() => move(k, i, all[ci + 1])}>→</${Button}>` : null}</div></div>`)}</${Card}>`)}</div>
  </div>`;
}
function Poltergeist() {
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const unleash = async () => {
    setBusy(true);
    let clicks = 0, errors = 0;
    const on = () => { errors++; };
    window.addEventListener("error", on);
    for (let k = 0; k < 40; k++) {
      const els = [...document.querySelectorAll(".stage button:not([data-chaos]), .stage input")];
      const el = pick(els);
      if (!el) break;
      if (el.tagName === "INPUT") { el.value = pick(["'; DROP TABLE souls;--", "💀".repeat(40), "", "<script>"]); el.dispatchEvent(new Event("input", { bubbles: true })); }
      else { el.click(); clicks++; }
      await new Promise((r) => setTimeout(r, 35));
    }
    window.removeEventListener("error", on);
    setRes({ clicks, errors, score: Math.max(0, 100 - errors * 20) });
    setBusy(false);
  };
  return html`<div className="col"><${Card} title="Summon the poltergeist"><p className="lead">It clicks every button and floods every box on this screen, 40 times, and counts the errors the page throws.</p><${Button} data-chaos="1" disabled=${busy} onClick=${unleash}>${busy ? "Haunting…" : "Unleash chaos"}</${Button}>${res ? html`<div className="row" style=${{ marginTop: 12 }}><${Stat} label="clicks" value=${res.clicks} /><${Stat} label="errors" value=${res.errors} /><${Stat} label="stability" value=${`${res.score}%`} /></div>` : null}</${Card}><${Kanban} /></div>`;
}
const repoCmds = { graves: () => FILES.map(([f, d]) => `${d > 300 ? "🪦" : "🌱"} ${f} (${d}d)`).join("\n"), issues: () => "#13 the cron ghost runs at 3:33\n#21 tests rise from the dead after merge", haunt: () => "the poltergeist is in the Chaos tab" };
mount(() => html`<${Shell} screens=${[{ id: "graves", label: "🪦 Graveyard", render: () => html`<${Graveyard} />` }, { id: "board", label: "🕯️ Kanban", render: () => html`<${Kanban} />` }, { id: "chaos", label: "👻 Chaos QA", render: () => html`<${Poltergeist} />` }, { id: "shell", label: "⌨ Shell", render: () => html`<${Card} title="MairuCLI"><${Terminal} commands=${repoCmds} banner="MairuCLI · try graves, issues, help, or rm -rf /" /></${Card}>` }]} />`);
