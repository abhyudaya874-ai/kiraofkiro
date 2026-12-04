import { capabilityReport } from "@/lib/integrations/registry";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

/** Which vendors are on right now, and what happens when each is off. Shown on the home page and in Postman. */
export function GET(): Response {
  return Response.json(capabilityReport());
}
