import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  // `next build` (verify) and `next dev` share .next by default; a build clobbers the dev server's
  // chunk manifests and every page goes unstyled. Give dev its own distDir so the two coexist.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  // Files read from disk at run time. On Vercel a function holds only the files its code is traced to, and public/ is served by the CDN,
  // so these are added to the functions that read them (Render runs from the whole folder and needs none of this).
  outputFileTracingIncludes: {
    "/api/library/prebuilt": ["./public/prebuilt/**/*"],
    "/library": ["./docs/winners/**/*"],
    "/api/library/shot/*": ["./docs/winners/**/*"],
    "/api/promise": ["./lib/verdict.ts"],
  },
};
export default nextConfig;
