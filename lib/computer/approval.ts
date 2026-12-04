import { parseResume } from "@/lib/browse/handoff";
import { keepsPercent, type IdeaSet } from "./ideas";
import type { PalOption, PalSpec } from "./pal-spec";

/** What a key the person gives is for, and the only API origin the relay will send it to. */
export interface KeyAsk {
  service: string;
  env: string;
  base: string;
  auth: "bearer" | `header:${string}`;
}

/**
 * A created shinigami stopped for the person: to choose between options (a software stand-in for hardware, a dropped feature), or to give an API
 * key. Both can carry REIMAGINED ideas: the same spirit, Halloween-ised, needing no key at all. Kept on the session until their next message.
 */
export interface Approval {
  kind: "choose" | "key";
  at: number;
  palId: string;
  spec: PalSpec;
  question: string;
  /** The shinigami's own options, numbered first. */
  options: PalOption[];
  /** 1-based, like the numbers the person sees. 0 for a key request. */
  recommend: number;
  hardware: boolean;
  key?: KeyAsk;
  /** Reimagined ideas, numbered after the options. */
  ideas?: IdeaSet;
  /** What the ideas were drafted from, so "more ideas" can draft a new round without the shinigami. */
  draft?: { project: string; blocker: string; missing: string; available: string };
  /** What the shinigami had already done, so it continues instead of starting over. */
  done: string[];
}

export const APPROVAL_TTL_MS = 30 * 60_000;
export const freshApproval = (a: Approval | undefined, now: number): Approval | null => (a && now - a.at <= APPROVAL_TTL_MS ? a : null);

export type ApprovalReply =
  | { kind: "pick"; index: number; extra: string }
  | { kind: "idea"; index: number; extra: string }
  | { kind: "regenerate"; extra: string }
  | { kind: "key"; value: string }
  | { kind: "reject"; extra: string }
  | { kind: "other"; text: string };

const REJECT = /^\s*(?:no|nope|nah|reject(?:ed)?|none|neither|cancel|stop|skip|don'?t|do not)\b(?!\s+(?:key|keys)\b)[\s,.:;!\-–—]*/i;
const APPROVE = /^\s*(?:approve[ds]?|accept(?:ed)?|(?:the\s+)?recommended(?:\s+one)?|your\s+pick|go\s+with\s+(?:it|that|yours|the\s+recommended(?:\s+one)?))\b[\s,.:;!\-–—]*/i;
const REGEN = /^\s*(?:regenerate|re-?roll|re-?draft|redo(?:\s+the)?\s+ideas|(?:give\s+me\s+|show\s+me\s+)?(?:more|new|other|better|different|fresh)\s+ideas|try\s+(?:other|different)\s+ideas|more\s+options|again)\b[\s,.:;!\-–—]*/i;
const NUMBER = /^\s*(?:option|choice|idea|number|#)?\s*([1-9])(?!\d|\.\d)\b[\s,.:;!)\-–—]*/i;
const ORDINAL: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7 };
const ORDINAL_RE = /^\s*(?:the\s+)?(first|second|third|fourth|fifth|sixth|seventh)(?:\s+(?:one|option|idea))?\b[\s,.:;!\-–—]*/i;
/** A pasted key: one token, no spaces, long enough not to be a word. */
const KEYLIKE = /^[A-Za-z0-9_\-.:~+/=]{16,400}$/;

/** Pure. How many numbered choices the person sees: the shinigami's options, then the reimagined ideas. */
export const choiceCount = (a: Pick<Approval, "options" | "ideas">): number => a.options.length + (a.ideas?.ideas.length ?? 0);

/**
 * Pure. What the person's reply means: a number (an option, or an idea after the options), yes to the recommended option, "more ideas" for a
 * new round of drafts, the key itself (for a key request), no, the name of one option or idea, or anything else (their own words, which go
 * to the planner as they are).
 */
export function parseApproval(reply: string, a: Pick<Approval, "kind" | "options" | "recommend" | "ideas">): ApprovalReply {
  const text = reply.trim();
  const total = choiceCount(a);
  const asChoice = (index: number, extra: string): ApprovalReply => (index <= a.options.length ? { kind: "pick", index, extra } : { kind: "idea", index: index - a.options.length, extra });
  const numbered = (s: string): { index: number; extra: string } | null => {
    const n = NUMBER.exec(s) ?? ORDINAL_RE.exec(s);
    if (!n) return null;
    const index = /^\d$/.test(n[1]) ? Number(n[1]) : ORDINAL[n[1].toLowerCase()];
    return index >= 1 && index <= total ? { index, extra: s.slice(n[0].length).trim() } : null;
  };
  const n = numbered(text);
  if (n) return asChoice(n.index, n.extra);
  const regen = REGEN.exec(text);
  if (regen && a.ideas) return { kind: "regenerate", extra: text.slice(regen[0].length).trim().slice(0, 300) };
  if (a.kind === "key") {
    const bare = text.replace(/^(?:here(?:'s| is)?(?: the| my)? key:?|(?:the\s+)?key(?:\s+is)?:?)\s*/i, "").replace(/^["'`]|["'`]$/g, "");
    if (KEYLIKE.test(bare)) return { kind: "key", value: bare };
  }
  const no = REJECT.exec(text);
  if (no) return { kind: "reject", extra: text.slice(no[0].length).trim() };
  if (a.recommend > 0) {
    const yes = APPROVE.exec(text);
    if (yes) return { kind: "pick", index: a.recommend, extra: text.slice(yes[0].length).trim() };
    const go = parseResume(text);
    // "yes, 2" and "ok the third one" choose that one; a plain "yes" takes the recommended option
    if (go.resume) {
      const k = numbered(go.extra);
      return k ? asChoice(k.index, k.extra) : { kind: "pick", index: a.recommend, extra: go.extra };
    }
  }
  // the reply names exactly one option or idea ("use the emulator", "the Ouija one")
  const low = text.toLowerCase();
  const titles = [...a.options.map((o) => o.title), ...(a.ideas?.ideas.map((i) => i.title) ?? [])];
  const named = titles.map((t, i) => ({ i: i + 1, t: t.toLowerCase() })).filter((o) => o.t.length >= 4 && low.includes(o.t));
  if (named.length === 1 && text.length <= 240) return asChoice(named[0].i, "");
  return { kind: "other", text: redactSecrets(text).slice(0, 1000) };
}

const hostOf = (base: string): string => {
  try {
    return new URL(base).host;
  } catch {
    return base;
  }
};

/** Pure. The reimagined ideas as numbered lines, starting after the shinigami's own options. */
function ideaLines(a: Approval): string[] {
  const set = a.ideas;
  if (!set) return [];
  return set.ideas.map((i, k) => `${a.options.length + k + 1}. **${i.title}** _(${i.category}, keeps ${keepsPercent(set.original.scores, i.scores)}% of the original, no key needed)_: ${i.pitch}`);
}

/** Pure. What Kira says when a shinigami needs the person. Written in code, so it reads the same every time and always says how to answer. */
export function approvalMessage(a: Approval): string {
  const ideas = ideaLines(a);
  const reborn = ideas.length ? `\n\n**Or reimagine it** with no key at all${a.ideas!.round ? ` (round ${a.ideas!.round + 1} of ideas)` : ""}:\n${ideas.join("\n")}` : "";
  const more = ideas.length ? ', "more ideas" for new drafts' : "";
  if (a.kind === "key" && a.key) {
    const pick = ideas.length ? "reply with an idea's number, " : "";
    return `${a.spec.name} needs a key for ${a.key.service} to go on. ${a.question}\n\n**Give a key:** paste it as your whole reply. It stays in this server's memory for a few hours, is never shown to any AI model, and is only ever sent to ${hostOf(a.key.base)}.${reborn}\n\nPaste a key, ${pick}${more ? `say "more ideas" for new drafts, ` : ""}or reply "no" and the team carries on without ${a.key.service}.`;
  }
  const lines = a.options.map((o, i) => `${i + 1}. **${o.title}**${i + 1 === a.recommend ? " (recommended)" : ""}: ${o.how}${o.tradeoff ? ` _Trade-off: ${o.tradeoff}_` : ""}`);
  const why = a.hardware ? "\n\nThis needs hardware the cloud computer does not have, so these are software stand-ins:" : "";
  return `${a.spec.name} needs your decision before it builds on it. ${a.question}${why}\n\n${lines.join("\n")}${reborn}\n\nReply with a number to choose, "yes" for the recommended one (${a.recommend})${more}, "no" to drop it, or say what you want instead.`;
}

/** Pure. The task the shinigami gets back once the person chose an option, or gave the key it asked for. (A reimagined idea uses reimaginedTask.) */
export function approvedTask(a: Approval, pick: { index: number; extra: string } | { key: true }): string {
  const done = a.done.length ? `Already done (do not redo it): ${a.done.join("; ")}` : "";
  if ("key" in pick) {
    return [
      "CONTINUING AFTER THE PERSON GAVE THE KEY.",
      `They gave the ${a.key?.service ?? "service"} key you asked for. You never see it: the app you build calls KEY RELAY (in your prompt) for ${a.key?.env ?? "it"}, and the relay adds the key on the server.`,
      done,
      "Do not ask for it again.",
      `YOUR ORIGINAL TASK: ${a.spec.task}`,
    ].filter(Boolean).join("\n");
  }
  const o = a.options[pick.index - 1];
  return [
    "CONTINUING AFTER THE PERSON CHOSE.",
    `You asked: ${a.question}`,
    `They chose option ${pick.index}: ${o.title}. ${o.how}`,
    pick.extra ? `They added: "${pick.extra}"` : "",
    done,
    "Do not ask the same question again. Build on their choice, and say in your summary which stand-in was used and why. If their choice means a service key is needed, ask for it with need_key.",
    `YOUR ORIGINAL TASK: ${a.spec.task}`,
  ].filter(Boolean).join("\n");
}

/** Pure. For the planner when the person said no or answered with their own words: what was asked, and their reply, so it can re-plan. */
export function approvalNote(a: Approval, reply: Extract<ApprovalReply, { kind: "reject" | "other" }>): string {
  const asked = a.kind === "key"
    ? `${a.spec.name} (${a.spec.focus}) asked the person for a ${a.key?.service ?? "service"} key.`
    : `${a.spec.name} (${a.spec.focus}) asked the person: ${a.question} Options were: ${a.options.map((o, i) => `${i + 1}. ${o.title}`).join("; ")}.`;
  return reply.kind === "reject"
    ? `${asked} The person said NO${reply.extra ? `: "${reply.extra}"` : "."} ${a.kind === "key" ? `Carry on without ${a.key?.service ?? "it"}: use a free stand-in or leave that part out and say so.` : "Do not build any of those. Tell the person what is left out and continue with the rest of the project, or create a shinigami with a different approach if their words suggest one."}`
    : `${asked} The person answered in their own words: "${reply.text}". Follow what they said: re-create ${a.spec.name} (spawn with the same name) with a task that uses their idea, or change the plan.`;
}

const SECRET = /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|nvapi-[A-Za-z0-9_-]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|tvly-[A-Za-z0-9-]{16,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,})/g;
/** Pure. A message with anything that looks like an API key masked, so a key pasted at the wrong moment never reaches a model or the history. */
export const redactSecrets = (text: string): string => text.replace(SECRET, "[secret removed]");
