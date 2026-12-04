import { Button, Card, Flashlight, Shell, celebrate, html, mount, sfx, useLocal, useState } from "../_kit/kit.js";
import { Reflex } from "../_kit/parts.js";

// SpookBnB's rental site, whose dark mode is a haunted cabin, joined with Impulse Kit's Go/No-Go engine: each reflex trial won in the dark
// earns one of the four fragments of the escape room.
const STAYS = [
  { name: "Hollow Pines Cabin", price: 129, img: "🌲", note: "Lakeside, sleeps 4, wood stove" },
  { name: "The Lantern House", price: 164, img: "🏮", note: "Old lighthouse keeper's cottage" },
  { name: "Raven Hill A-Frame", price: 98, img: "🐦‍⬛", note: "Hot tub under the stars" },
];
const TRIALS = [
  { go: ["👻"], nogo: ["🧳", "🛏️"], word: "Banish", piece: "🗝️ a rusted key" },
  { go: ["🕯️"], nogo: ["💡", "🔦"], word: "Snuff", piece: "📜 a torn map" },
  { go: ["🦇"], nogo: ["🐦", "🦋"], word: "Swat", piece: "🔢 the number 6" },
  { go: ["🕷️"], nogo: ["🐞", "🐝"], word: "Squash", piece: "🚪 the cellar door" },
];
function Day({ go }) {
  return html`<div className="col">
    <p className="big" style=${{ fontFamily: "Inter", fontWeight: 700 }}>Cabins for quiet weekends</p>
    <p className="lead">Hand-picked stays in the woods. Book with one tap. Whatever you do, do not switch on dark mode after 9 pm.</p>
    <div className="grid3">${STAYS.map((s) => html`<${Card} key=${s.name}><div style=${{ fontSize: 64 }}>${s.img}</div><h3 style=${{ margin: "6px 0" }}>${s.name}</h3><p className="muted">${s.note}</p><div className="row"><b>$${s.price}</b><span className="muted">/ night</span><${Button} kind="ghost" onClick=${() => go("night")}>Book</${Button}></div></${Card}>`)}</div>
  </div>`;
}
function Night() {
  const [won, setWon] = useLocal("pieces", []);
  const [t, setT] = useState(null);
  const next = TRIALS.findIndex((_x, i) => !won.includes(i));
  const done = (i) => (r) => { if (r.acc >= 0.7) { sfx.win(); const w = [...new Set([...won, i])]; setWon(w); if (w.length === TRIALS.length) celebrate(); } setT(null); };
  return html`<div className="col" style=${{ position: "relative", zIndex: 60 }}>
    <${Flashlight} radius=${t === null ? 190 : 420} />
    <p className="big">The cabin is awake</p>
    <p className="lead">Search the dark with your light. Win a trial (70% right or better) to take a fragment. Four fragments open the cellar.</p>
    <div className="row">${TRIALS.map((x, i) => html`<${Button} key=${i} kind=${won.includes(i) ? "ghost" : "solid"} onClick=${() => setT(i)}>${won.includes(i) ? `✓ ${x.piece}` : `Trial ${i + 1}: ${x.word} ${x.go[0]}`}</${Button}>`)}</div>
    ${t !== null ? html`<${Card} title=${`Trial ${t + 1}: ${TRIALS[t].word} only ${TRIALS[t].go.join(" ")}`}><${Reflex} key=${t} go=${TRIALS[t].go} nogo=${TRIALS[t].nogo} goWord=${TRIALS[t].word} rounds=${12} onDone=${done(t)} /></${Card}>` : null}
    ${won.length === TRIALS.length ? html`<${Card} title="Escaped"><p className="big ok-t">The cellar door creaks open.</p><p>You keep the key, the map, the six and the door. Check-out is at dawn.</p><${Button} kind="ghost" onClick=${() => setWon([])}>Haunt me again</${Button}></${Card}>` : html`<p className="hint">Fragments: ${won.length} / 4 ${next >= 0 ? `· next: trial ${next + 1}` : ""}</p>`}
  </div>`;
}
mount(() => html`<${Shell} screens=${[{ id: "day", label: "🌞 Light mode", render: (go) => html`<${Day} go=${go} />` }, { id: "night", label: "🌙 Dark mode", render: () => html`<${Night} />` }]} />`);
