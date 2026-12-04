import { Card, Meter, Shell, Stat, html, mount, useLocal, useState } from "../_kit/kit.js";
import { Flashcards, Globe, LORE, PLACES, QuizBook } from "../_kit/parts.js";

// Seance's folklore books on GeoSpirits' globe, with Spooky Study Buddy's XP and badges and Lowkeygenius's flashcards: travel, pass each
// country's chapter (fewer pages flipped back earns more XP), then revise every answer on cards.
const BADGES = [[1, "🧳 First journey"], [3, "🗺️ Wanderer"], [5, "🔮 Seer"], [8, "👑 Keeper of all lore"]];
function Travel() {
  const [place, setPlace] = useState(null);
  const [passed, setPassed] = useLocal("passed", {});
  const done = Object.keys(passed);
  const xp = Object.values(passed).reduce((a, b) => a + b, 0);
  const finish = (p, wrong) => setPassed((x) => ({ ...x, [p]: Math.max(x[p] || 0, 50 - wrong * 10) }));
  return html`<div className="grid2" style=${{ alignItems: "start" }}>
    <${Card} title="Choose a destination"><${Globe} done=${done} onPick=${setPlace} size=${420} /></${Card}>
    <div className="col">
      <div className="row"><${Stat} label="XP" value=${xp} /><${Stat} label="chapters" value=${`${done.length}/${Object.keys(PLACES).length}`} /><${Stat} label="level" value=${1 + Math.floor(xp / 100)} /></div>
      <${Meter} value=${(xp % 100) / 100} label="to the next level" />
      ${place ? html`<${QuizBook} place=${place} questions=${LORE[place]} onFinish=${finish} />` : html`<${Card}><p className="lead">Pick a spirit on the globe to open its chapter.</p></${Card}>`}
    </div>
  </div>`;
}
function Badges() {
  const [passed] = useLocal("passed", {});
  const n = Object.keys(passed).length;
  return html`<div className="grid3">${BADGES.map(([k, b]) => html`<${Card} key=${b}><div style=${{ fontSize: 50, opacity: n >= k ? 1 : 0.25 }}>${b.split(" ")[0]}</div><b>${b.slice(b.indexOf(" ") + 1)}</b><p className="hint">${n >= k ? "earned" : `pass ${k} chapter${k > 1 ? "s" : ""}`}</p></${Card}>`)}</div>`;
}
function Revise() {
  const cards = Object.entries(LORE).flatMap(([p, qs]) => qs.map(([q, opts, a]) => [`${p}: ${q}`, opts[a]]));
  return html`<div className="col"><p className="lead">Every question in the atlas, as a card. Click to turn.</p><${Flashcards} cards=${cards} /></div>`;
}
mount(() => html`<${Shell} screens=${[{ id: "travel", label: "🌍 Travel", render: () => html`<${Travel} />` }, { id: "badges", label: "🏅 Badges", render: () => html`<${Badges} />` }, { id: "revise", label: "🃏 Revise", render: () => html`<${Revise} />` }]} />`);
