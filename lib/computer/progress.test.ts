import { describe, expect, it } from "vitest";
import { peekDraft } from "./drafting";
import type { CEvent } from "./events";
import { COMPUTER_MS, buildPhase, currentBar, overallBar, progressBars, ringFor, towards } from "./progress";
import { applyCEvent, newRun, type Run } from "./run";

const play = (prompt: string, events: CEvent[]): Run => events.reduce(applyCEvent, newRun("r", prompt));
const pal: CEvent = { kind: "agent", id: "custom-GhostShinigami-1", role: "custom", title: "GhostShinigami", state: "running" };

describe("what a reply that is still arriving is writing", () => {
  it("names the file a write is filling, and counts only its content", () => {
    const d = peekDraft('{"thought":"ok","action":"write","path":"specter-stroke/index.html","content":"<!doctype html>\\n<html><body>');
    expect(d.label).toBe("Writing specter-stroke/index.html");
    expect(d.chars).toBe("<!doctype html>\n<html><body>".length);
  });

  it("knows the other actions, and falls back before the action has arrived", () => {
    expect(peekDraft('{"action":"run","command":"npm i three').label).toBe("Typing a command: npm i three");
    expect(peekDraft('{"action":"delegate","agent":"terminal","task":"Build').label).toBe("Writing a task for Mikami");
    expect(peekDraft('{"action":"spawn","name":"GestureCamShinigami"').label).toBe("Creating GestureCamShinigami");
    expect(peekDraft('{"action":"answer","text":"Behold').label).toBe("Writing the answer");
    expect(peekDraft('{"thought":"Let me craft this JSON carefully').label).toBe("Deciding the next step");
    expect(peekDraft("").chars).toBe(0);
  });
});

describe("the run keeps the draft only while the reply arrives", () => {
  it("shows it, then drops it when the call is counted, and when the run ends", () => {
    const drafting: CEvent = { kind: "drafting", agent: "custom-GhostShinigami-1", label: "Writing a.html", chars: 900 };
    const r = play("build a pumpkin game", [pal, drafting]);
    expect(r.agents[0].draft).toEqual({ label: "Writing a.html", chars: 900 });
    const counted = applyCEvent(r, { kind: "usage", agent: "custom-GhostShinigami-1", prompt: 1, completion: 1, window: 8000, model: "m", provider: "groq", exact: true });
    expect(counted.agents[0].draft).toBeUndefined();
    expect(applyCEvent(r, { kind: "error", message: "x" }).agents[0].draft).toBeUndefined();
  });
});

describe("the build bar", () => {
  it("is only for builds", () => {
    expect(buildPhase(play("what is a webhook?", [{ kind: "agent", id: "research-1", role: "research", title: "Watari", state: "running" }]))).toBeNull();
    expect(buildPhase(play("build a pumpkin game", [pal]))).toMatchObject({ label: "Planning the build" });
  });

  it("moves forward through the phases and never goes back", () => {
    const steps: CEvent[] = [
      pal,
      { kind: "step", agent: pal.id, id: "vm", label: "Starting a cloud computer", state: "running" },
      { kind: "step", agent: pal.id, id: "vm", label: "Started a cloud computer", state: "ok" },
      { kind: "file", agent: pal.id, id: "f1", path: "/workspace/g/index.html", created: true, adds: 9, removes: 0, preview: "", mode: "write" },
      { kind: "file", agent: pal.id, id: "f2", path: "/workspace/g/app.js", created: true, adds: 9, removes: 0, preview: "", mode: "write" },
      { kind: "step", agent: pal.id, id: "s", label: "Starting a server on :8080", state: "ok" },
      { kind: "step", agent: pal.id, id: "l", label: "Looking at http://localhost:8080", state: "ok" },
      { kind: "answer", delta: "Behold" },
    ];
    const pcts: number[] = [];
    for (let i = 1; i <= steps.length; i++) pcts.push(buildPhase(play("build a pumpkin game", steps.slice(0, i)))!.pct);
    expect([...pcts]).toEqual([...pcts].sort((a, b) => a - b));
    expect(buildPhase(play("build a pumpkin game", steps.slice(0, 5)))!.label).toBe("Writing the app: 2 files so far");
    expect(buildPhase(play("build a pumpkin game", [...steps, { kind: "done", used: [], model: "m", ms: 1 }]))!.pct).toBe(100);
  });
});

describe("the bars on screen", () => {
  it("the cloud computer bar fills with time but never claims to be done", () => {
    const r = play("build a pumpkin game", [pal, { kind: "step", agent: pal.id, id: "vm", label: "Starting a cloud computer", state: "running" }]);
    const id = `computer:${pal.id}:vm`;
    const at = (ms: number) => progressBars(r, 1000 + ms, new Map([[id, 1000]])).find((b) => b.kind === "computer")!;
    expect(at(0).pct).toBe(0);
    expect(at(COMPUTER_MS).pct).toBeGreaterThan(60);
    expect(at(COMPUTER_MS * 10).pct).toBeLessThan(100);
    expect(at(5000).detail).toBe("5 s · usually about 20 s");
  });

  it("a file being written shows its name and its size so far", () => {
    const r = play("build a pumpkin game", [pal, { kind: "drafting", agent: pal.id, label: "Writing specter-stroke/index.html", chars: 3200 }]);
    const b = progressBars(r, 0, new Map()).find((x) => x.kind === "writing")!;
    expect(b).toMatchObject({ label: "GhostShinigami: Writing specter-stroke/index.html", detail: "3.1 KB so far" });
    expect(b.pct).toBeGreaterThan(40);
    expect(b.pct).toBeLessThan(96);
  });

  it("a running command shows how long it has run; nothing shows once the message is over", () => {
    const r = play("build a pumpkin game", [pal, { kind: "term", agent: pal.id, id: "t1", command: "npm install three   # serve :8080", state: "running" }]);
    const b = progressBars(r, 9000, new Map([[`command:${pal.id}:t1`, 1000]])).find((x) => x.kind === "command")!;
    expect(b).toMatchObject({ label: "GhostShinigami: npm install three", detail: "8 s" });
    expect(progressBars(applyCEvent(r, { kind: "done", used: [], model: "m", ms: 1 }), 9000, new Map())).toEqual([]);
  });

  it("a blueprint being drawn up, then its pictures, each get a bar", () => {
    const main: CEvent = { kind: "agent", id: "main", role: "main", title: "Kira", state: "running" };
    const r = play("i want a haunted calculator", [main, { kind: "step", agent: "main", id: "bp-ink", label: "Drawing up the blueprint", state: "running" }]);
    const steps = (x: Run) => progressBars(x, 0, new Map()).filter((b) => b.agent);
    expect(steps(r).map((b) => [b.kind, b.label])).toEqual([["blueprint", "Drawing up the blueprint"]]);
    const r2 = applyCEvent(applyCEvent(r, { kind: "step", agent: "main", id: "bp-ink", label: "Drew up", state: "ok" }), { kind: "step", agent: "main", id: "bp-draw-0-123", label: "Drawing 3 pictures", state: "running" });
    expect(steps(r2).map((b) => b.label)).toEqual(["Drawing 3 pictures"]);
  });

  it("every running message has a ring for the whole of it, and it never goes back when a new shinigami joins", () => {
    const research: CEvent = { kind: "agent", id: "research-1", role: "research", title: "Watari", state: "running" };
    const r = play("what is a webhook?", [research]);
    const one = overallBar(progressBars(r, 0, new Map()))!;
    expect(one).toMatchObject({ kind: "overall", detail: "1 shinigami working, 0 done" });
    const done = applyCEvent(r, { kind: "agent", id: "research-1", role: "research", title: "Watari", state: "ok" });
    const after = overallBar(progressBars(done, 0, new Map()))!;
    expect(after.pct).toBeGreaterThan(one.pct);
    const joined = applyCEvent(done, { kind: "agent", id: "browser-2", role: "browser", title: "Mello", state: "running" });
    expect(overallBar(progressBars(joined, 0, new Map()))!.pct).toBeLessThan(after.pct);
    expect(overallBar(progressBars(joined, 0, new Map(), new Map([["overall", after.pct]])))!.pct).toBe(after.pct);
    expect(overallBar(progressBars(applyCEvent(joined, { kind: "answer", delta: "A webhook" }), 0, new Map()))!.detail).toBe("Writing the answer");
  });

  it("a chat that is drawing its blueprint says so as a whole, and the step gets its own ring", () => {
    const main: CEvent = { kind: "agent", id: "main", role: "main", title: "Kira", state: "running" };
    const r = play("@interactionkit, @spookbnb", [main, { kind: "step", agent: "main", id: "bp-draw-0-12", label: "Drawing 2 pictures", state: "running" }]);
    const bars = progressBars(r, 0, new Map());
    expect(overallBar(bars)).toMatchObject({ kind: "overall", detail: "Drawing the blueprint pictures" });
    expect(currentBar(bars)).toMatchObject({ kind: "blueprint", label: "Drawing 2 pictures" });
  });

  it("any step still running gets a ring after it, and the newest one is the step happening now", () => {
    const browser: CEvent = { kind: "agent", id: "browser-2", role: "browser", title: "Mello", state: "running" };
    const r = play("check the page", [pal, browser,
      { kind: "step", agent: pal.id, id: "s1", label: "Searching \"hand tracking\"", state: "running" },
      { kind: "step", agent: "browser-2", id: "b1", label: "Clicking [0] 🌙", state: "running" }]);
    const seen = new Map([[`step:${pal.id}:s1`, 1000], ["step:browser-2:b1", 4000]]);
    const bars = progressBars(r, 6000, seen);
    expect(ringFor(bars, pal.id)).toMatchObject({ kind: "step", label: 'GhostShinigami: Searching "hand tracking"', detail: "5 s" });
    expect(ringFor(bars, "browser-2")).toMatchObject({ label: "Mello: Clicking [0] 🌙", detail: "2 s" });
    expect(currentBar(bars)?.agent).toBe("browser-2");
    // what a shinigami is writing is its step while the reply arrives
    const writing = applyCEvent(r, { kind: "drafting", agent: pal.id, label: "Writing g/app.js", chars: 2000 });
    expect(ringFor(progressBars(writing, 6000, seen), pal.id)?.kind).toBe("writing");
  });

  it("a shinigami whose model is thinking between steps still has a ring, and the planner thinks only while no shinigami works", () => {
    const main: CEvent = { kind: "agent", id: "main", role: "main", title: "Kira", state: "running" };
    const r = play("build a pumpkin game", [main, pal, { kind: "step", agent: pal.id, id: "r1", label: "Reading g/index.html", state: "running" }, { kind: "step", agent: pal.id, id: "r1", label: "Reading g/index.html", state: "ok" }]);
    const bars = progressBars(r, 0, new Map());
    expect(ringFor(bars, pal.id)).toMatchObject({ kind: "step", label: "GhostShinigami: Thinking about the next step" });
    expect(ringFor(bars, "main")).toBeNull();
    const back = applyCEvent(r, { kind: "agent", id: pal.id, role: "custom", title: "GhostShinigami", state: "ok" });
    expect(ringFor(progressBars(back, 0, new Map()), "main")).toMatchObject({ label: "Thinking about the next step" });
  });

  it("a blueprint's reply says what it is for, not \"Deciding the next step\"", () => {
    const main: CEvent = { kind: "agent", id: "main", role: "main", title: "Kira", state: "running" };
    const r = play("@faxi @bluekai", [main, { kind: "step", agent: "main", id: "bp-ink", label: "Drawing up the blueprint", state: "running" }, { kind: "drafting", agent: "main", label: "Deciding the next step", chars: 1300 }]);
    expect(currentBar(progressBars(r, 0, new Map()))).toMatchObject({ kind: "writing", label: "Drawing up the blueprint", detail: "1.3 KB so far" });
  });

  it("a pipeline build counts its screens, not the dozen files code wrote at once", () => {
    const main: CEvent = { kind: "agent", id: "main", role: "main", title: "Kira", state: "running" };
    const craft: CEvent = { kind: "agent", id: "custom-ScribeShinigami-1", role: "custom", title: "ScribeShinigami", state: "running", parent: "main" };
    const files: CEvent[] = Array.from({ length: 18 }, (_, i) => ({ kind: "file", agent: "main", id: `f${i}`, path: `/workspace/app/f${i}.js`, created: true, adds: 1, removes: 0, preview: "", mode: "write" }));
    const base = play("summon it", [main, { kind: "step", agent: "main", id: "main-summon", label: "Summoning \"X\" as drawn", state: "ok" }, ...files, { kind: "step", agent: "main", id: "main-project", label: "Set up the project: 18 files", state: "ok" }, craft]);
    expect(buildPhase(base)).toMatchObject({ pct: 18, label: "Writing the screens" });
    const two = [1, 2].reduce((r, n) => applyCEvent(r, { kind: "step", agent: craft.id, id: `s${n}`, label: `Wrote screen ${n}: S${n}`, state: "ok" }), base);
    expect(buildPhase(two)).toMatchObject({ pct: 40, label: "Writing the screens: 2 done" });
    const writing = applyCEvent(two, { kind: "step", agent: craft.id, id: "s3", label: "Writing screen 3: S3", state: "running" });
    expect(ringFor(progressBars(writing, 0, new Map()), craft.id)).toMatchObject({ kind: "step", label: "ScribeShinigami: Writing screen 3: S3" });
    const checked = applyCEvent(applyCEvent(two, { kind: "step", agent: "main", id: "d1", label: "Design check: 6/10 on the weakest screen", state: "ok" }), { kind: "step", agent: craft.id, id: "s1-fix", label: "Fixing screen 1: S1", state: "running" });
    expect(buildPhase(checked)).toMatchObject({ pct: 86, label: "Fixing the screens the check found far from their pictures" });
  });

  it("the time curve rises and flattens", () => {
    expect(towards(0, 10)).toBe(0);
    expect(towards(10, 10)).toBeGreaterThan(70);
    expect(towards(20, 10)).toBeGreaterThan(towards(10, 10));
    expect(towards(1e9, 10)).toBe(96);
  });
});
