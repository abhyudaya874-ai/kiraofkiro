import { Desktop, html, mount, sfx, useLocal, useState } from "../_kit/kit.js";
import { Eliza, Exorcist, Paint, Stylist, Terminal } from "../_kit/parts.js";

// Six winners on one possessed desktop: NecroOS's Windows 95 that is slowly taken over, ELIZA Exhumed in a window, Classic MS Paint with
// The Spooky Stylist reading your drawing, MairuCLI's shell that blocks dangerous commands, and The Digital Exorcist for the files. Every
// conversation with ELIZA and every dangerous command possesses the machine further; each exorcism won pushes it back.
function App() {
  const [evil, setEvil] = useLocal("evil", 0);
  const [canvas, setCanvas] = useState(null);
  const p = Math.max(0, Math.min(1, evil / 12));
  const apps = [
    { id: "eliza", icon: "🧠", title: "ELIZA.EXE", w: 480, render: ({ possession }) => html`<${Eliza} spectral=${possession} voice=${possession > 0.6} onMessage=${() => setEvil((e) => e + 1)} />` },
    { id: "paint", icon: "🎨", title: "Paint", w: 620, render: () => html`<${Paint} width=${540} height=${300} onChange=${setCanvas} />` },
    { id: "stylist", icon: "📎", title: "Spooky Stylist", w: 290, render: () => html`<${Stylist} canvas=${canvas || document.querySelector("[data-testid=paint-canvas]")} />` },
    { id: "cli", icon: "⌨️", title: "MairuCLI", w: 520, render: () => html`<${Terminal} height=${240} banner="MairuCLI · possession grows with every dangerous command" onBlock=${() => { setEvil((e) => e + 2); sfx.bad(); }} commands=${{ possession: () => `${Math.round(p * 100)}%`, pray: () => { setEvil((e) => Math.max(0, e - 1)); return "a little light returns"; } }} />` },
    { id: "exorcist", icon: "✝️", title: "Exorcist", w: 460, render: () => html`<${Exorcist} onDone=${(xp, hp) => { if (hp > 0) setEvil((e) => Math.max(0, e - 6)); }} />` },
    { id: "about", icon: "💾", title: "About NecroOS", w: 330, render: ({ possession }) => html`<div style=${{ padding: 8, fontSize: 13, lineHeight: 1.5 }}><p><b>NecroOS 6</b>, a hybrid of six Kiroween winners.</p><p>Possession: <b>${Math.round(possession * 100)}%</b></p><div className="progress-indicator segmented" style=${{ width: "100%" }}><span className="progress-indicator-bar" style=${{ width: `${possession * 100}%` }}></span></div><p>Talking to ELIZA and dangerous commands feed it. Winning the Exorcist (or <i>pray</i> in the shell) starves it.</p><button type="button" onClick=${() => setEvil(0)}>Reinstall Windows</button></div>` },
  ];
  return html`<${Desktop} apps=${apps} possession=${p} startOpen=${["about", "eliza"]} wall="#008080" />`;
}
mount(() => html`<div className="app fullh" style=${{ background: "#008080" }}><${App} /></div>`);
