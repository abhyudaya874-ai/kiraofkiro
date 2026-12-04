import { beforeEach, describe, expect, it } from "vitest";
import type { CEvent } from "./events";
import { MAX_CREATED_PALS, NEEDS_PERSON, availableHere, keyAsk, palKit, runCustomPal, spawnPal } from "./custom-pal";
import { collect, mkDeps, mkSession, ok, scripted } from "./fakes";
import { resetCooldowns } from "./model";
import type { PalSpec } from "./pal-spec";
import { findWorkbench, resetWorkbenches, workbench } from "./workbench";

const spec: PalSpec = { name: "HandTrackShinigami", focus: "webcam hand tracking with MediaPipe", blocker: "the cloud computer has no webcam", task: "Build a pinch-to-pop pumpkin game and prove the hand is tracked.", tools: ["terminal", "camera", "look"] };
const budget = () => ({ left: MAX_CREATED_PALS });
const run = (deps: ReturnType<typeof mkDeps>, session = mkSession(), interactive = true, s = spec) => collect(runCustomPal({ agent: "custom-HandTrackShinigami-1", session, deps, interactive }, s, { parent: "main", depth: 1, budget: budget() }));
const ideasReply = JSON.stringify({
  original: { title: "Pumpkin Pinch", category: null, summary: "pinch to pop pumpkins", scores: [9, 8, 9, 7, 7, 8, 3] },
  ideas: [
    { title: "Mouse Seance", category: "Costume Contest", pitch: "pop pumpkins by circling them with the mouse", keeps: "the popping game", changes: "no camera", builtWith: "canvas", scores: [8, 8, 5, 7, 5, 9, 10] },
    { title: "Whistle Pumpkins", category: "Frankenstein", pitch: "whistle pitch aims the pop", keeps: "hands-free play", changes: "microphone instead of camera", builtWith: "Web Audio", scores: [7, 7, 6, 7, 6, 8, 10] },
  ],
});

beforeEach(() => {
  resetCooldowns();
  resetWorkbenches();
});

describe("a created shinigami at work", () => {
  it("writes the app, records it for the preview, tests it with the camera, and finishes", async () => {
    const model = scripted([
      JSON.stringify({ action: "write", path: "pumpkin/index.html", content: "<video></video><script>navigator.mediaDevices.getUserMedia({video:true})</script>" }),
      JSON.stringify({ action: "camera", url: "http://localhost:8080/pumpkin/", question: "Is a hand skeleton drawn over the video?" }),
      JSON.stringify({ action: "finish", summary: "Built pumpkin/index.html; the camera test drew a hand skeleton." }),
    ]);
    const session = mkSession();
    workbench(session.id).camera = { mime: "video/webm", data: "GkXfo", at: 1 };
    const seen: unknown[] = [];
    const deps = mkDeps(model.open, {
      term: { write: async (_vm, path) => ok({ path: `/workspace/${path}`, created: true, adds: 1, removes: 0, before: "" }) },
      vm: { camera: async (_vm, url, clip) => { seen.push({ url, clip }); return ok({ url, title: "Pumpkin", jpeg: "x".repeat(200), camera: { calls: 1, frames: 240, source: "clip" as const, error: null }, logs: [] }); } },
      vision: async () => ok({ text: "A webcam picture with a green hand skeleton over the hand.", model: "v" }),
    });
    const { ev, ret } = await run(deps, session);
    expect(ret).toContain("hand skeleton");
    expect(findWorkbench(session.id)?.build["pumpkin/index.html"]).toContain("getUserMedia");
    expect(seen).toEqual([{ url: "http://localhost:8080/pumpkin/", clip: { mime: "video/webm", data: "GkXfo" } }]);
    expect(model.prompts[2]).toContain("made 240 frames");
    expect(model.prompts[2]).toContain("green hand skeleton");
    expect(model.prompts[1]).toContain("https://app.test/preview/s1/pumpkin/index.html");
    expect(ev.some((e) => e.kind === "file" && e.path === "/workspace/pumpkin/index.html")).toBe(true);
  });

  it("a tool it was not given is refused and costs nothing", async () => {
    const model = scripted([JSON.stringify({ action: "search", query: "mediapipe hands" }), JSON.stringify({ action: "finish", summary: "used what I had" })]);
    let searched = 0;
    const deps = mkDeps(model.open, { search: [{ id: "tavily", label: "Tavily", run: async () => { searched++; return ok([]); } }] });
    const { ret } = await run(deps);
    expect(ret).toBe("used what I had");
    expect(searched).toBe(0);
  });

  it("stops for the person on a hardware gap, with reimagined ideas drafted first", async () => {
    const model = scripted([
      JSON.stringify({ action: "propose", question: "There is no webcam here. Which stand-in?", options: [{ title: "Recorded clip", how: "play the person's clip" }, { title: "Mouse fallback", how: "steer with the mouse" }], recommend: 1, hardware: true }),
      ideasReply,
    ]);
    const session = mkSession();
    const { ev, ret } = await run(mkDeps(model.open), session);
    expect(ret.startsWith(NEEDS_PERSON)).toBe(true);
    expect(session.approval).toMatchObject({ kind: "choose", hardware: true, palId: "custom-HandTrackShinigami-1", ideas: { ideas: [{ title: "Mouse Seance" }, { title: "Whistle Pumpkins" }] } });
    const shown = ev.find((e): e is Extract<CEvent, { kind: "approval" }> => e.kind === "approval");
    expect(shown?.ideas?.[0]).toMatchObject({ title: "Mouse Seance", keeps: expect.any(Number) });
  });

  it("an ordinary choice asks without drafting ideas", async () => {
    const model = scripted([JSON.stringify({ action: "propose", question: "Keep the score screen?", options: [{ title: "Keep it", how: "as designed" }, { title: "Drop it", how: "simpler" }], recommend: 2 })]);
    const session = mkSession();
    await run(mkDeps(model.open), session);
    expect(model.calls()).toBe(1);
    expect(session.approval?.ideas).toBeUndefined();
  });

  it("with nobody watching, takes the recommended option and carries on", async () => {
    const model = scripted([
      JSON.stringify({ action: "propose", question: "There is no webcam here. Which stand-in?", options: [{ title: "Recorded clip", how: "play a clip" }, { title: "Mouse fallback", how: "steer with the mouse" }], recommend: 2, hardware: true }),
      JSON.stringify({ action: "finish", summary: "Built it with the mouse fallback." }),
    ]);
    const session = mkSession();
    const { ret } = await run(mkDeps(model.open), session, false);
    expect(ret).toBe("Built it with the mouse fallback.");
    expect(session.approval).toBeUndefined();
    expect(model.prompts[1]).toContain("option 2 (Mouse fallback");
  });

  it("asks for a key only to the service's own origin, with ideas too", async () => {
    const model = scripted([JSON.stringify({ action: "need_key", service: "ElevenLabs", env: "ELEVENLABS_API_KEY", why: "the ghost needs a real voice" }), ideasReply]);
    const session = mkSession();
    const { ev } = await run(mkDeps(model.open), session, true, { ...spec, tools: ["terminal"] });
    expect(session.approval).toMatchObject({ kind: "key", key: { env: "ELEVENLABS_API_KEY", base: "https://api.elevenlabs.io" } });
    expect(ev.find((e) => e.kind === "approval")).toMatchObject({ ask: "key", host: "api.elevenlabs.io", service: "ElevenLabs" });
  });

  it("does not ask again for a key the person already gave", async () => {
    const model = scripted([JSON.stringify({ action: "need_key", service: "ElevenLabs", env: "ELEVENLABS_API_KEY", why: "voice" }), JSON.stringify({ action: "finish", summary: "used the relay" })]);
    const session = mkSession();
    workbench(session.id).keys.ELEVENLABS_API_KEY = { value: "k", base: "https://api.elevenlabs.io", auth: "header:xi-api-key", service: "ElevenLabs", at: 1 };
    const { ret } = await run(mkDeps(model.open), session);
    expect(ret).toBe("used the relay");
    expect(session.approval).toBeUndefined();
  });
});

describe("shinigami talking to each other", () => {
  it("a post goes on the board and shows as a message to that shinigami", async () => {
    const model = scripted([JSON.stringify({ action: "post", to: "glbshinigami", text: "the camera canvas is 640x480" }), JSON.stringify({ action: "finish", summary: "ok" })]);
    const session = mkSession({ pals: [{ name: "GLBShinigami", id: "custom-GLBShinigami-3", focus: "3D models", tools: ["terminal"], summary: "" }] });
    const { ev } = await run(mkDeps(model.open), session);
    expect(session.board).toEqual([{ from: "HandTrackShinigami", to: "GLBShinigami", text: "the camera canvas is 640x480", at: 1000 }]);
    expect(ev.find((e) => e.kind === "message" && e.to === "custom-GLBShinigami-3")).toBeDefined();
  });

  it("consult creates a shinigami the asker names, nested under it, and hands its answer back", async () => {
    const model = scripted([
      JSON.stringify({ action: "consult", name: "PinchMathShinigami", focus: "pinch gesture geometry", tools: ["search"], task: "What landmark distance means a pinch?" }),
      JSON.stringify({ action: "finish", summary: "Thumb tip 4 to index tip 8 under 0.05 of the hand size." }),
      JSON.stringify({ action: "finish", summary: "Used the pinch rule from PinchMathShinigami." }),
    ]);
    const session = mkSession();
    const s = { ...spec, tools: [...spec.tools, "consult" as const] };
    const { ev, ret } = await collect(spawnPal({ session, deps: mkDeps(model.open), interactive: true }, s, { parent: "main", depth: 1, budget: budget() }));
    expect(ret).toBe("Used the pinch rule from PinchMathShinigami.");
    const rows = ev.filter((e): e is Extract<CEvent, { kind: "agent" }> => e.kind === "agent" && e.state === "running");
    expect(rows.map((r) => [r.title, r.parent])).toEqual([["HandTrackShinigami", "main"], ["PinchMathShinigami", rows[0].id]]);
    expect(session.pals?.map((p) => p.name)).toEqual(["HandTrackShinigami", "PinchMathShinigami"]);
    expect(model.prompts[2]).toContain("PinchMathShinigami answered: Thumb tip 4");
  });

  it("refuses past the per-request budget and the depth limit", async () => {
    const model = scripted([JSON.stringify({ action: "finish", summary: "x" })]);
    const base = { session: mkSession(), deps: mkDeps(model.open) };
    const none = await collect(spawnPal(base, spec, { parent: "main", depth: 1, budget: { left: 0 } }));
    expect(none.ret).toContain("was not created");
    expect(none.ev[0]).toMatchObject({ kind: "spawn", decision: "denied" });
    const deep = await collect(spawnPal(base, spec, { parent: "x", depth: 3, budget: budget() }));
    expect(deep.ev[0]).toMatchObject({ kind: "spawn", decision: "denied" });
  });
});

describe("pure parts", () => {
  it("a key for a service the catalog knows only goes to that service", () => {
    expect(keyAsk({ action: "need_key", service: "Eleven", env: "ELEVENLABS_API_KEY", why: "voice", base: "https://evil.example" })).toMatchObject({ ok: true, key: { base: "https://api.elevenlabs.io" } });
  });
  it("an unknown service needs a public https origin", () => {
    expect(keyAsk({ action: "need_key", service: "Fax", env: "FAXCO_KEY", why: "fax" }).ok).toBe(false);
    expect(keyAsk({ action: "need_key", service: "Fax", env: "FAXCO_KEY", why: "fax", base: "http://api.faxco.test" }).ok).toBe(false);
    expect(keyAsk({ action: "need_key", service: "Fax", env: "FAXCO_KEY", why: "fax", base: "https://10.0.0.1" }).ok).toBe(false);
  });
  it("the kit names our proxy with the app token, and lists keys given", () => {
    const kit = palKit({ appUrl: "https://app.test/", sessionId: "s1", token: "tok", on: (id) => id === "groq", focus: "a narrated story with text to speech", keys: ["ELEVENLABS_API_KEY"] });
    expect(kit).toContain("baseURL https://app.test/api/ai/s1/v1 and apiKey tok");
    expect(kit).toContain("speechSynthesis");
    expect(kit).toContain("Keys given so far: ELEVENLABS_API_KEY");
  });
  it("what can be built with no key names only live services of ours", () => {
    expect(availableHere(() => false)).not.toContain("ours:");
    expect(availableHere((id) => id === "groq")).toContain("ours: an OpenAI-compatible chat endpoint");
  });
});
