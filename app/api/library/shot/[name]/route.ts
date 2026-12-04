import { builtShot } from "@/lib/library-built";
export const runtime = "nodejs";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

/** The screenshot the build check took of a rebuilt winner (docs/winners/<name>.jpg), for its card in the Library. */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }): Promise<Response> {
  const { name } = await ctx.params;
  const jpeg = builtShot(decodeURIComponent(name));
  if (!jpeg) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(jpeg), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
}
