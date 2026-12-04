import { beforeEach, describe, expect, it } from "vitest";
import { previewHref, parseInline } from "@/components/agent/markdown";
import type { CEvent } from "./events";
import { collect, mkDeps, mkSession, ok, scripted } from "./fakes";
import { LIVE_BASE, LIVE_PORT, liveTarget, previewPathOf, vmAddress } from "./live-view";
import { runTerminalAgent } from "./terminal-agent";
import { recordBuild, resetWorkbenches } from "./workbench";

const SID = "65c83223-b32a-4786-bc91-e4f65b385209";
const DEAD = "https://childrens-gravity-gain-milk.trycloudflare.com";

beforeEach(() => resetWorkbenches());

/** A fake computer: records what was served and where the browser went. */
function computer() {
  const served: { command: string; port: number }[] = [];
  const went: string[] = [];
  const deps = mkDeps(scripted([]).open, {
    term: {
      write: async (_vm, path) => ok({ path: `/workspace/${path}`, created: true, adds: 1, removes: 0, before: "" }),
      serve: async (_vm, command, port) => { served.push({ command, port }); return ok({ exit: 0, out: `listening on :${port}`, ms: 5 }); },
    },
    vm: { goto: async (_vm, url) => { went.push(url); return ok(null); } },
  });
  return { deps, served, went };
}

describe("the cloud browser never opens a /preview link from outside", () => {
  it("reads which built file a /preview link of this conversation points at, on any host", () => {
    expect(previewPathOf(`${DEAD}/preview/${SID}/specter-stroke/index.html`, SID)).toBe("specter-stroke/index.html");
    expect(previewPathOf(`http://localhost:3001/preview/${SID}/a/b.html?x=1`, SID)).toBe("a/b.html");
    expect(previewPathOf(`/preview/${SID}/`, SID)).toBe("");
    expect(previewPathOf(`${DEAD}/preview/11111111-2222-4333-8444-555555555555/x.html`, SID)).toBeNull();
    expect(previewPathOf("https://example.com/page", SID)).toBeNull();
    expect(previewPathOf(`/preview/${SID}/../../etc/passwd`, SID)).toBeNull();
  });

  it("opens it from the computer's own server instead, starting that server once", async () => {
    const { deps, served } = computer();
    const session = mkSession({ id: SID });
    expect(await vmAddress(session, deps, "vm-1", `${DEAD}/preview/${SID}/game/index.html`)).toBe(`${LIVE_BASE}/game/index.html`);
    expect(await vmAddress(session, deps, "vm-1", `${DEAD}/preview/${SID}/game/style.css`)).toBe(`${LIVE_BASE}/game/style.css`);
    expect(served).toEqual([{ command: `python3 -m http.server ${LIVE_PORT} --directory /workspace --bind 127.0.0.1`, port: LIVE_PORT }]);
    expect(await vmAddress(session, deps, "vm-1", "https://example.com/")).toBe("https://example.com/");
  });
});

describe("the live browser follows the build", () => {
  it("picks the page a written file belongs to", () => {
    const built = ["game/index.html", "game/style.css", "game/app.js", "other/page.html"];
    expect(liveTarget("/workspace/game/index.html", built, null)).toBe("game/index.html");
    expect(liveTarget("/workspace/game/style.css", built, null)).toBe("game/index.html");
    expect(liveTarget("/workspace/game/app.js", built, "game/index.html")).toBe("game/index.html");
    expect(liveTarget("/workspace/notes.md", built, null)).toBeNull();
    expect(liveTarget("/workspace/lonely/app.js", built, null)).toBeNull();
  });

  it("every web file Mikami writes opens (or reloads) its page in the live browser, while a person watches", async () => {
    const { deps, went, served } = computer();
    const session = mkSession({ id: SID });
    const model = scripted([
      JSON.stringify({ action: "write", path: "game/index.html", content: "<h1>boo</h1>" }),
      JSON.stringify({ action: "write", path: "game/style.css", content: "h1{color:red}" }),
      JSON.stringify({ action: "finish", summary: "done" }),
    ]);
    const d = { ...deps, model: { ...deps.model, open: model.open } };
    // the page events are what the person's live browser bar shows
    const { ev, ret } = await collect(runTerminalAgent({ agent: "terminal-1", session, deps: d, interactive: true }, "make a page"));
    expect(went).toEqual([`${LIVE_BASE}/game/index.html`, `${LIVE_BASE}/game/index.html`]);
    expect(served).toHaveLength(1);
    expect(ev.filter((e): e is Extract<CEvent, { kind: "page" }> => e.kind === "page").map((e) => e.url)).toEqual([`${LIVE_BASE}/game/index.html`, `${LIVE_BASE}/game/index.html`]);
    expect(String(ret)).not.toContain("trycloudflare");
  });

  it("does nothing when nobody is watching (a contender, an automation)", async () => {
    const { deps, went } = computer();
    const model = scripted([JSON.stringify({ action: "write", path: "game/index.html", content: "<h1>boo</h1>" }), JSON.stringify({ action: "finish", summary: "done" })]);
    await collect(runTerminalAgent({ agent: "terminal-1", session: mkSession({ id: SID }), deps: { ...deps, model: { ...deps.model, open: model.open } }, interactive: false }, "make a page"));
    expect(went).toEqual([]);
  });

  it("a page written earlier stays the one shown when its script changes", async () => {
    const { deps, went } = computer();
    const session = mkSession({ id: SID });
    recordBuild(SID, "game/index.html", "<h1/>");
    recordBuild(SID, "game/about.html", "<h1/>");
    session.livePath = "game/about.html";
    const model = scripted([JSON.stringify({ action: "write", path: "game/app.js", content: "1" }), JSON.stringify({ action: "finish", summary: "done" })]);
    await collect(runTerminalAgent({ agent: "terminal-1", session, deps: { ...deps, model: { ...deps.model, open: model.open } }, interactive: true }, "t"));
    expect(went).toEqual([`${LIVE_BASE}/game/about.html`]);
  });
});

describe("the link in the chat opens on the app the person is using", () => {
  it("a preview link written with a dead tunnel or another port becomes this origin; other links stay", () => {
    expect(previewHref(`${DEAD}/preview/${SID}/specter-stroke/index.html`, "http://localhost:3123")).toBe(`http://localhost:3123/preview/${SID}/specter-stroke/index.html`);
    expect(previewHref(`http://localhost:3001/preview/${SID}/a.html`, "http://localhost:3123/")).toBe(`http://localhost:3123/preview/${SID}/a.html`);
    expect(previewHref("https://example.com/preview/not-a-uuid/a.html", "http://localhost:3123")).toBe("https://example.com/preview/not-a-uuid/a.html");
    expect(previewHref(`${DEAD}/preview/${SID}/a.html`, "")).toBe(`${DEAD}/preview/${SID}/a.html`);
  });

  it("a relative preview link is a link too, but other relative links stay text", () => {
    expect(parseInline(`[open](/preview/${SID}/a.html)`)).toEqual([{ k: "a", text: "open", href: `/preview/${SID}/a.html` }]);
    expect(parseInline("[x](/etc/passwd)")).toEqual([{ k: "text", text: "[x](/etc/passwd)" }]);
  });
});
