import { Button, Card, Shell, celebrate, html, mount, sfx, useEffect, useLocal, useState } from "../_kit/kit.js";
import { BUGS, Blaster, Exorcist, LORE, QuizBook, Reflex, TypeToDeath } from "../_kit/parts.js";

// Six winners as one carnival. Haunted House Party's doors (knock three times) open on five booths: Impulse Kit's reflex trial, Sonrai
// Zombie Blaster's shooting gallery, Type To Death's typing duel, Seance's fortune book, and The Digital Exorcist's chapel. Win a ticket at
// every booth and the carnival lets your soul go.
const BOOTHS = [
  { id: "reflex", icon: "🎯", name: "Twitch Booth", rule: "75% right in the reflex trial" },
  { id: "gallery", icon: "🧟", name: "Shooting Gallery", rule: "quarantine 8 zombies" },
  { id: "typing", icon: "⌨️", name: "Typing Duel", rule: "fix 3 lines before the monster arrives" },
  { id: "fortune", icon: "🔮", name: "Fortune Book", rule: "close the chapter" },
  { id: "chapel", icon: "🕯️", name: "File Chapel", rule: "finish with health left" },
];
function Booth({ id, win }) {
  const [shots, setShots] = useState(0);
  useEffect(() => { if (shots >= 8) win(); }, [shots]);
  if (id === "reflex") return html`<${Reflex} go=${["🎈", "🎃"]} nogo=${["🤡", "🍭"]} goWord="Pop" rounds=${14} onDone=${(r) => { if (r.acc >= 0.75) win(); }} />`;
  if (id === "gallery") return html`<div><${Blaster} seconds=${35} label="soul" onQuarantine=${() => setShots((s) => s + 1)} /><p className="hint">${shots}/8</p></div>`;
  if (id === "typing") return html`<${TypeToDeath} lines=${BUGS.slice(0, 3)} voice=${false} onWin=${win} />`;
  if (id === "fortune") return html`<${QuizBook} place="Romania" questions=${[...LORE.Romania, ...LORE.Scotland]} onFinish=${win} />`;
  return html`<${Exorcist} onDone=${(xp, hp) => { if (hp > 0) win(); }} />`;
}
function Carnival() {
  const [tickets, setTickets] = useLocal("tickets", []);
  const [door, setDoor] = useState(null);
  const [knocks, setKnocks] = useState({});
  const knock = (id) => {
    sfx.knock();
    const k = (knocks[id] || 0) + 1;
    setKnocks({ ...knocks, [id]: k });
    if (k >= 3) setTimeout(() => { sfx.boom(); setDoor(id); setKnocks({}); }, 350);
  };
  const win = (id) => () => { if (tickets.includes(id)) return; sfx.win(); const t = [...tickets, id]; setTickets(t); if (t.length === BOOTHS.length) celebrate(); };
  if (door) {
    const b = BOOTHS.find((x) => x.id === door);
    return html`<div className="col"><div className="row"><${Button} kind="ghost" onClick=${() => setDoor(null)}>← Back to the midway</${Button}><h2 style=${{ margin: 0 }}>${b.icon} ${b.name}</h2><span className="hint">Ticket: ${b.rule}${tickets.includes(b.id) ? " · 🎟️ won" : ""}</span></div><${Card}><${Booth} id=${door} win=${win(door)} /></${Card}></div>`;
  }
  return html`<div className="col">
    <p className="big">Welcome to the Carnival of Souls</p>
    <p className="lead">Knock three times on a booth's door to enter. Win its ticket. Five tickets buy your soul back.</p>
    <div className="grid3">${BOOTHS.map((b) => html`<${Card} key=${b.id}><button type="button" data-nav=${b.id} onClick=${() => knock(b.id)} aria-label=${`Knock on ${b.name}`} style=${{ width: "100%", height: 150, borderRadius: "70px 70px 10px 10px", border: "4px solid #3b1d10", background: tickets.includes(b.id) ? "linear-gradient(#2d5b3a, #10301a)" : "linear-gradient(#5b2d16, #2b140a)", fontSize: 52, transform: knocks[b.id] ? `rotate(${knocks[b.id] % 2 ? -2 : 2}deg)` : "none" }}>${tickets.includes(b.id) ? "🎟️" : b.icon}</button><h3 style=${{ margin: "10px 0 4px" }}>${b.name}</h3><p className="hint">${knocks[b.id] ? "knock ".repeat(knocks[b.id]) : b.rule}</p></${Card}>`)}</div>
    <p className="hint">Tickets: ${tickets.length} / ${BOOTHS.length}</p>
    ${tickets.length === BOOTHS.length ? html`<${Card}><p className="big ok-t">Your soul is free.</p><${Button} kind="ghost" onClick=${() => setTickets([])}>Stay another night</${Button}></${Card}>` : null}
  </div>`;
}
mount(() => html`<${Shell}><${Carnival} /></${Shell}>`);
