import { releaseCloudComputer, startedCloudComputer, takeCloudComputer } from "@/lib/budget/kernel";
import Kernel from "@onkernel/sdk";
import { z } from "zod";
import type { BrowserKey } from "@/lib/browse/actions";
import type { El, Snapshot } from "@/lib/browse/snapshot";
import { getEnv } from "@/lib/env";
import { degrade, guard, isOn } from "./registry";
import type { AdapterResult } from "./types";
import { assertPublicHttpUrl } from "./url-guard";

/** A live, visible cloud Chromium. `offX/offY` map page (client) coordinates to the screen the mouse API uses; measured per session. */
export interface LiveBrowser {
  id: string;
  liveViewUrl: string;
  offX: number;
  offY: number;
}

export const VIEWPORT = { width: 1280, height: 800 } as const;

const El_ = z.object({ i: z.number(), tag: z.string(), label: z.string(), role: z.string().optional(), href: z.string().optional(), type: z.string().optional(), x: z.number(), y: z.number() });
const Snap = z.object({ url: z.string(), title: z.string(), text: z.string(), elements: z.array(El_), scroll: z.object({ y: z.number(), height: z.number(), view: z.number() }).optional() });
const Pt = z.object({ x: z.number(), y: z.number() }).nullable();

/** Pure. Guards the shape coming back from the page; a malformed snapshot is a degrade, never a crash. */
export function parseSnapshot(raw: unknown): Snapshot | null {
  const p = Snap.safeParse(raw);
  return p.success ? p.data : null;
}

/** Pure. Page (client) coordinates -> screen coordinates, clamped inside the screen (the API 400s outside it). */
export function toScreen(x: number, y: number, b: Pick<LiveBrowser, "offX" | "offY">): { x: number; y: number } {
  const c = (v: number, max: number) => Math.min(Math.max(Math.round(v), 0), max - 1);
  return { x: c(x + b.offX, VIEWPORT.width), y: c(y + b.offY, VIEWPORT.height) };
}

const SNAPSHOT_JS = `return await page.evaluate(() => {
  document.querySelectorAll("[data-sp-i]").forEach((e) => e.removeAttribute("data-sp-i"));
  // A kiosk browser has no tabs a person could switch to, so links that would open a new tab open in this one.
  if (!window.__spInPlace) {
    window.__spInPlace = true;
    document.addEventListener("click", (ev) => { const a = ev.target && ev.target.closest ? ev.target.closest("a[target]") : null; if (a) a.target = "_self"; }, true);
    window.open = (u) => { if (u) location.href = String(u); return null; };
  }
  const sel = 'a[href],button,input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[role=option],[role=textbox],[role=combobox],[role=searchbox],[contenteditable=""],[contenteditable=true],[onclick]';
  const found = [];
  for (const e of document.querySelectorAll(sel)) {
    const r = e.getBoundingClientRect();
    const st = getComputedStyle(e);
    if (r.width < 4 || r.height < 4 || st.visibility === "hidden" || st.display === "none" || st.pointerEvents === "none" || r.bottom < 0 || r.top > innerHeight * 2.2 || r.right < 0 || r.left > innerWidth) continue;
    if (e.disabled || e.getAttribute("aria-hidden") === "true") continue;
    found.push({ e, r, onScreen: r.top < innerHeight && r.bottom > 0 });
  }
  // what is on screen now comes first, so a long page's header links do not use up the list before the part the person sees
  found.sort((a, b) => Number(b.onScreen) - Number(a.onScreen));
  const out = [];
  for (const { e, r } of found) {
    if (out.length >= 45) break;
    const pw = e.type === "password";
    const lab = e.labels && e.labels[0] ? e.labels[0].innerText : "";
    const label = (e.innerText || e.getAttribute("aria-label") || e.placeholder || lab || e.getAttribute("title") || e.getAttribute("alt") || (pw ? "" : e.value) || e.name || "").trim();
    const i = out.length;
    e.setAttribute("data-sp-i", String(i));
    const opts = e.tagName === "SELECT" ? " [" + Array.from(e.options).slice(0, 8).map((o) => o.text.trim()).join(" | ") + "]" : "";
    out.push({ i, tag: e.tagName.toLowerCase(), label: (pw ? "password" : label.replace(/\\s+/g, " ").slice(0, 110)) + opts, role: e.getAttribute("role") || undefined, href: e.tagName === "A" ? e.href : undefined, type: e.type || undefined, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) });
  }
  const de = document.documentElement;
  return { url: location.href, title: document.title, text: (document.body ? document.body.innerText : "").replace(/\\s+\\n/g, "\\n").slice(0, 4000), elements: out, scroll: { y: Math.round(scrollY), height: Math.round(Math.max(de.scrollHeight, document.body ? document.body.scrollHeight : 0)), view: innerHeight } };
});`;

const client = () => new Kernel({ apiKey: getEnv().KERNEL_API_KEY });

async function run(id: string, code: string, timeoutSec = 25): Promise<unknown> {
  const r = await client().browsers.playwright.execute(id, { timeout_sec: timeoutSec, code });
  if (!r.success) throw new Error(r.error ?? "browser script failed");
  return r.result;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Starts a visible browser and calibrates the mouse: a real click at a known screen point tells us where the page saw it. */
export async function openBrowser(signal?: AbortSignal): Promise<AdapterResult<LiveBrowser>> {
  if (!isOn("kernel")) return degrade("kernel off");
  // A browser bills while it is alive and a public link lets anyone start one: take a place first (lib/budget), give it back if the start fails.
  const key = crypto.randomUUID();
  const place = takeCloudComputer(key);
  if (!place.ok) return degrade(`kernel: ${place.why}`);
  const opened = await openBrowserWithPlace(signal);
  if (opened.ok) startedCloudComputer(key, opened.data.id);
  else releaseCloudComputer(key);
  return opened;
}
async function openBrowserWithPlace(signal?: AbortSignal): Promise<AdapterResult<LiveBrowser>> {
  return guard("kernel", async () => {
    const k = client();
    // Kiosk mode: the live view shows only the page (the app draws its own address bar and buttons). The 10 minute inactivity limit is longer than
    // the session's own idle limit (8 minutes), so a browser is never deleted behind the app's back while it is still being used.
    const b = await k.browsers.create({ headless: false, kiosk_mode: true, timeout_seconds: 600, viewport: VIEWPORT }, { signal });
    if (!b.browser_live_view_url) {
      await k.browsers.deleteByID(b.session_id).catch(() => undefined);
      return degrade("kernel: no live view for this session");
    }
    try {
      await run(b.session_id, `await page.goto("about:blank"); await page.evaluate(() => { document.body.style.cssText = "margin:0;height:100vh"; window.__c = null; addEventListener("click", (e) => { window.__c = [e.clientX, e.clientY]; }, true); });`);
      await k.browsers.computer.setCursorVisibility(b.session_id, { hidden: false }).catch(() => undefined);
      await k.browsers.computer.clickMouse(b.session_id, { x: 640, y: 500 });
      await sleep(250);
      const hit = z.tuple([z.number(), z.number()]).nullable().parse(await run(b.session_id, `return await page.evaluate(() => window.__c);`));
      if (!hit) throw new Error("mouse calibration failed");
      return { ok: true, data: { id: b.session_id, liveViewUrl: b.browser_live_view_url, offX: 640 - hit[0], offY: 500 - hit[1] } };
    } catch (e) {
      await k.browsers.deleteByID(b.session_id).catch(() => undefined);
      throw e;
    }
  });
}

/** ALWAYS call this when a session ends; browsers bill while alive. Never `browser.close()`: that only drops the local connection. */
export async function closeBrowser(id: string): Promise<void> {
  releaseCloudComputer(id);
  if (isOn("kernel")) await client().browsers.deleteByID(id).catch(() => undefined);
}

/** Runs arbitrary Playwright on the session browser (server-side only; used for scripted flows like sandbox approval). */
export async function execBrowser(b: LiveBrowser, code: string, timeoutSec = 60): Promise<AdapterResult<unknown>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => ({ ok: true as const, data: await run(b.id, code, timeoutSec) }));
}

export async function snapshotPage(b: LiveBrowser): Promise<AdapterResult<Snapshot>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    const s = parseSnapshot(await run(b.id, SNAPSHOT_JS));
    return s ? { ok: true, data: s } : degrade("kernel: unreadable page");
  });
}

/** Pure-ish. Public http(s) pages, plus the VM's OWN localhost (a dev server the terminal agent started inside the same cloud VM). Private ranges stay blocked. */
export function resolveNavUrl(url: string): string {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?(\/|$)/i.test(url.trim()) ? url.trim() : assertPublicHttpUrl(url);
}

/** Pure. Playwright's error text without its "Call log:" tail and without the stack, so it can be shown to a person or a model. */
export const plainError = (m: string): string => m.split(/\n\s*Call log:/i)[0].replace(/^kernel:\s*/i, "").replace(/^page\.goto:\s*/i, "").trim().slice(0, 200);

export async function gotoUrl(b: LiveBrowser, url: string): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  const r = await guard("kernel", async () => {
    const safe = resolveNavUrl(url);
    await run(b.id, `await page.goto(${JSON.stringify(safe)}, { waitUntil: "domcontentloaded", timeout: 20000 }); await page.waitForTimeout(600);`, 30);
    return { ok: true as const, data: null };
  });
  return r.ok ? r : { ...r, reason: plainError(r.reason) };
}

/** Smoothly moves the real, visible cursor onto element [index] (scrolling it into view first) and returns its screen point. */
async function hover(b: LiveBrowser, index: number): Promise<{ x: number; y: number }> {
  const pt = Pt.parse(await run(b.id, `const l = page.locator('[data-sp-i="${Math.trunc(index)}"]').first(); await l.scrollIntoViewIfNeeded({ timeout: 3000 }); const bb = await l.boundingBox(); return bb ? { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 } : null;`));
  if (!pt) throw new Error(`element [${index}] is not on the page any more`);
  const s = toScreen(pt.x, pt.y, b);
  await client().browsers.computer.moveMouse(b.id, { ...s, smooth: true, duration_ms: 550 });
  return s;
}

const settle = (b: LiveBrowser) => run(b.id, `await page.waitForLoadState("domcontentloaded", { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(700);`, 15);

export async function clickElement(b: LiveBrowser, el: El): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    const s = await hover(b, el.i);
    await client().browsers.computer.clickMouse(b.id, s);
    await settle(b);
    return { ok: true, data: null };
  });
}

export async function typeInto(b: LiveBrowser, el: El, text: string, submit: boolean): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    const s = await hover(b, el.i);
    const k = client().browsers.computer;
    await k.clickMouse(b.id, s);
    await run(b.id, `await page.locator('[data-sp-i="${Math.trunc(el.i)}"]').first().fill("");`, 8).catch(() => undefined);
    await k.typeText(b.id, { text, delay: 40 });
    if (submit) {
      await k.pressKey(b.id, { keys: ["Return"] });
      await settle(b);
    }
    return { ok: true, data: null };
  });
}

export async function scrollPage(b: LiveBrowser, direction: "down" | "up", to?: "top" | "bottom"): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    if (to) await run(b.id, `await page.evaluate((t) => window.scrollTo({ top: t === "top" ? 0 : document.documentElement.scrollHeight, behavior: "instant" }), ${JSON.stringify(to)});`, 10);
    else await client().browsers.computer.scroll(b.id, { x: 640, y: 400, delta_y: direction === "down" ? 600 : -600 });
    await sleep(500);
    return { ok: true as const, data: null };
  });
}

/** Where the browser is now, and whether Back and Forward have somewhere to go. */
export interface BrowserState { url: string; title: string; canBack: boolean; canForward: boolean }
const StateS = z.object({ url: z.string(), title: z.string(), canBack: z.boolean(), canForward: z.boolean() });

const STATE_JS = `const s = await context.newCDPSession(page);
const h = await s.send("Page.getNavigationHistory").catch(() => null);
await s.detach().catch(() => {});
let title = ""; try { title = await page.title(); } catch {}
const cur = h ? h.currentIndex : 0;
const here = h && h.entries[cur] ? h.entries[cur] : null;
// a page that failed to load is shown by the browser as an error page; the address a person typed is still in the history
const url = page.url().startsWith("chrome-error:") && here ? (here.userTypedURL || here.url) : page.url();
return { url, title, canBack: !!h && cur > 0 && h.entries[cur - 1].url !== "about:blank", canForward: !!h && cur < h.entries.length - 1 };`;

export async function browserState(b: LiveBrowser): Promise<AdapterResult<BrowserState>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    const p = StateS.safeParse(await run(b.id, STATE_JS, 15));
    return p.success ? { ok: true as const, data: p.data } : degrade("kernel: unreadable browser state");
  });
}

/**
 * Back, forward or reload, like the buttons of a browser. Back and forward go through the browser's own history (a page restored from its cache
 * fires no load event, so waiting for one would stall for the whole timeout). A step with nowhere to go leaves the page where it is.
 */
export async function navigate(b: LiveBrowser, op: "back" | "forward" | "reload"): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    const code = op === "reload"
      ? `await page.reload({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null); await page.waitForTimeout(500);`
      : `const s = await context.newCDPSession(page);
         const h = await s.send("Page.getNavigationHistory");
         const e = h.entries[h.currentIndex + (${op === "back" ? -1 : 1})];
         if (e && e.url !== "about:blank") await s.send("Page.navigateToHistoryEntry", { entryId: e.id });
         await s.detach().catch(() => {});
         await page.waitForTimeout(700);`;
    await run(b.id, code, 20);
    return { ok: true as const, data: null };
  });
}

/** Names the model uses for keys -> the names the computer API takes. */
export const KEY_NAMES: Record<BrowserKey, string> = { Enter: "Return", Tab: "Tab", Escape: "Escape", Backspace: "BackSpace", Space: "space", ArrowDown: "Down", ArrowUp: "Up", ArrowLeft: "Left", ArrowRight: "Right", PageDown: "Page_Down", PageUp: "Page_Up", Home: "Home", End: "End" };

export async function pressKey(b: LiveBrowser, key: BrowserKey): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    await client().browsers.computer.pressKey(b.id, { keys: [KEY_NAMES[key]] });
    await sleep(key === "Enter" ? 900 : 350);
    return { ok: true as const, data: null };
  });
}

export async function waitSeconds(b: LiveBrowser, seconds: number): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    await run(b.id, `await page.waitForLoadState("domcontentloaded", { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(${Math.max(1, Math.min(8, Math.round(seconds))) * 1000});`, 20);
    return { ok: true as const, data: null };
  });
}

const FoundS = z.object({ found: z.boolean(), context: z.string() });
/** Finds text on the page, scrolls it into view and returns the text around it (what a person does with Ctrl+F). */
export async function findText(b: LiveBrowser, text: string): Promise<AdapterResult<{ found: boolean; context: string }>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    const r = FoundS.safeParse(await run(b.id, `const loc = page.getByText(${JSON.stringify(text)}, { exact: false }).first();
      if (!(await loc.count())) return { found: false, context: "" };
      await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
      const around = await loc.evaluate((e) => (e.closest("p,li,td,tr,section,article,div") || e).innerText.replace(/\\s+/g, " ").slice(0, 500)).catch(() => "");
      return { found: true, context: around };`, 15));
    return r.success ? { ok: true as const, data: r.data } : degrade("kernel: unreadable find result");
  });
}

export async function selectOption(b: LiveBrowser, el: El, option: string): Promise<AdapterResult<null>> {
  if (!isOn("kernel")) return degrade("kernel off");
  return guard("kernel", async () => {
    await run(b.id, `const l = page.locator('[data-sp-i="${Math.trunc(el.i)}"]').first(); await l.selectOption({ label: ${JSON.stringify(option)} }).catch(async () => { await l.selectOption(${JSON.stringify(option)}); });`, 12);
    await settle(b);
    return { ok: true as const, data: null };
  });
}

/** Whether Kernel still has this browser. It deletes one after ten minutes without use, and its live view then only says "Session not found". Network trouble counts as alive: do not throw a browser away over a blip. */
export async function vmAlive(b: LiveBrowser): Promise<boolean> {
  if (!isOn("kernel")) return false;
  try {
    await client().browsers.retrieve(b.id);
    return true;
  } catch (e) {
    const status = (e as { status?: number }).status;
    return !(status === 404 || status === 410);
  }
}

/** A recorded clip the test camera plays. `data` is base64 without the data-URL prefix (lib/computer/camera-clip.ts checks it). */
export interface CameraClip {
  mime: "video/webm" | "video/mp4";
  data: string;
}

/**
 * Pure. A script for page.addInitScript that gives the page a camera when the machine has none. Kernel starts Chrome without launch flags, so
 * --use-fake-device-for-media-stream is out of reach; instead navigator.mediaDevices.getUserMedia is replaced before any page script runs and
 * returns the tracks of a hidden <video> playing the clip (or of a canvas drawing a moving test pattern when there is no clip). The clip is
 * turned into a blob: URL inside the page, so it needs no network and no CORS. `token` lets a later install replace an earlier one.
 * Measured state goes to window.__upCamera: how often the page asked for a camera, how many frames the source made, and any error.
 */
export function cameraShim(clip: CameraClip | null, token: string): string {
  return `(() => {
  const TOKEN = ${JSON.stringify(token)};
  if (window.__upCamera && window.__upCamera.token === TOKEN) return;
  const CLIP = ${JSON.stringify(clip)};
  const state = { token: TOKEN, calls: 0, frames: 0, source: CLIP ? "clip" : "pattern", error: null };
  window.__upCamera = state;
  // Kernel's page.evaluate runs in an isolated world that cannot see this page's window properties (measured 2026-11-23), but every world
  // shares the DOM: the state is mirrored into an attribute that cameraTest reads.
  const report = () => { const r = document.documentElement; if (r) r.setAttribute("data-up-camera", JSON.stringify({ calls: state.calls, frames: state.frames, source: state.source, error: state.error })); };
  setInterval(report, 400);
  let made = null;
  const onBody = () => new Promise((r) => (document.body ? r() : document.addEventListener("DOMContentLoaded", () => r(), { once: true })));
  const fromClip = async () => {
    const bin = atob(CLIP.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
    v.src = URL.createObjectURL(new Blob([bytes], { type: CLIP.mime }));
    v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1";
    await onBody();
    document.body.appendChild(v);
    await v.play();
    if (v.requestVideoFrameCallback) { const tick = () => { state.frames++; v.requestVideoFrameCallback(tick); }; v.requestVideoFrameCallback(tick); }
    return v.captureStream();
  };
  const fromPattern = async () => {
    const c = document.createElement("canvas");
    c.width = 640; c.height = 480;
    const g = c.getContext("2d");
    let t = 0;
    const draw = () => {
      t++; state.frames++;
      g.fillStyle = "#15171b"; g.fillRect(0, 0, 640, 480);
      g.fillStyle = "#e8e2d6"; g.beginPath(); g.arc(320 + Math.sin(t / 20) * 200, 240, 60, 0, Math.PI * 2); g.fill();
      g.font = "18px sans-serif"; g.fillText("Test camera: no hand clip recorded", 20, 36);
      requestAnimationFrame(draw);
    };
    draw();
    return c.captureStream(30);
  };
  const source = () => (made = made || (CLIP ? fromClip() : fromPattern()).catch((e) => { state.error = String((e && e.message) || e); made = null; report(); throw e; }));
  const silence = () => { try { return new AudioContext().createMediaStreamDestination().stream.getAudioTracks(); } catch (e) { return []; } };
  const getUserMedia = async (c) => {
    state.calls++;
    report();
    const want = c || {};
    if (!want.video) { if (want.audio) return new MediaStream(silence()); throw new DOMException("Requested device not found", "NotFoundError"); }
    const s = await source();
    return new MediaStream([...s.getVideoTracks().map((t) => t.clone()), ...(want.audio ? silence() : [])]);
  };
  let md = navigator.mediaDevices;
  if (!md) { md = {}; try { Object.defineProperty(navigator, "mediaDevices", { value: md, configurable: true }); } catch (e) {} }
  md.getUserMedia = getUserMedia;
  md.enumerateDevices = async () => [{ deviceId: "kira-camera", groupId: "kira", kind: "videoinput", label: "Kira of Kiro test camera", toJSON() { return this; } }];
  const legacy = (c, ok, bad) => { getUserMedia(c).then(ok, bad); };
  navigator.getUserMedia = legacy;
  navigator.webkitGetUserMedia = legacy;
})();`;
}

const Shot = z.object({ url: z.string(), title: z.string(), jpeg: z.string().min(100) });
export type Shot = z.infer<typeof Shot>;

/** A screenshot of the session's visible tab, as JPEG base64 (small enough for a vision model), after opening `url` when one is given. */
export async function screenshotPage(b: LiveBrowser, url?: string): Promise<AdapterResult<Shot>> {
  if (!isOn("kernel")) return degrade("kernel off");
  const r = await guard("kernel", async () => {
    const go = url ? `await page.goto(${JSON.stringify(resolveNavUrl(url))}, { waitUntil: "domcontentloaded", timeout: 20000 }); await page.waitForTimeout(1500);` : "await page.waitForTimeout(300);";
    // a page's web fonts can still be loading at that point (seen 2026-12-03 in Chromium: a title shot in the fallback face), and the
    // design check scores the screenshot against a picture: wait for them, 3 s at most
    // an app that loads each screen lazily (lib/computer/scaffold.ts) fetches its modules after the page is up: wait for the network to go
    // quiet, 8 s at most (a page that keeps fetching, a map or a camera, is shot when the time is up)
    const settle = url ? 'await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => null);' : "";
    const fonts = `${settle} await Promise.race([page.evaluate(() => document.fonts.ready.then(() => 1)), page.waitForTimeout(3000)]).catch(() => null);`;
    const s = Shot.safeParse(await run(b.id, `${go} ${fonts} const jpeg = (await page.screenshot({ type: "jpeg", quality: 60 })).toString("base64"); return { url: page.url(), title: await page.title(), jpeg };`, 45));
    return s.success ? { ok: true as const, data: s.data } : degrade("kernel: no screenshot came back");
  });
  return r.ok ? r : { ...r, reason: plainError(r.reason) };
}

const CameraState = z.object({ calls: z.number(), frames: z.number(), source: z.enum(["clip", "pattern"]), error: z.string().nullable() });
const CameraOut = Shot.extend({ camera: CameraState.nullable(), logs: z.array(z.string()) });
export type CameraRun = z.infer<typeof CameraOut>;

/**
 * Opens `url` with the test camera installed (cameraShim), lets it run for `seconds`, and returns what happened: the camera calls and frames,
 * the page's console errors and a screenshot. The page stays open on the visible tab, so the live view shows the app reacting to the clip.
 */
export async function cameraTest(b: LiveBrowser, url: string, clip: CameraClip | null, seconds = 8): Promise<AdapterResult<CameraRun>> {
  if (!isOn("kernel")) return degrade("kernel off");
  const ms = Math.max(3, Math.min(20, Math.round(seconds))) * 1000;
  const r = await guard("kernel", async () => {
    const safe = resolveNavUrl(url);
    const shim = cameraShim(clip, crypto.randomUUID());
    const code = `const logs = [];
      const onLog = (m) => { if (m.type() === "error" || m.type() === "warning") logs.push(m.type() + ": " + m.text().slice(0, 300)); };
      const onErr = (e) => logs.push("pageerror: " + String(e.message).slice(0, 300));
      page.on("console", onLog); page.on("pageerror", onErr);
      try {
        await page.addInitScript(${JSON.stringify(shim)});
        await page.goto(${JSON.stringify(safe)}, { waitUntil: "domcontentloaded", timeout: 20000 });
        await page.waitForTimeout(${ms});
        await page.waitForTimeout(450);
        const camera = await page.evaluate(() => { const a = document.documentElement.getAttribute("data-up-camera"); return a ? JSON.parse(a) : null; });
        const jpeg = (await page.screenshot({ type: "jpeg", quality: 60 })).toString("base64");
        return { url: page.url(), title: await page.title(), jpeg, camera, logs: logs.slice(-20) };
      } finally { page.off("console", onLog); page.off("pageerror", onErr); }`;
    const s = CameraOut.safeParse(await run(b.id, code, Math.ceil(ms / 1000) + 45));
    return s.success ? { ok: true as const, data: s.data } : degrade("kernel: the camera test returned nothing readable");
  });
  return r.ok ? r : { ...r, reason: plainError(r.reason) };
}

/**
 * Pure. Spies for page.addInitScript, installed before any page script runs: input listeners and inline handlers, Web Audio, audio played,
 * speechSynthesis, SpeechRecognition, WebGL contexts, WebSockets and BroadcastChannels, and writes to browser storage. The counts go to the
 * data-up-probe attribute because the check reads the page from Playwright's isolated world, which shares the DOM but not the page's globals.
 * Constructors are wrapped in a Proxy, so `instanceof`, statics and prototypes stay the page's own.
 */
export function probeShim(): string {
  return `(() => {
  if (window.__upProbe) return;
  const s = window.__upProbe = { listeners: 0, inline: 0, audio: 0, plays: 0, speaks: 0, recog: 0, webgl: 0, sockets: 0, storage: 0 };
  const INPUT = { click: 1, dblclick: 1, mousedown: 1, mouseup: 1, mousemove: 1, pointerdown: 1, pointerup: 1, pointermove: 1, keydown: 1, keyup: 1, keypress: 1, touchstart: 1, input: 1, change: 1, submit: 1, wheel: 1 };
  const HANDLERS = ["onclick", "onmousedown", "onpointerdown", "onkeydown", "onkeyup", "oninput", "onchange", "onsubmit", "onmousemove", "onpointermove", "ontouchstart"];
  const ATTRS = HANDLERS.map((h) => "[" + h + "]").join(",");
  const inline = () => {
    let n = 0;
    try { n += document.querySelectorAll(ATTRS).length; } catch (e) {}
    for (const t of [window, document, document.body]) if (t) for (const h of HANDLERS) if (t[h]) n++;
    const els = document.querySelectorAll("button,canvas,input,textarea,select,a,svg,div,span,li,[role=button]");
    for (let i = 0; i < els.length && i < 600; i++) { const e = els[i]; if (e.onclick || e.onpointerdown || e.onmousedown || e.oninput || e.onkeydown || e.onchange) n++; }
    return n;
  };
  const report = () => { const r = document.documentElement; if (!r) return; s.inline = inline(); r.setAttribute("data-up-probe", JSON.stringify(s)); };
  setInterval(report, 300);
  try { const add = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (t, f, o) { if (INPUT[t]) s.listeners++; return add.call(this, t, f, o); }; } catch (e) {}
  const wrap = (name, key) => { const C = window[name]; if (typeof C !== "function") return; try { window[name] = new Proxy(C, { construct(t, a, n) { s[key]++; return Reflect.construct(t, a, n); } }); } catch (e) {} };
  wrap("AudioContext", "audio"); wrap("webkitAudioContext", "audio"); wrap("SpeechRecognition", "recog"); wrap("webkitSpeechRecognition", "recog"); wrap("WebSocket", "sockets"); wrap("BroadcastChannel", "sockets");
  try { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!(this instanceof HTMLVideoElement)) s.plays++; return play.apply(this, arguments); }; } catch (e) {}
  try { const ss = window.speechSynthesis; if (ss) { const speak = ss.speak.bind(ss); ss.speak = (u) => { s.speaks++; return speak(u); }; } } catch (e) {}
  try { const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t) { const c = gc.apply(this, arguments); if (c && String(t).toLowerCase().indexOf("webgl") === 0) s.webgl++; return c; }; } catch (e) {}
  try { const si = Storage.prototype.setItem; Storage.prototype.setItem = function () { s.storage++; return si.apply(this, arguments); }; } catch (e) {}
  try { const idb = window.indexedDB; if (idb) { const open = idb.open.bind(idb); idb.open = function () { s.storage++; return open.apply(null, arguments); }; } } catch (e) {}
})();`;
}

const ProbeSpy = z.object({ listeners: z.number(), inline: z.number(), audio: z.number(), plays: z.number(), speaks: z.number(), recog: z.number(), webgl: z.number(), sockets: z.number(), storage: z.number() });
const ProbeSig = z.object({ h: z.number(), textChars: z.number(), controls: z.number(), els: z.number(), canvases: z.number(), map: z.boolean(), textBox: z.boolean(), loading: z.boolean() });
const ProbeOut = z.object({
  url: z.string(),
  status: z.number().nullable(),
  loadError: z.string().nullable(),
  pageErrors: z.array(z.string()),
  consoleErrors: z.array(z.string()),
  failedAssets: z.array(z.string()),
  aiCalls: z.number(),
  before: ProbeSig.nullable(),
  after: ProbeSig.nullable(),
  navigated: z.boolean(),
  shotChanged: z.boolean(),
  demo: z.number(),
  /** One entry per page life (the check returns to the page when a click left it, and the spies start again there). */
  spy: z.array(ProbeSpy),
  camera: CameraState.nullable(),
  jpeg: z.string().nullable(),
});
export type ProbeRun = z.infer<typeof ProbeOut>;

/**
 * Opens `url` like a stranger would and uses it like a person: waits for it to settle, clicks the controls marked data-demo (or the first
 * buttons), types into the first text box and presses Enter, presses Space, Enter and arrow keys, moves and clicks the mouse, and waits for
 * replies. It records the HTTP status, uncaught errors, scripts and stylesheets that failed, calls to AI PROXY, the page before and after,
 * the spies (probeShim), the test camera (cameraShim) and a screenshot. A click that leaves the page is followed by a return to it.
 */
export async function probeApp(b: LiveBrowser, url: string, o: { clip: CameraClip | null; settleMs?: number; afterMs?: number }): Promise<AdapterResult<ProbeRun>> {
  if (!isOn("kernel")) return degrade("kernel off");
  const settle = Math.max(1000, Math.min(15_000, o.settleMs ?? 4000));
  const after = Math.max(1000, Math.min(15_000, o.afterMs ?? 5000));
  const r = await guard("kernel", async () => {
    const code = probeCode(resolveNavUrl(url), `${cameraShim(o.clip, crypto.randomUUID())}\n${probeShim()}`, settle, after);
    const s = ProbeOut.safeParse(await run(b.id, code, 150));
    return s.success ? { ok: true as const, data: s.data } : degrade(`kernel: the app check returned nothing readable (${s.error.issues[0]?.path.join(".") ?? "?"})`);
  });
  return r.ok ? r : { ...r, reason: plainError(r.reason) };
}

/** Pure. The Playwright script probeApp runs (the body of an async function with `page` in scope). `url` must already be checked. */
export function probeCode(safe: string, shim: string, settle: number, after: number): string {
  return `const out = { url: "", status: null, loadError: null, pageErrors: [], consoleErrors: [], failedAssets: [], aiCalls: 0, before: null, after: null, navigated: false, shotChanged: false, demo: 0, spy: [], camera: null, jpeg: null };
      const asset = (q) => { const t = q.resourceType(); return t === "script" || t === "stylesheet"; };
      const onErr = (e) => { if (out.pageErrors.length < 20) out.pageErrors.push(String((e && e.message) || e).slice(0, 240)); };
      const onLog = (m) => { if (m.type() === "error" && out.consoleErrors.length < 20) out.consoleErrors.push(m.text().slice(0, 240)); };
      const onFail = (q) => { if (asset(q) && out.failedAssets.length < 20) out.failedAssets.push(((q.failure() && q.failure().errorText) || "failed") + " " + q.url().slice(0, 160)); };
      const onResp = (r) => { if (asset(r.request()) && r.status() >= 400 && out.failedAssets.length < 20) out.failedAssets.push("HTTP " + r.status() + " " + r.url().slice(0, 160)); };
      const onReq = (q) => { const u = q.url(); if (q.method() === "POST" && u.includes("/api/ai/") && (u.includes("/chat/completions") || u.endsWith("/search"))) out.aiCalls++; };
      const SIG = () => {
        const body = document.body; const t = body ? (body.innerText || "") : ""; let h = 7;
        for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
        const big = (e) => { const r = e.getBoundingClientRect(); return r.width >= 100 && r.height >= 100; };
        const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
        const lead = t.trim().toLowerCase();
        return { h, textChars: t.trim().length, controls: Array.from(document.querySelectorAll("button, a[href], input, textarea, select, [role=button], [data-demo]")).filter(shown).length, els: document.getElementsByTagName("*").length, canvases: Array.from(document.querySelectorAll("canvas")).filter(big).length, map: !!document.querySelector(".maplibregl-map, .leaflet-container, .mapboxgl-map, .cesium-widget"), textBox: !!document.querySelector("textarea, input[type=text], input[type=search], input:not([type]), [contenteditable=true]"), loading: lead.length < 80 && (lead.startsWith("loading") || lead.startsWith("please wait")) };
      };
      const readSpy = async () => { const v = await page.evaluate(() => { const a = document.documentElement && document.documentElement.getAttribute("data-up-probe"); return a ? JSON.parse(a) : null; }).catch(() => null); if (v) out.spy.push(v); };
      const shot = async (q) => (await page.screenshot({ type: "jpeg", quality: q })).toString("base64");
      page.on("pageerror", onErr); page.on("console", onLog); page.on("requestfailed", onFail); page.on("response", onResp); page.on("request", onReq);
      try {
        await page.addInitScript(${JSON.stringify(shim)});
        let resp = null;
        try { resp = await page.goto(${JSON.stringify(safe)}, { waitUntil: "load", timeout: 30000 }); } catch (e) { out.loadError = String((e && e.message) || e).split("\\n")[0].slice(0, 200); }
        out.status = resp ? resp.status() : null;
        if (!out.loadError) {
          const home = page.url();
          const back = async () => { if (page.url() !== home) { out.navigated = true; await readSpy(); await page.goto(home, { waitUntil: "load", timeout: 20000 }).catch(() => {}); await page.waitForTimeout(800); } };
          await page.waitForTimeout(${settle});
          out.before = await page.evaluate(SIG).catch(() => null);
          const first = await shot(40);
          const marked = page.locator("[data-demo]:visible");
          out.demo = await marked.count().catch(() => 0);
          const targets = out.demo ? marked : page.locator("button:visible, [role=button]:visible, input[type=button]:visible, input[type=submit]:visible");
          const n = Math.min(3, await targets.count().catch(() => 0));
          for (let i = 0; i < n; i++) { await targets.nth(i).click({ timeout: 2500 }).catch(() => {}); await page.waitForTimeout(700); await back(); }
          const box = page.locator("textarea:visible, input[type=text]:visible, input[type=search]:visible, input:not([type]):visible, [contenteditable=true]:visible").first();
          if (await box.count().catch(() => 0)) { await box.fill("hello from the other side", { timeout: 2500 }).catch(() => {}); await box.press("Enter", { timeout: 2500 }).catch(() => {}); await page.waitForTimeout(900); await back(); }
          for (const k of ["Space", "Enter", "ArrowRight", "ArrowUp", "ArrowLeft"]) { await page.keyboard.press(k).catch(() => {}); await page.waitForTimeout(250); }
          await page.mouse.move(160, 160).catch(() => {}); await page.mouse.move(1100, 640, { steps: 14 }).catch(() => {}); await page.mouse.click(640, 420).catch(() => {});
          await page.waitForTimeout(${after});
          await back();
          out.after = await page.evaluate(SIG).catch(() => null);
          out.shotChanged = first !== (await shot(40));
          out.jpeg = await shot(60);
          out.camera = await page.evaluate(() => { const a = document.documentElement.getAttribute("data-up-camera"); return a ? JSON.parse(a) : null; }).catch(() => null);
          await readSpy();
        }
        out.url = page.url();
        return out;
      } finally { page.off("pageerror", onErr); page.off("console", onLog); page.off("requestfailed", onFail); page.off("response", onResp); page.off("request", onReq); }`;
}
