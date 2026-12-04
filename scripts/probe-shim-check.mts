// Runs the app check's page spies in a real Chromium over CDP against a fixture that uses three.js, Tone.js, a WebSocket and storage.
// npx tsx scripts/probe-shim-check.mts   (needs a local chromium; prints the spy counts and any page error)
import { spawn } from "node:child_process";
import { cameraShim, probeShim } from "../lib/integrations/kbrowser";
const port = 9334;
const chrome = spawn("chromium", ["--headless=new", "--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", `--remote-debugging-port=${port}`, "--window-size=1280,800", "about:blank"], { stdio: "ignore" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
try {
  let target: { webSocketDebuggerUrl: string } | undefined;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: { type: string }) => t.type === "page"); } catch {}
  }
  const ws = new WebSocket(target!.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const wait = new Map<number, (v: unknown) => void>();
  const errors: string[] = [];
  ws.addEventListener("message", (m) => {
    const j = JSON.parse(String(m.data));
    if (j.id && wait.has(j.id)) { wait.get(j.id)!(j.result); wait.delete(j.id); }
    if (j.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text).slice(0, 200));
  });
  const send = (method: string, params = {}) => new Promise<unknown>((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const evalJs = async <T,>(expression: string): Promise<T> => ((await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })) as { result: { value: T } }).result.value;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `${cameraShim(null, "t")}\n${probeShim()}` });
  await send("Page.navigate", { url: `file://${process.cwd()}/scripts/fixtures/probe-fixture.html` });
  await sleep(5000);
  for (const sel of ["#go", "#tone"]) {
    const [x, y] = await evalJs<[number, number]>(`(() => { const r = document.querySelector("${sel}").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    await sleep(800);
  }
  await sleep(1000);
  console.log("fixture ok:", await evalJs("window.__fixtureOk"));
  console.log("out:", await evalJs("document.getElementById('out').textContent"));
  console.log("spy:", await evalJs("document.documentElement.getAttribute('data-up-probe')"));
  console.log("errors:", errors);
  ws.close();
} finally {
  chrome.kill();
}
