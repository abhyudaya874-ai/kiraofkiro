import { describe, expect, it } from "vitest";
import { fromDraft, readDraft } from "./blueprint";
import { scaffold } from "./scaffold";
import { checkModule, fixJsxHabits, importsOf, isFatal, jsxBracesLeft, lintNote, lintWeb, missingImports, pageOf, syntaxError, withoutComments } from "./web-lint";

const b = fromDraft(readDraft(JSON.stringify({
  title: "Lantern Hall", pitch: "A haunted drawing game.", features: ["Draw shapes", "Walk the hall"], tasks: ["Screen 1: draw", "Screen 2: walk"], style: "Dark and candlelit",
  screens: [{ title: "Sketch", shows: "Draw a shape", picture: "A sketch board on a desk" }, { title: "Hall", shows: "Walk the hall", picture: "A long dark hallway" }],
}))!, { id: "x", kind: "chat", request: "r", imageNotes: [], at: 0 });
const project = scaffold(b, { recipes: ["camera"] }).files;
const at = (f: string) => `lantern-hall/${f}`;
const lint = (f: string, code: string) => lintWeb(at(f), code, project);

describe("the checks a written file gets", () => {
  it("say nothing about a screen written the kit's way", () => {
    expect(lint("screens/s1.js", `import { useState } from "react";
import { motion } from "motion/react";
import { html, Panel } from "@app/ui.js";
import { useHands } from "@app/parts/camera.js";
// an example in a comment is not code: return (<div />)
export default function Sketch({ go }) {
  const [n, setN] = useState(0);
  return html\`<\${motion.section} className="p-8" style=\${{ color: "var(--accent)" }} onClick=\${() => setN(n + 1)}><\${Panel}>\${n}</\${Panel}></\${motion.section}>\`;
}`)).toEqual([]);
  });

  it("find JSX, which needs a compiler", () => {
    expect(lint("screens/s1.js", 'export default function A() {\n  return (\n    <div className="x">hi</div>\n  );\n}')[0]).toMatch(/^this is JSX/);
    expect(lint("parts/x.js", "export const B = () => <Card />;")[0]).toMatch(/^this is JSX/);
  });

  it("find imports a browser cannot resolve, and a second React", () => {
    expect(lint("screens/s1.js", 'import { motion } from "framer-motion";\nexport default function A() { return null; }')).toEqual([expect.stringMatching(/^"framer-motion" is not in the import map of lantern-hall\/index\.html/)]);
    expect(lint("screens/s1.js", 'import { Card } from "./card";\nexport default function A() { return null; }')).toEqual(['import "./card" has no file name ending: a browser needs "./card.js"']);
    expect(lint("screens/s1.js", 'import React from "https://esm.sh/react@18";\nexport default function A() { return null; }')[0]).toMatch(/second copy of React/);
    // a folder with no import map at all
    expect(lintWeb("loose/app.js", 'import React from "react";', {})[0]).toMatch(/^bare imports \(react\) need an import map/);
  });

  it("find React written the old way: a style string, lower-case events, ReactDOM.render, require", () => {
    expect(lint("parts/a.js", 'import { html } from "@app/ui.js";\nexport const A = () => html`<div style="color:red">x</div>`;')).toEqual(['React needs style as an object: style=${{ color: "var(--accent)" }}, not style="..."']);
    expect(lint("parts/a.js", 'import { html } from "@app/ui.js";\nexport const A = (f) => html`<button onclick=${f}>x</button>`;')[0]).toMatch(/camelCase/);
    expect(lint("app.js", 'import ReactDOM from "react-dom";\nReactDOM.render(1, document.body);')).toEqual(['ReactDOM.render is gone in React 19: import { createRoot } from "react-dom/client"; createRoot(el).render(...)']);
    expect(lint("parts/a.js", 'const x = require("lodash");')[0]).toMatch(/^require/);
  });

  it("find what makes it look unfinished: placeholder pictures, lorem ipsum, no styles, http", () => {
    expect(lint("screens/s1.js", 'import { html } from "@app/ui.js";\nexport default function A() { return html`<img src="https://via.placeholder.com/300x200" />`; }')[0]).toMatch(/placeholder image service/);
    expect(lintWeb("p/index.html", "<!doctype html><html><head><title>x</title></head><body>Lorem ipsum dolor</body></html>")).toEqual([
      "lorem ipsum is on the page: write real content in the app's own voice",
      'the page has no viewport meta: add <meta name="viewport" content="width=device-width, initial-scale=1">',
      "the page loads no styles at all, so it shows browser defaults: keep THE KIT's head (Tailwind, the fonts, style.css)",
    ]);
    expect(lintWeb("p/index.html", '<meta name="viewport"><style></style><img src="http://example.com/a.png"><svg xmlns="http://www.w3.org/2000/svg"></svg>')).toEqual(["an http:// address will be blocked on the https preview: use https://"]);
    expect(lintWeb("p/style.css", "@tailwind base;\n.card { @apply p-4; }")[0]).toMatch(/^@tailwind and @apply need the Tailwind CLI/);
    expect(lintWeb("p/index.html", '<meta name="viewport"><style></style><script type="text/babel">x</script>')[0]).toMatch(/in-browser Babel/);
  });

  it("rewrite the JSX habits models bring into htm, only in an htm template's own text", () => {
    // seen 2026-12-03: style={{ ... }} in htm became a string and React threw error #62; {/* comments */} were printed on a rental grid
    const jsx = 'import { html } from "@app/ui.js";\nexport default function A({ go }) {\n  const n = 3;\n  return html`<div style={{ width: "56%" }} onClick={() => go(2)}>{/* the grid */}<p>{n}</p><${B} items=${[1, 2].map((x) => html`<i key={x}>${x}</i>`)} /></div>`;\n}\n';
    const f = fixJsxHabits(jsx);
    expect(f.code).toContain('<div style=${{ width: "56%" }} onClick=${() => go(2)}>');
    expect(f.code).toContain("<p>${n}</p>");
    expect(f.code).not.toContain("{/*");
    // a template inside ${...} is fixed too, and the JavaScript around the templates is untouched
    expect(f.code).toContain("html`<i key=${x}>${x}</i>`");
    expect(f.code).toContain("const n = 3;");
    expect(f.fixed).toBe(5);
    expect(jsxBracesLeft(jsx)).toBe(true);
    expect(jsxBracesLeft(f.code)).toBe(false);
    expect(syntaxError(f.code)).toBeNull();
    // code written the kit's way comes back as it was
    const good = 'import { html } from "@app/ui.js";\nexport default function A() { const s = { a: 1 }; return html`<p style=${{ color: "red" }}>${s.a}</p>`; }\n';
    expect(fixJsxHabits(good)).toEqual({ code: good, fixed: 0 });
    expect(lint("screens/s1.js", jsx).some((p) => p.startsWith("attr={...} is JSX"))).toBe(true);
    expect(isFatal("attr={...} is JSX inside an htm template, and React gets it as a string")).toBe(true);
  });

  it("catch a module that would not load, so it is never written", () => {
    expect(syntaxError('import { html } from "@app/ui.js";\nexport default function A() { return html`<p>x</p>`;\n')).toMatch(/Unexpected/);
    expect(syntaxError("export default function A() { return <div>x</div>; }")).toMatch(/Unexpected token/);
    expect(syntaxError('import {\n  useState\n} from "react";\nconst x = await fetch("/x");\nconst a = 1;\nexport { a };\nexport default function B() { return useState(0); }')).toBeNull();
    expect(checkModule("lantern-hall/screens/s1.js", 'export default function A() { return html`<p>x</p>`', project)[0]).toMatch(/^syntax error: /);
  });

  it("find a project file a module imports that is not there, from the page's folder or its own", () => {
    // seen 2026-12-03 in a Battle: four screens imported parts the project did not have, and none of them loaded
    expect(lint("screens/s1.js", 'import { celebrate } from "@app/parts/celebrate.js";\nimport { html } from "@app/ui.js";\nexport default function A() { return html`<p>x</p>`; }')).toEqual(['"@app/parts/celebrate.js" is not in the project: import only its own files (ui.js, store.js) and the parts it lists']);
    expect(lint("screens/s1.js", 'import { useHands } from "../parts/camera.js";\nimport { cx } from "./nope.js";\nexport default function A() { return null; }')).toEqual(['"./nope.js" is not in the project: import only its own files (ui.js, store.js) and the parts it lists']);
    expect(isFatal('"@app/parts/celebrate.js" is not in the project: import only its own files')).toBe(true);
    expect(missingImports("loose/a.js", 'import x from "@app/x.js";', {})).toEqual([]);
  });

  it("keep a screen the default export app.js imports", () => {
    expect(lint("screens/s2.js", 'import { html } from "@app/ui.js";\nexport function Hall() { return html`<p>x</p>`; }')).toEqual(["app.js imports each screen as its default export: keep export default function <Name>({ go }) { ... }"]);
  });

  it("are read from the code, not its comments, and given back as one note", () => {
    expect(withoutComments('a(); // b()\n/* c() */ d("http://x");')).toBe('a(); \n d("http://x");');
    expect(importsOf('import a from "x";\nimport { b } from "./y.js";\nconst c = import("z");\nexport * from "w";\n// import q from "no"')).toEqual(["x", "./y.js", "z", "w"]);
    expect(pageOf("lantern-hall/screens/s1.js", project)).toBe("lantern-hall/index.html");
    expect(lintNote([])).toBe("");
    expect(lintNote(["one", "two"])).toBe("\nCHECKS on that file (fix them in your next write):\n- one\n- two");
    expect(lintWeb("notes.md", "lorem ipsum")).toEqual([]);
  });
});
