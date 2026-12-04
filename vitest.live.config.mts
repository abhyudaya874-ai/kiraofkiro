import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
/** Live build checks (scripts/*.live.ts): real models, a real cloud computer. Never part of npm test. Run: npm run live:build */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  // BUILD_PARALLEL cases at once: each holds a cloud computer (and, via http, a second browser for the check) and spends free-model quota
  test: { include: ["scripts/**/*.live.ts"], testTimeout: 3_600_000, hookTimeout: 120_000, fileParallelism: false, maxConcurrency: Math.max(1, Math.min(6, Number(process.env.BUILD_PARALLEL ?? 2))) },
});
