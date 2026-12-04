import { describe, expect, it } from "vitest";
import { approvalMessage, approvalNote, approvedTask, choiceCount, freshApproval, parseApproval, redactSecrets, type Approval } from "./approval";
import type { IdeaSet } from "./ideas";

const spec = { name: "FaxShinigami", focus: "fax machines", blocker: "no fax line", task: "Let a person send a handwritten fax and get one back.", tools: ["terminal" as const] };
const ideas: IdeaSet = {
  original: { title: "Faxi", category: null, summary: "fax to internet bridge", scores: [9, 9, 8, 8, 7, 3, 1] },
  ideas: [
    { title: "Ouija Inbox", category: "Costume Contest", pitch: "a spirit board that spells out your mail", keeps: "one-shot requests", changes: "no fax line", builtWith: "canvas and our models", scores: [7, 8, 5, 7, 6, 10, 10] },
    { title: "Telegraph From Beyond", category: "Resurrection", pitch: "morse taps become messages", keeps: "old tech for people who trust it", changes: "morse instead of fax", builtWith: "Web Audio", scores: [8, 7, 6, 7, 6, 8, 10] },
  ],
  round: 0,
  seen: ["Ouija Inbox", "Telegraph From Beyond"],
};
const choose: Approval = {
  kind: "choose", at: 1000, palId: "custom-FaxShinigami-2", spec, question: "There is no fax line here. Which stand-in?",
  options: [{ title: "Fax emulator", how: "a page where you draw the sheet", tradeoff: "not a real phone line" }, { title: "Upload a scan", how: "a photo of the page" }],
  recommend: 1, hardware: true, done: ["wrote fax/index.html"], ideas,
};
const key: Approval = { ...choose, kind: "key", options: [], recommend: 0, hardware: false, key: { service: "ElevenLabs", env: "ELEVENLABS_API_KEY", base: "https://api.elevenlabs.io", auth: "header:xi-api-key" }, question: "the narrator needs a real voice" };

describe("the person's answer to a choice", () => {
  it.each([
    ["2", { kind: "pick", index: 2 }],
    ["option 1", { kind: "pick", index: 1 }],
    ["#2 please", { kind: "pick", index: 2, extra: "please" }],
    ["the second one", { kind: "pick", index: 2 }],
    ["yes", { kind: "pick", index: 1 }],
    ["ok", { kind: "pick", index: 1 }],
    ["yes, 2", { kind: "pick", index: 2 }],
    ["approve", { kind: "pick", index: 1 }],
    ["use the fax emulator", { kind: "pick", index: 1 }],
  ])("%s", (reply, want) => expect(parseApproval(reply, choose)).toMatchObject(want));
  it("numbers the reimagined ideas after the options", () => {
    expect(choiceCount(choose)).toBe(4);
    expect(parseApproval("3", choose)).toMatchObject({ kind: "idea", index: 1 });
    expect(parseApproval("4. sounds fun", choose)).toMatchObject({ kind: "idea", index: 2, extra: "sounds fun" });
    expect(parseApproval("the Ouija Inbox one", choose)).toMatchObject({ kind: "idea", index: 1 });
  });
  it("asks for new ideas", () => {
    for (const r of ["more ideas", "regenerate", "give me better ideas", "new ideas please", "again"]) expect(parseApproval(r, choose).kind, r).toBe("regenerate");
  });
  it("without ideas, 'more ideas' is the person's own words", () => {
    expect(parseApproval("more ideas", { ...choose, ideas: undefined }).kind).toBe("other");
  });
  it("a number past the list is not a choice", () => expect(parseApproval("7", choose).kind).toBe("other"));
  it.each(["no", "neither, skip the fax part", "none"])("%s is no", (r) => expect(parseApproval(r, choose).kind).toBe("reject"));
  it("anything else is their own idea", () => expect(parseApproval("make it a carrier pigeon instead", choose)).toEqual({ kind: "other", text: "make it a carrier pigeon instead" }));
});

describe("the person's answer to a key request", () => {
  it("takes a pasted key", () => {
    expect(parseApproval("sk_abcdef0123456789abcdef", key)).toEqual({ kind: "key", value: "sk_abcdef0123456789abcdef" });
    expect(parseApproval("here is my key: 'xi-0123456789abcdefABCDEF'", key)).toEqual({ kind: "key", value: "xi-0123456789abcdefABCDEF" });
  });
  it("a number picks a reimagined idea instead", () => expect(parseApproval("1", key)).toMatchObject({ kind: "idea", index: 1 }));
  it("no means carry on without it, and yes alone is not a key", () => {
    expect(parseApproval("no", key).kind).toBe("reject");
    expect(parseApproval("yes", key).kind).toBe("other");
  });
  it("never passes a key-looking text on to the planner", () => {
    const r = parseApproval("use this sk-proj-abcdefghijklmnopqrstuvwx for openai", key);
    expect(r.kind === "other" && r.text).not.toContain("sk-proj-abcdef");
  });
});

describe("what the person is told", () => {
  it("numbers the options, marks the recommended one, then offers reimagined ideas with how much each keeps", () => {
    const m = approvalMessage(choose);
    expect(m).toContain("FaxShinigami needs your decision");
    expect(m).toContain("1. **Fax emulator** (recommended)");
    expect(m).toContain("software stand-ins");
    expect(m).toMatch(/3\. \*\*Ouija Inbox\*\* _\(Costume Contest, keeps \d+% of the original, no key needed\)_/);
    expect(m).toContain('"more ideas"');
  });
  it("a key request says where the key goes and that no model sees it", () => {
    const m = approvalMessage(key);
    expect(m).toContain("api.elevenlabs.io");
    expect(m).toContain("never shown to any AI model");
    expect(m).toContain("Or reimagine it");
  });
});

describe("after the answer", () => {
  it("the shinigami continues with the choice and what it had done", () => {
    const t = approvedTask(choose, { index: 2, extra: "" });
    expect(t).toContain("option 2: Upload a scan");
    expect(t).toContain("wrote fax/index.html");
    expect(t).toContain(spec.task);
  });
  it("after a key, the shinigami is told it will never see it", () => expect(approvedTask(key, { key: true })).toContain("You never see it"));
  it("a no reaches the planner as a note to re-plan", () => expect(approvalNote(choose, { kind: "reject", extra: "" })).toContain("said NO"));
  it("expires after half an hour", () => {
    expect(freshApproval(choose, 1000 + 29 * 60_000)).toBe(choose);
    expect(freshApproval(choose, 1000 + 31 * 60_000)).toBeNull();
  });
});

describe("redactSecrets", () => {
  it.each(["sk-proj-abcdefghijklmnopqrstuvwxyz", "sk_test_abcdefghijklmnop1234", "AIzaSyA1234567890abcdefghijklmnopqrstuv", "gsk_abcdefghijklmnopqrstuvwx", "nvapi-abcdefghijklmnopqrstuvwxyz"])("masks %s", (s) => expect(redactSecrets(`my key is ${s} ok`)).toBe("my key is [secret removed] ok"));
  it("leaves ordinary text", () => expect(redactSecrets("build me a skeleton crew app")).toBe("build me a skeleton crew app"));
});
