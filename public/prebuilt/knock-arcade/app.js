import { Button, Card, Shell, Stat, html, mount, sfx, useEffect, useLocal, useState } from "../_kit/kit.js";
import { Blaster, Exorcist, Reflex, pick } from "../_kit/parts.js";

// Haunted House Party's door (knock three times to enter a random room) opens on the other three winners: Impulse Kit's reflex trial,
// Sonrai Zombie Blaster's hunt for unused accounts, and The Digital Exorcist's rites for your files. Each room cleared lights a candle.
const ROOMS = {
  reflex: { name: "The Twitching Parlour", icon: "⚡", render: (win) => html`<${Reflex} go=${["👻", "💀"]} nogo=${["🧸", "🍬"]} goWord="Banish" rounds=${14} onDone=${(r) => win(r.acc >= 0.75)} />` },
  zombies: { name: "The Account Crypt", icon: "🧟", render: () => null },
  exorcism: { name: "The File Chapel", icon: "🕯️", render: (win) => html`<${Exorcist} onDone=${(xp, hp) => win(hp > 0)} />` },
};
function Door() {
  const [knocks, setKnocks] = useState(0);
  const [room, setRoom] = useState(null);
  const [lit, setLit] = useLocal("candles", []);
  const [zomb, setZomb] = useState(0);
  const knock = () => {
    sfx.knock();
    const k = knocks + 1;
    setKnocks(k);
    if (k >= 3) { setTimeout(() => { sfx.boom(); setRoom(pick(Object.keys(ROOMS))); setKnocks(0); }, 450); }
  };
  const win = (id) => (ok) => { if (ok) { sfx.win(); setLit((l) => [...new Set([...l, id])]); } };
  useEffect(() => { if (zomb === 10) win("zombies")(true); }, [zomb]);
  if (room) {
    const r = ROOMS[room];
    const content = room === "zombies"
      ? html`<div><${Blaster} seconds=${30} label="account" onQuarantine=${() => setZomb((z) => z + 1)} /><p className="hint">Quarantine 10 zombie accounts to clear the room.</p></div>`
      : r.render(win(room));
    return html`<div className="col"><div className="row"><${Button} kind="ghost" onClick=${() => { setRoom(null); setZomb(0); }}>← Back to the door</${Button}><h2 style=${{ margin: 0 }}>${r.icon} ${r.name}</h2>${room === "zombies" ? html`<span className="hint">${zomb}/10 quarantined</span>` : null}</div><${Card}>${content}</${Card}></div>`;
  }
  return html`<div className="col" style=${{ alignItems: "center", textAlign: "center" }}>
    <p className="big">Knock three times</p>
    <p className="lead">Behind the door is a different room each time. Clear all three rooms to light the three candles.</p>
    <button type="button" onClick=${knock} data-nav="door" aria-label="Knock on the door" style=${{ width: 220, height: 320, borderRadius: "110px 110px 8px 8px", border: "6px solid #3b1d10", background: "linear-gradient(#5b2d16, #2b140a)", boxShadow: "0 0 60px color-mix(in srgb, var(--accent) 40%, transparent)", fontSize: 54, transform: knocks ? `rotate(${knocks % 2 ? -1.5 : 1.5}deg)` : "none", transition: "transform .1s" }}>🚪</button>
    <p className="hint">${["", "Knock…", "Knock, knock…"][knocks] || "The door is waiting."}</p>
    <div className="row" style=${{ justifyContent: "center" }}>${Object.entries(ROOMS).map(([id, r]) => html`<${Stat} key=${id} label=${r.name} value=${lit.includes(id) ? "🕯️" : "·"} />`)}</div>
    ${lit.length === 3 ? html`<p className="ok-t big">The house lets you go.</p>` : null}
  </div>`;
}
mount(() => html`<${Shell}><${Door} /></${Shell}>`);
