import { resolves } from "./kit";

/**
 * What is wrong with a web file a builder just wrote, found by reading it, before any browser opens it: the mistakes that break a React app
 * with no build step (JSX, a bare import the import map cannot resolve, a relative import without ".js", a style string, an old React API)
 * and the ones that make it look unfinished (placeholder image services, lorem ipsum, a page with no styling). The builder gets the list in
 * the write's result, so it fixes them in its next step. Pure: no clock, no network; `files` is the project as written so far.
 */
export const MAX_PROBLEMS = 6;

const PLACEHOLDER = /\b(?:via\.placeholder\.com|placehold\.(?:co|it)|placekitten\.com|picsum\.photos|dummyimage\.com|lorempixel\.com|fakeimg\.pl|loremflickr\.com|placeimg\.com|source\.unsplash\.com)\b/i;
/** JSX: a tag right after return, an arrow or render(...), outside a template. htm is html`<div>`: "return html`" never matches. */
const JSX = /(?:\breturn|=>|\brender\()\s*\(?\s*<(?:[A-Za-z][\w.]*[\s/>]|>)/;
const IMPORTS = /\bimport\s+(?:[\w*{}\s,]+?\s+from\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)|\bexport\s+(?:\*|\{[^}]*\})\s+from\s+["']([^"']+)["']/g;

/** Pure. Code with its comments taken out, so an example in a comment is not taken for code. Strings are kept. */
export function withoutComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

/** Pure. The import map of an HTML page, or null when it has none (or it is not JSON). */
export function importMapIn(html: string): { imports: Record<string, string> } | null {
  const m = /<script\s+type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!m) return null;
  try {
    const j = JSON.parse(m[1]) as { imports?: Record<string, string> };
    return j && typeof j.imports === "object" ? { imports: j.imports } : null;
  } catch {
    return null;
  }
}

/** Pure. The page a file belongs to: the nearest index.html at or above its folder. */
export function pageOf(path: string, files: Readonly<Record<string, string>>): string | null {
  const parts = path.split("/").slice(0, -1);
  for (let i = parts.length; i >= 0; i--) {
    const key = [...parts.slice(0, i), "index.html"].join("/");
    if (key in files) return key;
  }
  return null;
}

/** Pure. The module specifiers a JavaScript file (or an HTML page's module scripts) imports. */
export function importsOf(code: string): string[] {
  return [...withoutComments(code).matchAll(IMPORTS)].map((m) => m[1] ?? m[2] ?? m[3]).filter(Boolean);
}

const bare = (spec: string) => !/^(?:\.{1,2}\/|\/|https?:|data:|blob:|@app\/)/.test(spec);

/** Pure. A path with its "." and ".." segments resolved ("a/b/../c.js" -> "a/c.js"). */
const normalize = (p: string): string => {
  const out: string[] = [];
  for (const seg of p.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return out.join("/");
};

/**
 * Pure. The project files a module imports that do not exist: "@app/..." from its page's folder, "./" and "../" from its own. A missing
 * file stops the module from loading. Seen 2026-12-03 in a Battle: screens imported "@app/parts/celebrate.js", which the project did
 * not have, and four of five screens showed their error panel. Unknown when the module has no page (nothing to look in).
 */
export function missingImports(path: string, code: string, files: Readonly<Record<string, string>>): string[] {
  const page = pageOf(path, files);
  if (!page) return [];
  const root = page.slice(0, page.lastIndexOf("/") + 1);
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  return importsOf(code).filter((s) => {
    const clean = s.split("?")[0];
    // one with no file ending is reported by its own check ("needs .js")
    if (!/\.[a-z0-9]+$/i.test(clean)) return false;
    const target = clean.startsWith("@app/") ? normalize(root + clean.slice(5)) : /^\.\.?\//.test(clean) ? normalize(dir + clean) : null;
    return target !== null && !(target in files);
  });
}

/** Pure. The problems in one written file, each one line saying what to do, at most MAX_PROBLEMS. Empty when it looks right. */
export function lintWeb(path: string, content: string, files: Readonly<Record<string, string>> = {}): string[] {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? "";
  if (!["html", "htm", "js", "mjs", "css"].includes(ext)) return [];
  const out: string[] = [];
  const add = (s: string) => { if (!out.includes(s)) out.push(s); };
  const html = ext === "html" || ext === "htm";
  // the code a browser runs: a JS file, or an HTML page's inline module scripts
  const code = html ? [...content.matchAll(/<script\b[^>]*type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n") : ext === "css" ? "" : content;
  const live = withoutComments(code);

  if (PLACEHOLDER.test(content)) add("a placeholder image service is used: draw the art (inline SVG, CSS shapes, canvas, emoji) or use Openverse pictures with their credit");
  if (/\blorem ipsum\b/i.test(content)) add("lorem ipsum is on the page: write real content in the app's own voice");
  if (/\bhttp:\/\/(?!localhost|127\.0\.0\.1)[a-z0-9.-]+\//i.test(content.replace(/xmlns(?::\w+)?=["']http:\/\/[^"']+["']/g, ""))) add("an http:// address will be blocked on the https preview: use https://");

  if (html) {
    if (!/<meta[^>]+name=["']viewport["']/i.test(content)) add('the page has no viewport meta: add <meta name="viewport" content="width=device-width, initial-scale=1">');
    if (!/<style\b|rel=["']stylesheet["']|@tailwindcss\/browser/i.test(content)) add("the page loads no styles at all, so it shows browser defaults: keep THE KIT's head (Tailwind, the fonts, style.css)");
    if (/\btype=["']text\/babel["']|babel(?:\.min)?\.js|@babel\/standalone/i.test(content)) add("in-browser Babel is slow and breaks here: write the components with htm (html`<div>...</div>`) as plain modules");
    if (/\breact(?:-dom)?\.(?:development|production\.min)\.js|unpkg\.com\/react(?:-dom)?@/i.test(content)) add("React is loaded as an old UMD script: use THE KIT's import map (import React by its bare name, from esm.sh)");
  }

  if (ext === "css" && /@tailwind\s+(?:base|components|utilities)|@apply\b/.test(content)) add("@tailwind and @apply need the Tailwind CLI, which is not used here: put Tailwind classes on the elements, and plain CSS in style.css");

  if (code) {
    if (!html && JSX.test(live)) add("this is JSX, which needs a compiler: write it with htm, return html`<div className=\"...\">${x}</div>` and html`<${Card} title=${t} />`");
    if (/\brequire\(\s*["']/.test(live) || /\bmodule\.exports\b/.test(live)) add("require and module.exports do not run in a browser: use import and export");
    if (/\bReactDOM\.render\(/.test(live)) add("ReactDOM.render is gone in React 19: import { createRoot } from \"react-dom/client\"; createRoot(el).render(...)");
    if (!html && jsxBracesLeft(live)) add("attr={...} is JSX inside an htm template, and React gets it as a string: write attr=${...} (style=${{ width: \"50%\" }}, onClick=${() => go(2)})");
    if (/\bhtml`[\s\S]*?\bstyle="[^"$]*"/.test(live)) add('React needs style as an object: style=${{ color: "var(--accent)" }}, not style="..."');
    if (/\bhtml`[\s\S]*?\son[a-z]+=\$\{/.test(live)) add("React events are camelCase: onClick=${...}, onPointerMove=${...}; onclick= is ignored");
    const specs = importsOf(code);
    for (const s of specs) {
      if (/^https?:\/\/[^/]*\/(?:react|react-dom)@/i.test(s) || /^https:\/\/esm\.sh\/(?:react|react-dom)(?:@|\/|$)/i.test(s)) add(`${s} is a second copy of React: import "react" and "react-dom/client" by their bare names (the import map has them)`);
      if (/^\.{1,2}\//.test(s) && !/\.[a-z0-9]+$/i.test(s.split("?")[0])) add(`import "${s}" has no file name ending: a browser needs "${s}.js"`);
    }
    const page = html ? path : pageOf(path, files);
    const map = page ? importMapIn(page === path ? content : files[page]) : null;
    if (!html) {
      const absent = missingImports(path, code, files);
      if (absent.length) add(`${absent.map((s) => `"${s}"`).join(", ")} ${absent.length === 1 ? "is" : "are"} not in the project: import only its own files (ui.js, store.js) and the parts it lists`);
    }
    const missing = specs.filter((s) => bare(s) && !(map && resolves(map, s)));
    if (missing.length) add(map ? `${missing.map((s) => `"${s}"`).join(", ")} ${missing.length === 1 ? "is" : "are"} not in the import map of ${page}: use one of the kit's names, or add a line for it there (https://esm.sh/<package>@<version>?external=react,react-dom)` : `bare imports (${missing.slice(0, 3).join(", ")}) need an import map, and ${page ?? "this folder"} has none: copy THE KIT's index.html head`);
    if (/(^|\/)screens\/s\d+\.js$/.test(path) && !/\bexport\s+default\b/.test(live)) add("app.js imports each screen as its default export: keep export default function <Name>({ go }) { ... }");
  }
  return out.slice(0, MAX_PROBLEMS);
}

/** Pure. The problems as text after a write's result, or "" when there are none. */
export const lintNote = (problems: readonly string[]): string => (problems.length ? `\nCHECKS on that file (fix them in your next write):\n${problems.map((p) => `- ${p}`).join("\n")}` : "");

/* ───────────────────────── JSX habits inside htm templates ───────────────────────── */

const skipString = (code: string, i: number, q: string): number => {
  let j = i + 1;
  while (j < code.length && code[j] !== q) j += code[j] === "\\" ? 2 : 1;
  return j + 1;
};

interface Part { end: number; text: string; fixed: number }

/** The static text of an htm template with JSX habits turned into htm: attr={x} is attr=${x}, {/* comments *\/} go, {name} children are ${name}. */
function fixSegment(seg: string): { text: string; fixed: number } {
  let fixed = 0;
  const text = seg
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, () => (fixed++, ""))
    .replace(/(\s[A-Za-z_][\w:.-]*)=\{/g, (_m, name: string) => (fixed++, `${name}=\${`))
    .replace(/(>|^)(\s*)\{([A-Za-z_$][\w$.]*(?:\(\))?)\}/g, (_m, open: string, sp: string, expr: string) => (fixed++, `${open}${sp}\${${expr}}`));
  return { text, fixed };
}

/** A template from just after its opening backtick to just after its closing one; `fix` for an htm template's own text. */
function readTemplate(code: string, start: number, fix: boolean): Part {
  let i = start;
  let seg = "";
  let text = "";
  let fixed = 0;
  const flush = () => {
    const f = fix ? fixSegment(seg) : { text: seg, fixed: 0 };
    text += f.text;
    fixed += f.fixed;
    seg = "";
  };
  while (i < code.length) {
    const c = code[i];
    if (c === "\\") { seg += code.slice(i, i + 2); i += 2; continue; }
    if (c === "`") { flush(); return { end: i + 1, text: `${text}\``, fixed }; }
    if (c === "$" && code[i + 1] === "{") {
      flush();
      const e = readExpr(code, i + 2);
      text += `\${${e.text}}`;
      fixed += e.fixed;
      i = e.end;
      continue;
    }
    seg += c;
    i++;
  }
  flush();
  return { end: code.length, text, fixed };
}

/** A ${...} expression from just after its "${" to just after its closing brace, with the htm templates inside it fixed too. */
function readExpr(code: string, start: number): Part {
  let depth = 0;
  let i = start;
  let text = "";
  let fixed = 0;
  while (i < code.length) {
    const c = code[i];
    if (c === "'" || c === '"') { const j = skipString(code, i, c); text += code.slice(i, j); i = j; continue; }
    if (c === "`") {
      const t = readTemplate(code, i + 1, /\bhtml\s*$/.test(text));
      text += `\`${t.text}`;
      fixed += t.fixed;
      i = t.end;
      continue;
    }
    if (c === "{") depth++;
    if (c === "}") {
      if (depth === 0) return { end: i + 1, text, fixed };
      depth--;
    }
    text += c;
    i++;
  }
  return { end: code.length, text, fixed };
}

/**
 * Pure. The JSX habits a model brings into htm templates, written in htm's own syntax, so they cannot break the screen: attr={x} becomes
 * attr=${x} (htm passes {x} as a string: React throws on style="{...}", seen 2026-12-03 as "Minified React error #62", and onClick gets a
 * string), {/* comments *\/} are taken out (htm prints them as text, seen the same day on a rental grid), and a {name} child becomes ${name}.
 * Only an htm template's own text is changed; the JavaScript around it and inside ${...} is left as it is.
 */
export function fixJsxHabits(code: string): { code: string; fixed: number } {
  let out = "";
  let fixed = 0;
  let i = 0;
  for (;;) {
    const m = /\bhtml`/g;
    m.lastIndex = i;
    const hit = m.exec(code);
    if (!hit) { out += code.slice(i); break; }
    out += code.slice(i, hit.index + hit[0].length);
    const t = readTemplate(code, hit.index + hit[0].length, true);
    out += t.text;
    fixed += t.fixed;
    i = t.end;
  }
  return { code: out, fixed };
}

/** Pure. JSX attribute braces still in an htm template's text (attr={...}), which React gets as strings. */
export function jsxBracesLeft(code: string): boolean {
  let found = false;
  const probe = (c: string) => {
    let i = 0;
    for (;;) {
      const m = /\bhtml`/g;
      m.lastIndex = i;
      const hit = m.exec(c);
      if (!hit) return;
      const start = hit.index + hit[0].length;
      // the template's own text: what readTemplate keeps outside ${...}
      let j = start;
      let seg = "";
      while (j < c.length && c[j] !== "`") {
        if (c[j] === "\\") { j += 2; continue; }
        if (c[j] === "$" && c[j + 1] === "{") { j = readExpr(c, j + 2).end; seg += " "; continue; }
        seg += c[j];
        j++;
      }
      if (/\s[A-Za-z_][\w:.-]*=\{/.test(seg)) found = true;
      i = j + 1;
    }
  };
  probe(code);
  return found;
}

/**
 * The syntax error in an ES module, or null. The module's import and export lines are taken out (a function body cannot hold them) and the
 * rest is compiled, never run, as the body of an async function, so top-level await is allowed. A module that does not compile fails to
 * load in the browser, and with it every screen that imports it, so a screen is checked before it is written. Deterministic; no network.
 */
export function syntaxError(code: string): string | null {
  const body = code
    .replace(/^\s*import\s+(?:[\s\S]*?\sfrom\s*)?["'][^"'\n]+["']\s*;?/gm, "")
    .replace(/^\s*export\s*\*\s*(?:as\s+\w+\s*)?from\s*["'][^"'\n]+["']\s*;?/gm, "")
    .replace(/^\s*export\s*\{[^}]*\}\s*(?:from\s*["'][^"'\n]+["'])?\s*;?/gm, "")
    .replace(/^(\s*)export\s+default\s+(?=(?:async\s+)?function\b|class\b)/gm, "$1")
    .replace(/^(\s*)export\s+default\s+/gm, "$1const __default = ")
    .replace(/^(\s*)export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, "$1")
    .replace(/\bimport\.meta\b/g, "({})");
  try {
    // compiled only: the function is never called, so nothing in the code runs
    void new Function(`return (async () => {\n"use strict";\n${body}\n});`);
    return null;
  } catch (e) {
    return e instanceof SyntaxError ? e.message.slice(0, 200) : null;
  }
}

/**
 * Pure. Whether a problem stops the module from working at all (it will not load, or React throws on it), rather than making it look
 * unfinished. A screen with one of these keeps its placeholder instead.
 */
export const isFatal = (problem: string): boolean =>
  /^(?:syntax error|this is JSX|require and module\.exports|ReactDOM\.render|React needs style as an object|in-browser Babel|React is loaded as an old UMD|app\.js imports each screen|attr=\{\.\.\.\} is JSX)/.test(problem) ||
  / is not in the import map of |^bare imports |has no file name ending|is a second copy of React| (?:is|are) not in the project: /.test(problem);

/** The checks a module gets before it is written: the file checks and its syntax. */
export function checkModule(path: string, code: string, files: Readonly<Record<string, string>>): string[] {
  const syntax = syntaxError(code);
  return [...(syntax ? [`syntax error: ${syntax}`] : []), ...lintWeb(path, code, files)].slice(0, MAX_PROBLEMS);
}
