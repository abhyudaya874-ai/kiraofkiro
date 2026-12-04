import { DAY_MS } from "@/lib/budget/daily";
import { allow } from "@/lib/research/rate-limit";
import { applyEdit, draftMessages, drawPrompt, editMessages, editRefusal, fromDraft, readDraft, type Blueprint, type Design, type EditResult, type EditTarget } from "./blueprint";
import { getBlueprint, getPicture, putBlueprint, putPicture } from "./blueprint-store";
import type { Deps } from "./ctx";
import { DESIGN_TOKENS, designFresh, designInstruction, drawnScreens, readDesign } from "./design";
import type { CEvent } from "./events";
import { callModel } from "./model";

/**
 * Drawing up a blueprint and changing it: the model writes the words (lib/computer/blueprint.ts decides what they change), FLUX draws the
 * pictures, and every step is shown as it happens. Used by the chat (runMain, before a build) and by the Battle's review dialog (/api/blueprint).
 */
/** Pictures drawn for everyone in a day: the NVIDIA trial credits are shared by the whole demo. */
export const PICTURES_PER_DAY = 400;

export interface BlueprintCtx {
  agent: string;
  deps: Pick<Deps, "model" | "draw">;
  signal?: AbortSignal;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** How long the pictures of one drawing may take together. A screen not drawn in time keeps an empty frame, so a slow or rate-limited image
 * model never holds the blueprint back. Seen 2026-12-04: a Battle's blueprint took longer than the page waited and the teams built without one. */
export const PICTURE_BUDGET_MS = 80_000;

/** The first draft and its pictures. Null when no model wrote a usable blueprint (the caller builds without one and says so). */
export async function* draftBlueprint(c: BlueprintCtx, o: { request: string; imageNotes: string[]; winners: string; kind: Blueprint["kind"]; teams?: number }): AsyncGenerator<CEvent, Blueprint | null> {
  yield { kind: "step", agent: c.agent, id: "bp-ink", label: "Drawing up the blueprint", state: "running" };
  const t = Date.now();
  const res = yield* callModel(c.agent, draftMessages(o), c.deps.model, { signal: c.signal, maxTokens: 1800, accept: (x) => readDraft(x) !== null });
  const d = res.ok ? readDraft(res.text) : null;
  if (!d) {
    yield { kind: "step", agent: c.agent, id: "bp-ink", label: "Drawing up the blueprint", state: "error", detail: res.ok ? "the draft was not usable" : res.error, ms: Date.now() - t };
    return null;
  }
  yield { kind: "step", agent: c.agent, id: "bp-ink", label: `Drew up "${d.title}": ${plural(d.screens.length, "screen")}`, state: "ok", detail: res.ok ? res.model : undefined, ms: Date.now() - t };
  const b = fromDraft(d, { id: crypto.randomUUID(), kind: o.kind, request: o.request, imageNotes: o.imageNotes, at: c.deps.model.now() });
  putBlueprint(b);
  return yield* drawScreens(c, b, b.screens.map((s) => s.n), false);
}

/**
 * Draws the screens numbered in `which`, all at once. A redraw that fails is given back (it does not count) and the screen keeps its last
 * picture, marked out of date; a first drawing that fails leaves an empty frame. The blueprint is stored with the result.
 */
export async function* drawScreens(c: BlueprintCtx, b: Blueprint, which: readonly number[], counted: boolean): AsyncGenerator<CEvent, Blueprint> {
  if (!which.length) return b;
  putBlueprint(b); // its pictures are stored with it
  const label = !counted ? `Drawing ${plural(which.length, "picture")}` : which.length === 1 ? `Redrawing picture ${which[0]}` : `Redrawing ${plural(which.length, "picture")}`;
  yield { kind: "step", agent: c.agent, id: `bp-draw-${b.redraws}-${which.join("")}`, label, state: "running" };
  const t = Date.now();
  const now = c.deps.model.now();
  const budget = AbortSignal.timeout(PICTURE_BUDGET_MS);
  const sig = c.signal ? AbortSignal.any([c.signal, budget]) : budget;
  // a draw that ignores the signal still cannot hold the blueprint past the budget
  const late = new Promise<{ ok: false; reason: string }>((res) => { const on = () => res({ ok: false, reason: "the picture took too long" }); if (sig.aborted) on(); else sig.addEventListener("abort", on, { once: true }); });
  const results = await Promise.all(which.map(async (n) => {
    const s = b.screens[n - 1];
    if (!allow("blueprint-pictures:day", now, PICTURES_PER_DAY, DAY_MS)) return { n, ok: false as const, reason: "today's picture budget is used up" };
    let r = await Promise.race([c.deps.draw(drawPrompt(b, s), { signal: sig }), late]);
    // a refusal (the model's content filter) or a bad minute: once more, with the softer prompt, before the frame is left empty
    if (!r.ok && !sig.aborted) r = await Promise.race([c.deps.draw(drawPrompt(b, s, true), { signal: sig }), late]);
    return r.ok ? { n, ok: true as const, model: r.data.model, jpeg: r.data.jpeg } : { n, ok: false as const, reason: r.reason };
  }));
  const notes: string[] = [];
  let refund = 0;
  const screens = b.screens.map((s) => {
    const r = results.find((x) => x.n === s.n);
    if (!r) return s;
    if (r.ok) {
      putPicture(b.id, s.key, s.version, Buffer.from(r.jpeg, "base64"));
      return { ...s, drawn: "ok" as const, stale: false };
    }
    if (counted) refund++;
    const prev = getPicture(b.id, s.key);
    notes.push(prev ? `Picture ${s.n} could not be redrawn, so it shows the screen as it was` : `Picture ${s.n} could not be drawn`);
    return prev ? { ...s, version: prev.version, drawn: "ok" as const, stale: true } : { ...s, drawn: "failed" as const };
  });
  const ok = results.filter((r) => r.ok);
  const models = [...new Set(ok.map((r) => (r.ok ? r.model : "")))].join(", ");
  const why = results.find((r) => !r.ok);
  // a redraw that failed is not "redrawn": its line in the changes is replaced by what really happened
  const failed = new Set(results.filter((r) => !r.ok).map((r) => r.n));
  const kept = b.changes.filter((x) => { const m = /^Picture (\d+) redrawn/.exec(x); return !(m && failed.has(Number(m[1]))); });
  const next: Blueprint = { ...b, screens, redraws: Math.max(0, b.redraws - refund), changes: [...kept, ...notes] };
  putBlueprint(next);
  yield { kind: "step", agent: c.agent, id: `bp-draw-${b.redraws}-${which.join("")}`, label: ok.length ? (counted ? `Redrew ${plural(ok.length, "picture")}` : `Drew ${plural(ok.length, "picture")}`) : label, state: ok.length ? "ok" : "error", detail: why && !why.ok ? `${models ? `${models}; ` : ""}${why.reason.slice(0, 160)}` : models, ms: Date.now() - t };
  return next;
}

/** One change the person asked for: the model rewrites the blueprint, the code decides what changed, and the changed pictures are redrawn. */
export async function* reviseBlueprint(c: BlueprintCtx, b: Blueprint, target: EditTarget, wish: string): AsyncGenerator<CEvent, EditResult> {
  const refused = editRefusal(b, target);
  if (refused) return { ok: false, why: refused };
  const label = target.kind === "picture" ? `Reworking picture ${target.n}` : "Rewriting the plan";
  yield { kind: "step", agent: c.agent, id: `bp-edit-${b.planEdits}-${b.redraws}`, label, state: "running", detail: wish.slice(0, 120) };
  const t = Date.now();
  const res = yield* callModel(c.agent, editMessages(b, target, wish), c.deps.model, { signal: c.signal, maxTokens: 1800, accept: (x) => readDraft(x) !== null });
  const r = applyEdit(b, target, wish, res.ok ? res.text : null, c.deps.model.now());
  if (!r.ok) {
    yield { kind: "step", agent: c.agent, id: `bp-edit-${b.planEdits}-${b.redraws}`, label, state: "error", detail: r.why, ms: Date.now() - t };
    return r;
  }
  yield { kind: "step", agent: c.agent, id: `bp-edit-${b.planEdits}-${b.redraws}`, label: `${label}: ${plural(r.blueprint.changes.length, "change")}`, state: "ok", detail: res.ok ? res.model : undefined, ms: Date.now() - t };
  putBlueprint(r.blueprint);
  const drawn = yield* drawScreens(c, r.blueprint, r.redraw, true);
  return { ok: true, blueprint: drawn, redraw: r.redraw };
}

/** Pure. The screens whose first drawing never came (an empty frame, not a stale one): drawing them again is free, it is not a change. */
export const missingScreens = (b: Blueprint): number[] => b.screens.filter((s) => s.drawn === "failed" && !s.stale).map((s) => s.n);

/** Draws the empty frames again. Not counted against the redraws: the person never saw these pictures. */
export async function* drawMissing(c: BlueprintCtx, b: Blueprint): AsyncGenerator<CEvent, Blueprint> {
  const which = missingScreens(b);
  const next = { ...b, changes: b.changes.filter((x) => !/could not be drawn$/.test(x)) };
  return which.length ? yield* drawScreens(c, next, which, false) : b;
}

/** Readings in flight, by blueprint and picture versions: the teams of a Battle that all build one blueprint read its pictures once. */
const reading = new Map<string, Promise<{ design: Design | null; why: string }>>();

/**
 * Reads the approved pictures into a design spec for the builders (they read text only), once per set of pictures: a blueprint whose
 * pictures were read at their current versions is returned as it is. A reading that fails leaves the blueprint without one, and the build
 * follows the plan's words.
 */
export async function* readPictures(c: { agent: string; deps: Pick<Deps, "vision">; signal?: AbortSignal }, b: Blueprint): AsyncGenerator<CEvent, Blueprint> {
  const now = getBlueprint(b.id) ?? b;
  if (designFresh(now)) return now;
  const shown = drawnScreens(now).filter((s) => getPicture(now.id, s.key));
  if (!shown.length) return now;
  const label = `Reading ${plural(shown.length, "picture")} into a design spec`;
  yield { kind: "step", agent: c.agent, id: "bp-read", label, state: "running" };
  const t = Date.now();
  const key = `${now.id}:${shown.map((s) => `${s.key}.${s.version}`).join(",")}`;
  const start = () => {
    const images = shown.map((s) => ({ name: `screen-${s.n}.jpg`, mime: "image/jpeg" as const, data: getPicture(now.id, s.key)!.jpeg.toString("base64") }));
    // shared by every team, so no one team's cancel ends it for the others
    const p = c.deps.vision(images, designInstruction(now, shown), { maxTokens: DESIGN_TOKENS })
      .then((r) => (r.ok ? { design: readDesign(r.data.text, shown, r.data.model), why: "the reading had no usable part" } : { design: null, why: r.reason }))
      .catch((e: unknown) => ({ design: null, why: e instanceof Error ? e.message : "the reading failed" }));
    reading.set(key, p);
    void p.then(() => reading.delete(key));
    return p;
  };
  const joined = reading.get(key);
  let got = await (joined ?? start());
  // the reading this call joined (one started in the background while the person looked) failed: one fresh try of its own
  if (!got.design && joined && !c.signal?.aborted) got = await (reading.get(key) ?? start());
  if (!got.design) {
    yield { kind: "step", agent: c.agent, id: "bp-read", label, state: "error", detail: got.why.slice(0, 160), ms: Date.now() - t };
    return now;
  }
  const next: Blueprint = { ...(getBlueprint(now.id) ?? now), design: got.design };
  putBlueprint(next);
  const read = Object.keys(got.design.screens).length;
  yield { kind: "step", agent: c.agent, id: "bp-read", label: `Read ${plural(read, "picture")} into a design spec`, state: "ok", detail: got.design.model, ms: Date.now() - t };
  return next;
}

/**
 * Starts reading a blueprint's pictures into its design spec in the background, while the person looks at them: by the time they say
 * "summon it", readPictures finds it done (or joins it). Never throws; nothing waits on it.
 */
export function prefetchDesign(deps: Pick<Deps, "vision">, b: Blueprint): void {
  if (!drawnScreens(b).length || designFresh(b)) return;
  void quietly(readPictures({ agent: "main", deps }, b)).catch(() => undefined);
}

/** Runs a generator to its end without showing its events (the review dialog shows only the result). */
export async function quietly<T>(g: AsyncGenerator<CEvent, T>): Promise<T> {
  for (;;) {
    const n = await g.next();
    if (n.done) return n.value;
  }
}
