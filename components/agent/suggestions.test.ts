import { describe, expect, it } from "vitest";
import { asksForSchedule } from "@/lib/automations/core";
import { MODE_KINDS } from "@/lib/arena/mode";
import { defaultPlan, planProblems } from "@/lib/arena/plan";
import { mentionedWinners } from "@/lib/computer/mentions";
import { AgentBody } from "@/lib/computer/request";
import { SUGGESTIONS_BY_MODE, SUGGESTION_CAPTION, startsAtOnce, suggestionsFor } from "./suggestions";

describe("suggestions for every mode", () => {
  it("each mode has some, and a Battle and a Loop have at least five", () => {
    for (const k of MODE_KINDS) expect(suggestionsFor(k).length).toBeGreaterThanOrEqual(5);
  });
  it.each(MODE_KINDS)("%s: each is a real message the server would accept, and none repeats", (k) => {
    const texts = suggestionsFor(k).map((s) => s.text);
    expect(new Set(texts).size).toBe(texts.length);
    for (const t of texts) {
      expect(t.length).toBeGreaterThanOrEqual(30);
      expect(AgentBody.safeParse({ message: t }).success, t).toBe(true);
    }
  });
  it("no suggestion is offered in two modes: each mode shows what only it does well", () => {
    const all = MODE_KINDS.flatMap((k) => suggestionsFor(k).map((s) => s.text));
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("chat suggestions", () => {
  it("none asks for anything to repeat, so a click never creates an automation", () => {
    for (const s of SUGGESTIONS_BY_MODE.chat) expect(asksForSchedule(s.text), s.text).toBe(false);
  });
  it("every @name is a real Kiroween winner, and at least three suggestions use one: the library is the hook", () => {
    for (const s of SUGGESTIONS_BY_MODE.chat) expect(mentionedWinners(s.text).length, s.text).toBe((s.text.match(/(^|\s)@[a-z0-9-]+/gi) ?? []).length);
    expect(SUGGESTIONS_BY_MODE.chat.filter((s) => mentionedWinners(s.text).length > 0).length).toBeGreaterThanOrEqual(3);
  });
  it("some combine two winners, and some build from a sentence alone", () => {
    expect(SUGGESTIONS_BY_MODE.chat.some((s) => mentionedWinners(s.text).length >= 2)).toBe(true);
    expect(SUGGESTIONS_BY_MODE.chat.some((s) => mentionedWinners(s.text).length === 0 && /^Build\b/.test(s.text))).toBe(true);
  });
  it("none is about payments: the home screen is for building", () => {
    for (const s of SUGGESTIONS_BY_MODE.chat) expect(s.text, s.text).not.toMatch(/paypal|stripe|square|promise|paywall|checkout/i);
  });
});

describe("battle suggestions", () => {
  it("are questions or predictions teams can disagree about, not tasks", () => {
    for (const s of SUGGESTIONS_BY_MODE.battle) expect(s.text, s.text).toMatch(/\?/);
  });
  it("each makes a plan the Battle accepts, for every team count", () => {
    for (const s of SUGGESTIONS_BY_MODE.battle) for (const n of [2, 3, 4, 6]) expect(planProblems(defaultPlan("battle", n, { question: s.text.slice(0, 300) })), `${n}: ${s.text}`).toEqual([]);
  });
  it("none is about payments: the home screen is for building", () => {
    for (const s of SUGGESTIONS_BY_MODE.battle) expect(s.text, s.text).not.toMatch(/paypal|stripe|square|promise|paywall|checkout|refund/i);
  });
});

describe("loop suggestions", () => {
  it("none is about payments: the home screen is for building", () => {
    for (const s of SUGGESTIONS_BY_MODE.loop) expect(s.text, s.text).not.toMatch(/paypal|stripe|square|promise|paywall|checkout|refund|micropayment/i);
  });
  it("each names how it will be pushed round after round, which is what a Loop is for", () => {
    for (const s of SUGGESTIONS_BY_MODE.loop) expect(s.text, s.text).toMatch(/\b(each round|every round|one in each round|round)\b/i);
  });
  it("each makes a plan the Loop accepts, for every round count", () => {
    for (const s of SUGGESTIONS_BY_MODE.loop) for (const n of [2, 3, 5, 6]) expect(planProblems(defaultPlan("loop", n, { question: s.text.slice(0, 300) })), `${n}: ${s.text}`).toEqual([]);
  });
});

describe("what a click does", () => {
  it("a chat starts at once; a Battle or Loop only fills the box, because it opens several cloud computers", () => {
    expect(startsAtOnce("chat")).toBe(true);
    expect(startsAtOnce("battle")).toBe(false);
    expect(startsAtOnce("loop")).toBe(false);
  });
  it("the captions tell a person what makes a good Battle or Loop; a chat needs none", () => {
    expect(SUGGESTION_CAPTION.chat).toBe("");
    expect(SUGGESTION_CAPTION.battle.length).toBeGreaterThan(20);
    expect(SUGGESTION_CAPTION.loop.length).toBeGreaterThan(20);
  });
});
