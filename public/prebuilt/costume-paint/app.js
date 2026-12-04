import { Desktop, html, mount, useState } from "../_kit/kit.js";
import { Paint, Stylist } from "../_kit/parts.js";

// Classic MS Paint, pixel for pixel, joined with The Spooky Stylist: the stylist (a Clippy with opinions) reads the colours you painted and
// reveals the Halloween costume they say you are.
function App() {
  const [canvas, setCanvas] = useState(null);
  const apps = [
    { id: "paint", icon: "🎨", title: "untitled - Paint", w: 640, render: () => html`<${Paint} width=${560} height=${340} onChange=${setCanvas} start=${(g) => { g.fillStyle = "#ff8040"; g.beginPath(); g.arc(280, 190, 70, 0, 6.283); g.fill(); g.fillStyle = "#000"; g.fillRect(250, 165, 16, 16); g.fillRect(296, 165, 16, 16); g.fillRect(256, 214, 50, 10); }} />` },
    { id: "stylist", icon: "📎", title: "The Spooky Stylist", w: 300, render: () => html`<${Stylist} canvas=${canvas || document.querySelector("[data-testid=paint-canvas]")} />` },
  ];
  return html`<${Desktop} apps=${apps} startOpen=${["paint", "stylist"]} wall="#3a6ea5" />`;
}
mount(() => html`<div className="app fullh" style=${{ background: "#3a6ea5" }}><${App} /></div>`);
