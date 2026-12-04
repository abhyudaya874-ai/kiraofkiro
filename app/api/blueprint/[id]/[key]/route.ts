import { SCREEN_KEY } from "@/lib/computer/blueprint";
import { getPicture } from "@/lib/computer/blueprint-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit
const ID = /^[0-9a-f-]{36}$/i;

/** One screen's picture of a blueprint (JPEG). The URL carries ?v=<version>, so a redrawn picture is a new URL and the old one may be cached. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; key: string }> }): Promise<Response> {
  const { id, key } = await ctx.params;
  if (!ID.test(id) || !SCREEN_KEY.test(key)) return new Response("not found", { status: 404 });
  const pic = getPicture(id, key);
  if (!pic) return new Response("not drawn", { status: 404 });
  return new Response(new Uint8Array(pic.jpeg), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=7200", "x-content-type-options": "nosniff", "x-robots-tag": "noindex" },
  });
}
