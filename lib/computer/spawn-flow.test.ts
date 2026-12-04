import { beforeEach, describe, expect, it } from "vitest";
import type { CEvent } from "./events";
import { collect, mkDeps, mkSession, scripted } from "./fakes";
import { WAITING_FOR_YOU, runMain } from "./main-agent";
import { resetCooldowns } from "./model";
import { findWorkbench, resetWorkbenches } from "./workbench";

// These runs start after the person agreed what to build: the blueprint that comes first in a watched chat is tested in blueprint.test.ts.
const input = (prompt: string) => ({ prompt, attachments: [], path: "/", pageContext: null, interactive: true, blueprintFirst: false });
const spawnTts = JSON.stringify({ action: "spawn", name: "GhostVoiceShinigami", focus: "text to speech narration", blocker: "Frankenbook used ElevenLabs and we have no key", task: "Make the storybook narrate itself in a spooky voice.", tools: ["terminal", "look"] });
const needKey = JSON.stringify({ action: "need_key", service: "ElevenLabs", env: "ELEVENLABS_API_KEY", why: "the original used ElevenLabs voices" });
const ideas = JSON.stringify({
  original: { title: "Frankenbook", category: "Frankenstein", summary: "narrated AI storybooks", scores: [9, 8, 7, 9, 8, 6, 2] },
  ideas: [
    { title: "Whisper Tales", category: "Costume Contest", pitch: "a candle-lit storybook read by the browser's own voice", keeps: "a narrated story", changes: "speechSynthesis instead of ElevenLabs", builtWith: "speechSynthesis", scores: [8, 8, 7, 8, 6, 9, 10] },
    { title: "Bone Radio", category: "Resurrection", pitch: "a 1930s radio drama tuned with a dial", keeps: "stories read aloud", changes: "a radio instead of a book", builtWith: "Web Audio and speechSynthesis", scores: [6, 7, 6, 7, 6, 9, 10] },
  ],
});
const kinds = (ev: CEvent[]) => ev.map((e) => e.kind);

beforeEach(() => {
  resetCooldowns();
  resetWorkbenches();
});

describe("the planner creates a shinigami for a blocker", () => {
  it("names it, runs it as its own row, and answers with what it found", async () => {
    const model = scripted([spawnTts, JSON.stringify({ action: "finish", summary: "Narration works with speechSynthesis at a low pitch." }), JSON.stringify({ action: "answer", text: "GhostVoiceShinigami made the book narrate itself." })]);
    const session = mkSession();
    const { ev } = await collect(runMain(session, input("Rebuild Frankenbook"), mkDeps(model.open)));
    expect(ev.find((e) => e.kind === "agent" && e.role === "custom")).toMatchObject({ title: "GhostVoiceShinigami", parent: "main" });
    expect(model.prompts[2]).toContain("Narration works with speechSynthesis");
    expect(model.prompts[0]).toContain("KIROWEEN WINNERS THE REQUEST NAMES");
    expect(model.prompts[0]).toContain("Frankenbook (entered Frankenstein)");
    expect(session.pals?.[0]).toMatchObject({ name: "GhostVoiceShinigami", summary: "Narration works with speechSynthesis at a low pitch." });
    expect(ev.at(-1)).toMatchObject({ kind: "done" });
  });

  it("pauses the whole run when the shinigami needs a key, offering reimagined ideas", async () => {
    const model = scripted([spawnTts, needKey, ideas]);
    const session = mkSession();
    const { ev } = await collect(runMain(session, input("Rebuild Frankenbook"), mkDeps(model.open)));
    const answer = ev.filter((e) => e.kind === "answer").map((e) => (e.kind === "answer" ? e.delta : "")).join("");
    expect(answer).toContain("GhostVoiceShinigami needs a key for ElevenLabs");
    expect(answer).toContain("1. **Whisper Tales**");
    expect(ev.at(-1)).toMatchObject({ kind: "done", model: WAITING_FOR_YOU });
    expect(session.approval?.kind).toBe("key");
  });
});

describe("the person's reply continues the shinigami", () => {
  async function paused() {
    const session = mkSession();
    await collect(runMain(session, input("Rebuild Frankenbook"), mkDeps(scripted([spawnTts, needKey, ideas]).open)));
    return session;
  }

  it("a pasted key is stored for the relay and never reaches a model or the history", async () => {
    const session = await paused();
    const model = scripted([JSON.stringify({ action: "finish", summary: "Narration now uses the relay." }), JSON.stringify({ action: "answer", text: "Done." })]);
    const secret = "sk_0123456789abcdefABCDEF";
    await collect(runMain(session, input(secret), mkDeps(model.open)));
    expect(findWorkbench(session.id)?.keys.ELEVENLABS_API_KEY).toMatchObject({ value: secret, base: "https://api.elevenlabs.io" });
    expect(model.prompts.join("\n")).not.toContain(secret);
    expect(JSON.stringify(session.history)).not.toContain(secret);
    expect(model.prompts[0]).toContain("CONTINUING AFTER THE PERSON GAVE THE KEY");
  });

  it("picking a reimagined idea builds it, then shows a radar against the original", async () => {
    const session = await paused();
    const model = scripted([JSON.stringify({ action: "finish", summary: "Whisper Tales is served." }), JSON.stringify({ action: "answer", text: "Whisper Tales is live." })]);
    const { ev } = await collect(runMain(session, input("1"), mkDeps(model.open)));
    expect(model.prompts[0]).toContain("Build this: Whisper Tales (Costume Contest)");
    const chart = ev.find((e): e is Extract<CEvent, { kind: "chart" }> => e.kind === "chart");
    expect(chart?.spec).toMatchObject({ type: "radar", y: ["Original: Frankenbook", "Built: Whisper Tales"] });
    expect(session.files["artifacts/reimagined.csv"]).toContain('"Runs with no keys",2,10');
    expect(model.prompts[1]).toContain("| Runs with no keys | 2 | 10 |");
    expect(kinds(ev)).toContain("done");
  });

  it("'more ideas' drafts a new round, avoiding the old titles, and asks again", async () => {
    const session = await paused();
    const fresh = JSON.stringify({ ...JSON.parse(ideas), ideas: [{ ...JSON.parse(ideas).ideas[0], title: "Coffin FM" }, { ...JSON.parse(ideas).ideas[1], title: "Moth Choir" }] });
    const model = scripted([fresh]);
    const { ev } = await collect(runMain(session, input("more ideas"), mkDeps(model.open)));
    expect(model.prompts[0]).toContain("Do NOT repeat these: Whisper Tales; Bone Radio");
    expect(session.approval?.ideas).toMatchObject({ round: 1, ideas: [{ title: "Coffin FM" }, { title: "Moth Choir" }] });
    expect(ev.find((e) => e.kind === "approval")).toMatchObject({ round: 1 });
    expect(ev.at(-1)).toMatchObject({ kind: "done", model: WAITING_FOR_YOU });
  });

  it("no goes back to the planner as a note", async () => {
    const session = await paused();
    const model = scripted([JSON.stringify({ action: "answer", text: "Skipping the voice." })]);
    await collect(runMain(session, input("no"), mkDeps(model.open)));
    expect(model.prompts[0]).toContain("The person said NO");
    expect(session.approval).toBeUndefined();
  });
});
