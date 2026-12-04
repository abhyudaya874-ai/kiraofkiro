import { Card, Shell, html, mount, useLocal, useState } from "../_kit/kit.js";
import { Globe, LORE, PLACES, QuizBook } from "../_kit/parts.js";

// GeoSpirits' globe with a page pinned to real places, joined with Seance's page-flipping folklore books: each pin opens its country's
// chapter, and a wrong answer flips you back a page.
function Atlas() {
  const [place, setPlace] = useState(null);
  const [done, setDone] = useLocal("done", []);
  return html`<div className="grid2" style=${{ alignItems: "start" }}>
    <${Card} title="The spirit globe">
      <${Globe} done=${done} onPick=${setPlace} />
      <p className="hint">Drag to turn it. Click a spirit to open its chapter. ${done.length} of ${Object.keys(PLACES).length} chapters closed.</p>
    </${Card}>
    <div className="col">
      ${place ? html`<${QuizBook} place=${place} questions=${LORE[place]} onFinish=${(p) => setDone((d) => [...new Set([...d, p])])} />`
        : html`<${Card} title="How to read the atlas"><p className="big">Choose a spirit</p><p className="lead">Every country keeps its own book of folklore. Answer its questions to close the chapter. A wrong answer and the spirit flips the page back.</p></${Card}>`}
      ${done.length === Object.keys(PLACES).length ? html`<${Card} title="Complete"><p className="ok-t big">Every spirit is at rest.</p></${Card}>` : null}
    </div>
  </div>`;
}
mount(() => html`<${Shell}><${Atlas} /></${Shell}>`);
