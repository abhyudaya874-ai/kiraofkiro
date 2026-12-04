import { activityRows } from "@/lib/integrations/paypal-activity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

/** Read-only PayPal activity feed for the Studio board. Degraded = [] plus x-degraded, never an error. */
export async function GET(): Promise<Response> {
  const r = await activityRows(AbortSignal.timeout(15_000));
  if (!r.ok) return Response.json([], { headers: { "x-degraded": r.reason } });
  return Response.json(r.data);
}
