import { describe, expect, it } from "vitest";
import { cameraShim } from "@/lib/integrations/kbrowser";
import { authHeader, completion, completionStream, forwardHeaders, relayTarget, toOurs } from "./ai-proxy";
import { checkClip, sniffClip } from "./camera-clip";
import { NEEDS, capabilityBrief, needsIn, relayFor } from "./capabilities";
import { buildKey, putBuild, resolvePreview, typeFor } from "./preview";
import { WINNERS, winnerNotes, winnersIn } from "./winners";
import { sweep, tokenMatches, WORKBENCH_TTL_MS, type Workbench } from "./workbench";

const b64 = (bytes: number[], pad = 60) => Buffer.from([...bytes, ...new Array(pad).fill(0)]).toString("base64");

describe("the test camera's clip", () => {
  it("knows WebM and MP4 by their bytes", () => {
    expect(sniffClip(b64([0x1a, 0x45, 0xdf, 0xa3]))).toBe("video/webm");
    expect(sniffClip(b64([0, 0, 0, 0x20, ...Buffer.from("ftyp")]))).toBe("video/mp4");
    expect(sniffClip(b64([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });
  it("the declared type must be the real one (codecs are fine)", () => {
    expect(checkClip("video/webm;codecs=vp8", b64([0x1a, 0x45, 0xdf, 0xa3]))).toMatchObject({ ok: true, clip: { mime: "video/webm" } });
    expect(checkClip("video/mp4", b64([0x1a, 0x45, 0xdf, 0xa3]))).toMatchObject({ ok: false });
  });
  it("the shim is valid JavaScript, replaces getUserMedia and carries the clip only when there is one", () => {
    const withClip = cameraShim({ mime: "video/webm", data: "GkXfo" }, "t1");
    const none = cameraShim(null, "t2");
    expect(() => new Function(withClip)).not.toThrow();
    expect(() => new Function(none)).not.toThrow();
    expect(withClip).toContain("md.getUserMedia = getUserMedia");
    expect(withClip).toContain('"GkXfo"');
    expect(none).toContain("const CLIP = null");
  });
  it("the shim gives a page a camera stream from a canvas when there is no clip", async () => {
    // a minimal browser: enough of the DOM for the shim to install and answer one getUserMedia call
    const tracks = [{ clone: () => ({ id: "t" }) }];
    const canvas = { width: 0, height: 0, getContext: () => ({ fillRect() {}, beginPath() {}, arc() {}, fill() {}, fillText() {}, set fillStyle(_v: string) {}, set font(_v: string) {} }), captureStream: () => ({ getVideoTracks: () => tracks }) };
    const navigator = { mediaDevices: {} as Record<string, unknown> };
    const win: Record<string, unknown> = {};
    class MediaStream { constructor(public tracks: unknown[]) {} }
    const attrs: Record<string, string> = {};
    const documentElement = { setAttribute: (k: string, v: string) => { attrs[k] = v; } };
    new Function("window", "navigator", "document", "MediaStream", "requestAnimationFrame", "DOMException", "AudioContext", "setInterval", cameraShim(null, "t"))(win, navigator, { createElement: () => canvas, body: {}, documentElement }, MediaStream, () => 0, Error, undefined, () => 0);
    const s = (await (navigator.mediaDevices.getUserMedia as (c: object) => Promise<MediaStream>)({ video: true })) as unknown as { tracks: unknown[] };
    expect(s.tracks).toEqual([{ id: "t" }]);
    expect(win.__upCamera).toMatchObject({ calls: 1, source: "pattern" });
    // Kernel's page.evaluate cannot see page globals, so the state is also on the DOM, which every world shares
    expect(JSON.parse(attrs["data-up-camera"])).toMatchObject({ calls: 1, source: "pattern" });
    await expect((navigator.mediaDevices.getUserMedia as (c: object) => Promise<unknown>)({ audio: false })).rejects.toThrow("Requested device not found");
  });
});

describe("the preview", () => {
  it("keeps paths inside /workspace", () => {
    expect(buildKey("/workspace/game/index.html")).toBe("game/index.html");
    expect(buildKey("game//js/a.js")).toBe("game/js/a.js");
    expect(buildKey("../etc/passwd")).toBeNull();
    expect(buildKey("/workspace/tmp/x")).toBeNull();
  });
  it("serves a folder's index.html and the first page for the bare link", () => {
    const files = { "game/index.html": "<h1>", "game/a.js": "x" };
    expect(resolvePreview(files, ["game"])).toBe("game/index.html");
    expect(resolvePreview(files, ["game", "a.js"])).toBe("game/a.js");
    expect(resolvePreview(files, [])).toBe("game/index.html");
    expect(resolvePreview(files, ["nope.js"])).toBeNull();
  });
  it("drops the oldest file past the cap, never the new one", () => {
    let f: Record<string, string> = {};
    for (let i = 0; i < 90; i++) f = putBuild(f, `f${i}.js`, "x");
    expect(Object.keys(f)).toHaveLength(80);
    expect(f["f89.js"]).toBe("x");
    expect(f["f0.js"]).toBeUndefined();
  });
  it("never sniffs an unknown file into HTML", () => {
    expect(typeFor("a/index.html")).toContain("text/html");
    expect(typeFor("model.gltf")).toBe("model/gltf+json");
    expect(typeFor("weird.xyz")).toContain("text/plain");
  });
});

describe("the AI proxy", () => {
  it("turns OpenAI messages into ours and pulls out pictures", () => {
    const r = toOurs({ messages: [{ role: "developer", content: "be spooky" }, { role: "user", content: [{ type: "text", text: "what is this?" }, { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } }] }], max_tokens: 9000 > 8000 ? 8000 : 1 });
    expect(r.messages).toEqual([{ role: "system", content: "be spooky" }, { role: "user", content: "what is this?\n[image]" }]);
    expect(r.images).toEqual([{ name: "image-1", mime: "image/png", data: "iVBORw0KGgo=" }]);
    expect(r.maxTokens).toBe(1500);
  });
  it("answers in the OpenAI shapes", () => {
    expect(completion({ id: "c", created: 1, model: "m", text: "boo", prompt: 3, completion: 1 })).toMatchObject({ object: "chat.completion", choices: [{ message: { role: "assistant", content: "boo" } }], usage: { total_tokens: 4 } });
    const s = completionStream({ id: "c", created: 1, model: "m", text: "boo" });
    expect(s.trim().endsWith("data: [DONE]")).toBe(true);
    expect(s).toContain('"content":"boo"');
  });
  it("a relayed call stays on the key's own origin", () => {
    const key = { base: "https://api.elevenlabs.io" };
    expect(relayTarget(key, ["v1", "text-to-speech", "abc"], "?x=1")?.href).toBe("https://api.elevenlabs.io/v1/text-to-speech/abc?x=1");
    expect(relayTarget(key, ["..", "..", "@evil.com"], "")?.origin).toBe("https://api.elevenlabs.io");
    expect(relayTarget({ base: "http://api.x.test" }, ["a"], "")).toBeNull();
  });
  it("adds the key in the service's form and forwards no caller auth", () => {
    expect(authHeader({ auth: "bearer", value: "k" })).toEqual(["authorization", "Bearer k"]);
    expect(authHeader({ auth: "header:xi-api-key", value: "k" })).toEqual(["xi-api-key", "k"]);
    const f = forwardHeaders(new Headers({ "content-type": "application/json", authorization: "Bearer app-token", cookie: "a=1", "x-up-token": "t" }));
    expect([...f.keys()]).toEqual(["content-type"]);
  });
});

describe("the workbench", () => {
  const bench = (id: string, lastUsed: number): Workbench => ({ id, token: "a".repeat(32), build: {}, camera: null, keys: {}, lastUsed });
  it("checks a token in constant time, with or without Bearer", () => {
    expect(tokenMatches(bench("x", 0), `Bearer ${"a".repeat(32)}`)).toBe(true);
    expect(tokenMatches(bench("x", 0), "a".repeat(31))).toBe(false);
    expect(tokenMatches(bench("x", 0), null)).toBe(false);
  });
  it("forgets benches after their time and past the cap", () => {
    const m = new Map([["old", bench("old", 0)], ["a", bench("a", WORKBENCH_TTL_MS)], ["b", bench("b", WORKBENCH_TTL_MS + 1)]]);
    sweep(m, WORKBENCH_TTL_MS + 10, 1);
    expect([...m.keys()]).toEqual(["b"]);
  });
});

describe("the capability catalog and the winners", () => {
  it("every winner's needs are in the catalog, and ids are unique", () => {
    const ids = new Set(NEEDS.map((n) => n.id));
    for (const x of WINNERS) for (const n of x.needs) expect(ids.has(n), `${x.name}: ${n}`).toBe(true);
    expect(new Set(WINNERS.map((x) => x.id)).size).toBe(WINNERS.length);
    expect(ids.size).toBe(NEEDS.length);
  });
  it("finds winners a message names", () => {
    expect(winnersIn("make a hybrid of Faxi and BlueKai").map((x) => x.id)).toEqual(["faxi", "bluekai"]);
    expect(winnersIn("rebuild splat-n-treat").map((x) => x.id)).toEqual(["worldnotes"]);
    expect(winnersIn("hello there")).toEqual([]);
    expect(winnerNotes(winnersIn("spookbnb"))).toContain("SpookBnB (entered Costume Contest)");
  });
  it("finds the needs a spec mentions", () => {
    expect(needsIn("hand tracking with MediaPipe and ElevenLabs narration").map((n) => n.id)).toEqual(["tts", "camera"]);
  });
  it("tells a shinigami what is ours only when it is live", () => {
    expect(capabilityBrief(() => false)).not.toContain("OURS:");
    expect(capabilityBrief((id) => id === "tavily")).toContain("OURS: POST");
  });
  it("a key's relay entry is the catalog's, never one a model makes up", () => {
    expect(relayFor("ELEVENLABS_API_KEY")?.base).toBe("https://api.elevenlabs.io");
    expect(relayFor("MADE_UP_KEY")).toBeNull();
  });
});
