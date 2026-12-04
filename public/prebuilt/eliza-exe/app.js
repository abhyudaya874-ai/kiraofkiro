import { Desktop, html, mount, sfx, useLocal } from "../_kit/kit.js";
import { Eliza } from "../_kit/parts.js";

// ELIZA Exhumed's 1966 rules on NecroOS's slowly possessed Windows 95: every message you send possesses the machine a little more, and the
// more it is possessed the more ELIZA speaks in her spectral voice (still only through her own rules).
function App() {
  const [msgs, setMsgs] = useLocal("messages", 0);
  const possession = Math.min(1, msgs / 10);
  const apps = [
    { id: "eliza", icon: "🧠", title: "ELIZA.EXE", w: 520, render: ({ possession: p }) => html`<${Eliza} spectral=${p} voice=${p > 0.5} onMessage=${() => { setMsgs((m) => m + 1); if (Math.random() < possession) sfx.bad(); }} />` },
    { id: "readme", icon: "📄", title: "README.TXT", w: 360, render: ({ possession: p }) => html`<div style=${{ padding: 8, fontSize: 13, lineHeight: 1.5 }}><p><b>ELIZA (1966)</b> answers by pattern rules alone.</p><p>This machine was found in a basement in 1997. Do not talk to her for too long.</p><p>Possession: <b>${Math.round(p * 100)}%</b></p>${p > 0.5 ? html`<p style=${{ color: "#a00" }}>SHE IS TYPING BACK</p>` : null}<button type="button" onClick=${() => setMsgs(0)}>Exorcise (reset)</button></div>` },
    { id: "bin", icon: "🗑️", title: "Recycle Bin", w: 300, render: ({ possession: p }) => html`<div style=${{ padding: 8, fontSize: 13 }}>${p > 0.3 ? html`<ul><li>your_secrets.txt</li><li>do_not_open.exe</li><li>${"ELIZA_".repeat(Math.ceil(p * 4))}</li></ul>` : html`<p>The bin is empty.</p>`}</div>` },
  ];
  return html`<${Desktop} apps=${apps} possession=${possession} startOpen=${["eliza", "readme"]} wall="#008080" />`;
}
mount(() => html`<div className="app fullh" style=${{ background: "#008080" }}><${App} /></div>`);
