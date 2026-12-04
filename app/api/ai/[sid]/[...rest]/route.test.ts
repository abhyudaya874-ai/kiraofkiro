import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimit } from "@/lib/research/rate-limit";
import { resetWorkbenches, workbench } from "@/lib/computer/workbench";
import { GET, OPTIONS, POST } from "./route";

const SID = "7c9577f2-389f-46ba-82ed-c82185dd8d25";
const ctx = (rest: string[], sid = SID) => ({ params: Promise.resolve({ sid, rest }) });
const req = (path: string, init: RequestInit = {}) => new Request(`https://app.test/api/ai/${SID}/${path}`, init);

beforeEach(() => {
  resetWorkbenches();
  resetRateLimit();
});
afterEach(() => vi.unstubAllGlobals());

describe("the apps' AI door", () => {
  it("an unknown conversation is gone, a wrong token is refused", async () => {
    expect((await GET(req("v1/models"), ctx(["v1", "models"]))).status).toBe(410);
    workbench(SID);
    expect((await GET(req("v1/models", { headers: { authorization: "Bearer nope" } }), ctx(["v1", "models"]))).status).toBe(401);
  });

  it("lists our models for the right token, with CORS for apps served from the cloud computer", async () => {
    const { token } = workbench(SID);
    const r = await GET(req("v1/models", { headers: { authorization: `Bearer ${token}` } }), ctx(["v1", "models"]));
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect((await r.json()).data.length).toBeGreaterThan(3);
    expect(OPTIONS().status).toBe(204);
  });

  it("relays with the person's key, only to that service, without the app's own headers", async () => {
    const w = workbench(SID);
    w.keys.ELEVENLABS_API_KEY = { value: "secret-key", base: "https://api.elevenlabs.io", auth: "header:xi-api-key", service: "ElevenLabs", at: 1 };
    const seen: { url: string; headers: Headers; method: string }[] = [];
    vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
      seen.push({ url: String(url), headers: new Headers(init.headers), method: String(init.method) });
      return new Response("audio-bytes", { status: 200, headers: { "content-type": "audio/mpeg" } });
    });
    const r = await POST(req("relay/ELEVENLABS_API_KEY/v1/text-to-speech/abc", { method: "POST", headers: { "x-up-token": w.token, "content-type": "application/json", cookie: "a=1" }, body: '{"text":"boo"}' }), ctx(["relay", "ELEVENLABS_API_KEY", "v1", "text-to-speech", "abc"]));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("audio/mpeg");
    expect(await r.text()).toBe("audio-bytes");
    expect(seen[0].url).toBe("https://api.elevenlabs.io/v1/text-to-speech/abc");
    expect(seen[0].headers.get("xi-api-key")).toBe("secret-key");
    expect(seen[0].headers.get("x-up-token")).toBeNull();
    expect(seen[0].headers.get("cookie")).toBeNull();
  });

  it("a key the person never gave is not found", async () => {
    const { token } = workbench(SID);
    const r = await POST(req("relay/OPENAI_API_KEY/v1/audio/speech", { method: "POST", headers: { "x-up-token": token } }), ctx(["relay", "OPENAI_API_KEY", "v1", "audio", "speech"]));
    expect(r.status).toBe(404);
  });

  it("a bad chat body says what is wrong", async () => {
    const { token } = workbench(SID);
    const r = await POST(req("v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: '{"messages":[]}' }), ctx(["v1", "chat", "completions"]));
    expect(r.status).toBe(400);
    expect((await r.json()).error.message).toContain("messages");
  });
});
