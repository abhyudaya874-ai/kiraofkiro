import { ARTICLES } from "@/lib/newsroom";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // the same in every route handler, so Vercel bundles them into one function that shares memory (docs/DECISIONS.md O83); Hobby's limit

/** The catalog: free articles open, premium ones carry their Standing Promise price. */
export async function GET() {
  return Response.json({
    articles: ARTICLES.map((a) => ({ slug: a.slug, title: a.title, dek: a.dek, premium: a.premium, price: a.price, currency: a.currency, published: a.published })),
  });
}
