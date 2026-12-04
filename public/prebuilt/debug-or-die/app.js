import { Card, Shell, Stat, html, mount, useLocal } from "../_kit/kit.js";
import { BUGS, TypeToDeath } from "../_kit/parts.js";

// Type To Death's monster, which comes closer with every mistake, joined with Ghost in The Code's talking ghost tutor: the ghost reads you a
// bug and a hint, and you must type the fixed line before the monster reaches you. Wins earn badges.
const BADGES = [[1, "🕯️ First light"], [3, "🦴 Bug bones"], [6, "👻 Ghost whisperer"]];
function Game() {
  const [best, setBest] = useLocal("best", 0);
  const [runs, setRuns] = useLocal("runs", 0);
  const end = (n) => { setRuns((r) => r + 1); setBest((b) => Math.max(b, n)); };
  return html`<div className="grid2" style=${{ alignItems: "start", gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)" }}>
    <${Card} title="Fix the line"><${TypeToDeath} lines=${BUGS} onWin=${end} onLose=${end} /></${Card}>
    <div className="col">
      <${Card} title="Your record"><div className="row"><${Stat} label="best run" value=${`${best}/${BUGS.length}`} /><${Stat} label="runs" value=${runs} /></div></${Card}>
      <${Card} title="Badges">${BADGES.map(([n, b]) => html`<p key=${b} style=${{ margin: "6px 0", opacity: best >= n ? 1 : 0.35 }}>${b} <span className="hint">fix ${n} in one run</span></p>`)}</${Card}>
      <${Card} title="How it works"><p className="hint">The ghost speaks each hint aloud (turn your sound on). Only the exact fixed line counts. A wrong key costs you distance, a fixed line wins some back.</p></${Card}>
    </div>
  </div>`;
}
mount(() => html`<${Shell}><${Game} /></${Shell}>`);
