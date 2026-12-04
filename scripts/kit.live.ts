import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { RECIPES, aiRecipe } from "@/lib/computer/craft";
import { DEFAULT_PALETTE, pageHtml, withCore } from "@/lib/computer/kit";
import { SCAFFOLD_UI, scaffold, styleCss } from "@/lib/computer/scaffold";
import type { Blueprint } from "@/lib/computer/blueprint";
import { DEMOS } from "./kit-demos";

/**
 * Does every recipe the builders are given really work? Each one is put on a page the way a builder would use it (THE KIT's import map,
 * the project's ui.js, the recipe as @app/recipe.js, a small main.js), opened in a local headless Chromium with WebGL (SwiftShader) and a
 * fake webcam, used once, and checked. Console errors, exceptions and failed requests are reported. Needs `chromium` on the PATH and the
 * internet (esm.sh, jsDelivr, the tile, model and API hosts). Never part of npm test. Run:
 *   node --env-file=.env.local node_modules/vitest/vitest.mjs run --config vitest.live.config.mts scripts/kit.live.ts
 * Report: .vitest/kit-report.json. KIT_ONLY=camera,three runs some.
 */
const ONLY = (process.env.KIT_ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const PORT = 8817;
const CDP = 9361;
const root = mkdtempSync(join(tmpdir(), "kit-live-"));
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
let server: Server;
let chrome: ChildProcess;
let ws: WebSocket;
let seq = 0;
const waiting = new Map<number, (v: unknown) => void>();
let events: { errors: string[]; failed: string[] } = { errors: [], failed: [] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const send = (method: string, params: Record<string, unknown> = {}) => new Promise<{ result?: { value?: unknown } } & Record<string, unknown>>((r) => { const id = ++seq; waiting.set(id, r as never); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression: string, userGesture = false) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture })).result?.value;

/** A recipe on the very page a project gets (pageHtml, styleCss, the project's ui.js), with main.js where app.js would be. */
function page(id: string, libs: Parameters<typeof withCore>[0], recipe: string, main: string): void {
  const dir = join(root, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), pageHtml({ title: id, libs: withCore(libs), palette: DEFAULT_PALETTE, font: "Cinzel" }).replace('src="app.js"', 'src="main.js"'));
  writeFileSync(join(dir, "style.css"), styleCss(DEFAULT_PALETTE));
  writeFileSync(join(dir, "ui.js"), SCAFFOLD_UI);
  writeFileSync(join(dir, "recipe.js"), recipe);
  writeFileSync(join(dir, "main.js"), main);
}

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = join(root, decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/\/$/, "/index.html"));
    let body: Buffer;
    try { body = readFileSync(path); } catch { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  }).listen(PORT);
  chrome = spawn("chromium", ["--headless=new", "--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required", `--remote-debugging-port=${CDP}`, "--window-size=1280,800", "about:blank"], { stdio: "ignore" });
  let target: { webSocketDebuggerUrl: string } | undefined;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    target = await fetch(`http://127.0.0.1:${CDP}/json`).then((r) => r.json()).then((l: { type: string; webSocketDebuggerUrl: string }[]) => l.find((t) => t.type === "page")).catch(() => undefined);
  }
  if (!target) throw new Error("chromium did not start (is it on the PATH?)");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  ws.addEventListener("message", (m) => {
    const j = JSON.parse(String(m.data));
    if (j.id && waiting.has(j.id)) { waiting.get(j.id)!(j.result ?? {}); waiting.delete(j.id); }
    if (j.method === "Runtime.exceptionThrown") events.errors.push(`exception: ${j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text}`.slice(0, 400));
    if (j.method === "Runtime.consoleAPICalled" && j.params.type === "error") {
      const text = j.params.args.map((a: { value?: unknown; description?: string }) => a.value ?? a.description).join(" ");
      // MediaPipe's WASM writes its own start-up lines through console.error ("INFO: Created TensorFlow Lite XNNPACK delegate for CPU.")
      if (!/^(?:INFO|W\d{4}|I\d{4})\b/.test(String(text))) events.errors.push(`console: ${text}`.slice(0, 400));
    }
    if (j.method === "Log.entryAdded" && j.params.entry.level === "error" && !/favicon/.test(j.params.entry.url ?? "")) events.errors.push(`log: ${j.params.entry.text} ${j.params.entry.url ?? ""}`.slice(0, 400));
    if (j.method === "Network.loadingFailed" && !j.params.canceled) events.failed.push(j.params.errorText);
  });
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await send("Page.enable");
}, 60_000);

afterAll(() => {
  ws?.close();
  chrome?.kill();
  server?.close();
});

const report: Record<string, unknown> = {};

/** The blueprint the person was shown on 2026-12-03 (a hybrid of InteractionKit and SpookBnB), with a design spec like the vision model's. */
const HYBRID: Blueprint = {
  id: "8a02decc-61b7-4ea7-b143-aca8bd64a631", kind: "chat", request: "@interactionkit, @spookbnb", imageNotes: [], at: 0,
  title: "Haunt & Gesture Hub", pitch: "A dual-mode web portal where you book spooky stays and wield hand gestures to slice pumpkins and solve sums.",
  twist: "The dark-mode cabin's flashlight reveals hidden escape-room puzzles while your hands become the keys.", intro: "", takes: [],
  features: ["Bright rental cards with photo, price and rating", "Dark-mode toggle with a cursor flashlight", "Webcam stage with a hand skeleton"], tasks: ["Screen 1", "Screen 2"],
  style: "Muted midnight blues and deep charcoal, warm amber flashlight glow, rounded corners, a slight haze texture",
  screens: ["Rental Gallery", "Cabin Escape", "Gesture Arena", "Score & Settings"].map((title, i) => ({ n: i + 1, key: `s${i + 1}`, title, shows: `What ${title} lets you do`, picture: "x", version: 1, drawn: "ok" as const, stale: false })),
  redraws: 0, planEdits: 0, changes: [],
  design: {
    model: "gemini-3-flash-preview",
    look: "palette: background #0a0a12, surface #1a1a2e, accent #ffb347, second accent #3fd4c4, text #e2e8f0, muted text #718096\ntype: tall condensed serif headings in caps; clean sans body\nshapes: 16px radius cards, amber glow",
    screens: { s1: { v: 1, text: "layout: top bar 8%; a 3-column grid of rental cards" }, s3: { v: 1, text: "layout: the webcam fills the stage; a sum card on top" } },
  },
};

it.skipIf(ONLY.length > 0 && !ONLY.includes("scaffold"))("the project code writes for a blueprint opens on every screen, in its palette and fonts, with no errors", async () => {
  const p = scaffold(HYBRID, { recipes: ["camera", "flashlight", "audio", "game", "motion"] });
  for (const [path, content] of Object.entries(p.files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  events = { errors: [], failed: [] };
  const seen: unknown[] = [];
  for (const s of HYBRID.screens) {
    await send("Page.navigate", { url: `http://localhost:${PORT}/${p.dir}/index.html?shot=${s.n}#s${s.n}` });
    let on = false;
    for (let i = 0; i < 80 && !on; i++) { await sleep(250); on = !!(await js(`document.querySelector('[data-screen="${s.n}"] h1')?.textContent === ${JSON.stringify(s.title)}`)); }
    // a page that mounts from the cache draws before its web font has swapped in (seen 2026-12-03: screens 2 to 4 shot in the fallback face)
    await js("document.fonts.ready.then(() => true)");
    await sleep(300);
    seen.push(await js(`({ n: ${s.n}, on: ${on}, bg: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.querySelector("h1")).fontFamily, accent: getComputedStyle(document.querySelector("h1")).color, faces: [...document.fonts].filter((f) => f.family.includes(${JSON.stringify(p.font)})).map((f) => f.status), loaded: [...document.fonts].some((f) => f.family.includes(${JSON.stringify(p.font)}) && f.status === "loaded") })`));
    const shot = (await send("Page.captureScreenshot", { format: "png" })) as { data?: string };
    if (shot.data) writeFileSync(`.vitest/kit-scaffold-s${s.n}.png`, Buffer.from(shot.data, "base64"));
  }
  // the app's own button moves to the next screen
  await js(`document.querySelector("[data-demo]").click()`, true);
  await sleep(800);
  const moved = await js(`location.hash`);
  report.scaffold = { seen, moved, errors: events.errors, failed: events.failed };
  writeFileSync(".vitest/kit-report.json", JSON.stringify(report, null, 1));
  console.log("SCAFFOLD", JSON.stringify(report.scaffold));
  expect(events.errors).toEqual([]);
  expect(seen.every((x) => (x as { on: boolean }).on)).toBe(true);
  expect(seen.map((x) => (x as { loaded: boolean }).loaded)).toEqual(HYBRID.screens.map(() => true));
  expect((seen[0] as { bg: string }).bg).toBe("rgb(10, 10, 18)");
  expect((seen[0] as { font: string }).font).toContain("Bebas Neue");
  expect(moved).toBe("#s1");
}, 120_000);

for (const r of RECIPES) {
  const demo = DEMOS[r.id];
  const run = !ONLY.length || ONLY.includes(r.id);
  it.skipIf(!run || !!demo.skip)(`${r.id} works in a browser`, async () => {
    page(r.id, r.libs, r.id === "ai" ? aiRecipe(undefined) : r.code, demo.main!);
    events = { errors: [], failed: [] };
    const t0 = Date.now();
    await send("Page.navigate", { url: `http://localhost:${PORT}/${r.id}/index.html` });
    let mounted = false;
    for (let i = 0; i < 120 && !mounted; i++) { await sleep(250); mounted = !!(await js(`!!document.getElementById("root")?.firstElementChild`)); }
    const mountMs = Date.now() - t0;
    if (demo.act && mounted) { await sleep(800); await js(demo.act, true); }
    let ok = false;
    const until = Date.now() + (demo.waitMs ?? 3000);
    while (mounted && !ok && Date.now() < until) { ok = !!(await js(demo.check!)); if (!ok) await sleep(300); }
    const result = { ok, mounted, mountMs, ms: Date.now() - t0, errors: events.errors, failed: events.failed };
    report[r.id] = result;
    writeFileSync(".vitest/kit-report.json", JSON.stringify(report, null, 1));
    console.log(`${ok ? "PASS" : "FAIL"} ${r.id} mounted in ${mountMs} ms${events.errors.length ? ` · ${events.errors.length} error(s): ${events.errors[0]}` : ""}`);
    expect(result.errors, r.id).toEqual([]);
    expect(ok, `${r.id}: the check did not come true`).toBe(true);
  }, 120_000);
}
