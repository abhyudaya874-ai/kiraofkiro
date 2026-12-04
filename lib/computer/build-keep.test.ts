import { beforeEach, describe, expect, it } from "vitest";
import { pingDue, PING_EVERY_MS } from "@/lib/integrations/kterm";
import { ensureVm } from "./ctx";
import { collect, mkDeps, mkSession, ok, scripted } from "./fakes";
import { runTerminalAgent } from "./terminal-agent";
import { findWorkbench, recordBuild, resetWorkbenches } from "./workbench";

beforeEach(() => resetWorkbenches());

describe("a long build keeps its computer and its files", () => {
  it("a shell command pings the browser at most once a minute", () => {
    expect(pingDue(undefined, 0)).toBe(true);
    expect(pingDue(1000, 1000 + PING_EVERY_MS - 1)).toBe(false);
    expect(pingDue(1000, 1000 + PING_EVERY_MS)).toBe(true);
  });

  it("a new computer gets back the files the team had built", async () => {
    const session = mkSession({ vm: null });
    recordBuild(session.id, "game/index.html", "<h1>game</h1>");
    const written: string[] = [];
    const deps = mkDeps(scripted([]).open, { term: { write: async (_vm, path) => { written.push(path); return ok({ path, created: true, adds: 1, removes: 0, before: "" }); } } });
    const { ev } = await collect(ensureVm({ agent: "terminal-1", session, deps }));
    expect(written).toContain("/workspace/game/index.html");
    expect(ev.some((e) => e.kind === "step" && e.label.startsWith("Restored 1 file"))).toBe(true);
  });

  it("what Mikami writes is served at /preview, and it says where", async () => {
    const model = scripted([JSON.stringify({ action: "write", path: "game/index.html", content: "<h1>boo</h1>" }), JSON.stringify({ action: "finish", summary: "done" })]);
    const session = mkSession();
    const deps = mkDeps(model.open, { term: { write: async (_vm, path) => ok({ path: `/workspace/${path}`, created: true, adds: 1, removes: 0, before: "" }) } });
    await collect(runTerminalAgent({ agent: "terminal-1", session, deps }, "build a page"));
    expect(findWorkbench(session.id)?.build["game/index.html"]).toBe("<h1>boo</h1>");
    expect(model.prompts[1]).toContain("https://app.test/preview/s1/game/index.html");
  });
});
