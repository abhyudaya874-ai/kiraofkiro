import { describe, expect, it } from "vitest";
import { cameraShim, probeCode, probeShim } from "./kbrowser";

const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...args: string[]) => (...a: unknown[]) => Promise<unknown>;

/** Just enough of a browser for the spies: they wrap constructors and prototypes and report into an attribute. */
function fakeBrowser() {
  const attrs: Record<string, string> = {};
  const html = { setAttribute: (k: string, v: string) => { attrs[k] = v; }, getAttribute: (k: string) => attrs[k] ?? null };
  const document = { documentElement: html, body: null as unknown, querySelectorAll: () => [] as unknown[] };
  class Target { addEventListener(_t: string, _f: unknown) { return undefined; } }
  class Media { play() { return Promise.resolve(); } }
  class Video extends Media {}
  class Canvas { getContext(t: string) { return { kind: t }; } }
  class Store { data: Record<string, string> = {}; setItem(k: string, v: string) { this.data[k] = v; } }
  class Audio { constructor(public rate = 44100) {} }
  class Socket { static OPEN = 1; constructor(public url: string) {} }
  const ticks: (() => void)[] = [];
  const voice = { said: 0, speak(_u: unknown) { voice.said++; } };
  const window: Record<string, unknown> = { AudioContext: Audio, WebSocket: Socket, speechSynthesis: voice, indexedDB: { open: () => ({}) } };
  const run = new Function("window", "document", "EventTarget", "HTMLMediaElement", "HTMLVideoElement", "HTMLCanvasElement", "Storage", "setInterval", probeShim());
  run(window, document, Target, Media, Video, Canvas, Store, (f: () => void) => ticks.push(f));
  const report = () => { ticks.forEach((f) => f()); return JSON.parse(attrs["data-up-probe"]); };
  return { window, report, Target, Media, Video, Canvas, Store };
}

describe("the app check's scripts", () => {
  it("the Playwright script and both page scripts are valid JavaScript", () => {
    const shim = `${cameraShim(null, "t")}\n${probeShim()}`;
    expect(() => new Function(shim)).not.toThrow();
    const code = probeCode("http://localhost:8765/index.html", shim, 4000, 5000);
    expect(() => new AsyncFunction("page", code)).not.toThrow();
    expect(code).toContain('"http://localhost:8765/index.html"');
    expect(code).toContain("[data-demo]:visible");
  });

  it("counts input listeners but not other events", () => {
    const b = fakeBrowser();
    const t = new b.Target();
    t.addEventListener("keydown", () => 0);
    t.addEventListener("pointermove", () => 0);
    t.addEventListener("load", () => 0);
    expect(b.report().listeners).toBe(2);
  });

  it("counts sound, speech, WebGL, sockets and storage, and the page's own objects still work", async () => {
    const b = fakeBrowser();
    const W = b.window as { AudioContext: new (r?: number) => { rate: number }; WebSocket: (new (u: string) => { url: string }) & { OPEN: number }; speechSynthesis: { speak(u: unknown): void; said: number }; indexedDB: { open(n: string): unknown } };
    const ctx = new W.AudioContext(48000);
    expect(ctx.rate).toBe(48000);
    const ws = new W.WebSocket("ws://localhost:1");
    expect(ws.url).toBe("ws://localhost:1");
    expect(ws instanceof W.WebSocket).toBe(true);
    expect(W.WebSocket.OPEN).toBe(1);
    W.speechSynthesis.speak({ text: "boo" });
    expect(W.speechSynthesis.said).toBe(1);
    await new b.Media().play();
    await new b.Video().play();
    expect(new b.Canvas().getContext("webgl2")).toEqual({ kind: "webgl2" });
    new b.Canvas().getContext("2d");
    new b.Store().setItem("k", "v");
    W.indexedDB.open("db");
    expect(b.report()).toMatchObject({ audio: 1, plays: 1, speaks: 1, webgl: 1, sockets: 1, storage: 2 });
  });
});
