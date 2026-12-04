import { z } from "zod";
import { MAX_SLOTS, MIN_SLOTS } from "@/lib/arena/plan";
import { DAY_MS } from "@/lib/budget/daily";
import { cardOf, MAX_SCREENS } from "@/lib/computer/blueprint";
import { draftBlueprint, drawMissing, missingScreens, quietly, reviseBlueprint } from "@/lib/computer/blueprint-run";
import { getBlueprint, lockBlueprint, unlockBlueprint } from "@/lib/computer/blueprint-store";
import { defaultDeps } from "@/lib/computer/ctx";
import { mentionedWinners } from "@/lib/computer/mentions";
import { modelDepsFor, parseChoice } from "@/lib/computer/models";
import { winnerNotes } from "@/lib/computer/winners";
import { allow } from "@/lib/research/rate-limit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit
const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

const Body = z.discriminatedUnion("action", [
  /** A blueprint for a Battle or Loop that builds an app (a chat draws its own inside the conversation). */
  z.object({ action: z.literal("draft"), kind: z.enum(["battle", "loop"]), n: z.number().int().min(MIN_SLOTS).max(MAX_SLOTS), message: z.string().trim().min(2).max(2000), model: z.unknown().optional() }),
  /** A change the person asked for on the card: one picture (1-based) or the plan. */
  z.object({ action: z.literal("edit"), id: z.string().uuid(), target: z.union([z.literal("plan"), z.number().int().min(1).max(MAX_SCREENS)]), wish: z.string().trim().min(2).max(600), model: z.unknown().optional() }),
  /** Draw again the pictures that never came (free: not a change, not counted). */
  z.object({ action: z.literal("missing"), id: z.string().uuid() }),
]);

/**
 * Blueprints outside a chat turn: the review dialog of a Battle drafts one here, and every card changes its blueprint here, in place, so the
 * person stays on the same card while a picture is redrawn. Returns the card; the pictures are at /api/blueprint/<id>/<screen key>.
 */
export async function POST(req: Request): Promise<Response> {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  const now = Date.now();
  if (!allow(`blueprint:${ipOf(req)}`, now, 8) || !allow(`blueprint-day:${ipOf(req)}`, now, 80, DAY_MS)) return Response.json({ error: "slow down: 8 blueprint changes a minute, 80 a day" }, { status: 429, headers: { "Retry-After": "30" } });
  const b = p.data;
  const deps = { ...defaultDeps, model: modelDepsFor(defaultDeps.model, parseChoice("model" in b ? b.model : undefined)) };
  const ctx = { agent: "main", deps, signal: req.signal };
  if (b.action === "draft") {
    const named = mentionedWinners(b.message).slice(0, 6);
    const bp = await quietly(draftBlueprint(ctx, { request: b.message, imageNotes: [], winners: named.length ? winnerNotes(named) : "", kind: b.kind, teams: b.n }));
    return bp ? Response.json({ blueprint: cardOf(bp) }) : Response.json({ error: "No model could draw up a blueprint just now." }, { status: 502 });
  }
  const bp = getBlueprint(b.id);
  if (!bp) return Response.json({ error: "This blueprint has expired (they last two hours). Send the request again." }, { status: 410 });
  if (!lockBlueprint(b.id)) return Response.json({ error: "The last change is still being drawn." }, { status: 409 });
  try {
    if (b.action === "missing") {
      if (!missingScreens(bp).length) return Response.json({ blueprint: cardOf(bp) });
      const next = await quietly(drawMissing(ctx, bp));
      return missingScreens(next).length ? Response.json({ error: "The picture still could not be drawn. The plan stands without it; try again in a minute.", blueprint: cardOf(next) }, { status: 422 }) : Response.json({ blueprint: cardOf(next) });
    }
    const r = await quietly(reviseBlueprint(ctx, bp, b.target === "plan" ? { kind: "plan" } : { kind: "picture", n: b.target }, b.wish));
    return r.ok ? Response.json({ blueprint: cardOf(r.blueprint) }) : Response.json({ error: r.why, blueprint: cardOf(bp) }, { status: 422 });
  } finally {
    unlockBlueprint(b.id);
  }
}
