// Writes public/prebuilt/<id>/index.html for every hybrid in lib/computer/prebuilt.ts: THE KIT's import map (React 19, htm, confetti), the
// shared kit's CSS, the hybrid's palette, and window.HYBRID (its title and winners). Run: npx tsx scripts/prebuilt-pages.mts
import { mkdirSync, writeFileSync } from "node:fs";
import { LIBS } from "../lib/computer/kit";
import { PREBUILT, prebuiltWinners } from "../lib/computer/prebuilt";

const imports = { ...LIBS.core.imports, ...LIBS.confetti.imports };
const FONTS = "https://fonts.googleapis.com/css2?family=Creepster&family=IM+Fell+English&family=Inter:wght@400;600;700&family=VT323&display=swap";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
for (const p of PREBUILT) {
  const meta = { id: p.id, title: p.title, winners: prebuiltWinners(p).map((w) => w.name) };
  const page = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.pitch)}">`,
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    `<link rel="stylesheet" href="${FONTS}">`,
    ...(p.retro ? (LIBS.retro.css ?? []).map((u) => `<link rel="stylesheet" href="${u}">`) : []),
    '<link rel="stylesheet" href="../_kit/kit.css">',
    `<style>:root { --bg: ${p.look.bg}; --accent: ${p.look.accent}; --accent2: ${p.look.accent2}; --display: "${p.look.display}", "Inter", serif; }</style>`,
    "<!-- THE KIT: React 19 with htm, no build step -->",
    `<script type="importmap">${JSON.stringify({ imports }, null, 1)}</script>`,
    `<script>window.HYBRID = ${JSON.stringify(meta)};</script>`,
    "</head>",
    "<body>",
    '<div id="root"></div>',
    '<script type="module" src="./app.js"></script>',
    "</body>",
    "</html>",
    "",
  ].join("\n");
  mkdirSync(`public/prebuilt/${p.id}`, { recursive: true });
  writeFileSync(`public/prebuilt/${p.id}/index.html`, page);
}
console.log(`wrote ${PREBUILT.length} pages`);
