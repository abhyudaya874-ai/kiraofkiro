import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CHECKS_VERSION } from "@/lib/computer/acceptance";

/**
 * Server only. Which winners (and hybrid pairs) have already been rebuilt and passed the automatic browser check, from the committed scoreboard
 * (docs/winners/scoreboard.json, written by scripts/winners-scoreboard.mts after npm run live:build). Only rows graded under the current checks
 * count. A missing or unreadable scoreboard means nothing is marked built; it never throws.
 */
export interface BuiltRow { status: "pass" | "fail"; score: number; picture: string | null }

const ROOT = process.cwd();
export const SHOT_NAME = /^[a-z0-9+_-]{1,80}\.jpg$/;

export function builtRows(): Record<string, BuiltRow> {
  try {
    const path = join(ROOT, "docs/winners/scoreboard.json");
    if (!existsSync(path)) return {};
    const board = JSON.parse(readFileSync(path, "utf8")) as { checksVersion?: number; rows?: { name: string; status: string; score?: number; picture?: string | null }[] };
    if (board.checksVersion !== CHECKS_VERSION || !Array.isArray(board.rows)) return {};
    const out: Record<string, BuiltRow> = {};
    for (const r of board.rows) {
      if (r.status !== "pass" && r.status !== "fail") continue;
      out[r.name] = { status: r.status, score: typeof r.score === "number" ? r.score : 0, picture: r.picture && SHOT_NAME.test(r.picture) ? r.picture : null };
    }
    return out;
  } catch {
    return {};
  }
}

/** A committed screenshot of a checked build, or null (the name is checked against a strict pattern, so no path can climb out). */
export function builtShot(name: string): Buffer | null {
  if (!SHOT_NAME.test(name)) return null;
  const path = join(ROOT, "docs/winners", name);
  try {
    return existsSync(path) ? readFileSync(path) : null;
  } catch {
    return null;
  }
}
