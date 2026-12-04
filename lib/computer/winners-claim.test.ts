import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECKS_VERSION, HYBRID_PAIRS } from "./acceptance";
import { WINNERS } from "./winners";

/**
 * The README may only claim what the evidence shows. "Every single winner" needs a scoreboard (scripts/winners-scoreboard.mjs) made under
 * the current checks, with every winner passed and its screenshot committed. Any number it states must match the scoreboard.
 */
interface Row { name: string; kind: "winner" | "hybrid"; status: "pass" | "fail" | "not run"; picture: string | null }
interface Board { checksVersion: number; winners: { total: number; passed: number }; hybrids: { total: number; passed: number }; rows: Row[] }

const readme = readFileSync("README.md", "utf8");
const board: Board | null = existsSync("docs/winners/scoreboard.json") ? JSON.parse(readFileSync("docs/winners/scoreboard.json", "utf8")) : null;
const claimsAll = /every\s+single[^.\n]{0,80}kiroween|all\s+(?:60|sixty)\s+(?:of\s+the\s+)?(?:2025\s+)?kiroween\s+winners/i.test(readme);

describe("the README's claim about the Kiroween winners", () => {
  it("claims every winner only with a current scoreboard where all of them passed, with a screenshot each", () => {
    if (!claimsAll) return;
    expect(board, "README claims every winner but docs/winners/scoreboard.json is missing").not.toBeNull();
    expect(board!.checksVersion, "the scoreboard was made under older checks: run npm run live:build again").toBe(CHECKS_VERSION);
    const rows = new Map(board!.rows.filter((r) => r.kind === "winner").map((r) => [r.name, r]));
    for (const w of WINNERS) {
      const r = rows.get(w.id);
      expect(r?.status, `${w.id} has not passed`).toBe("pass");
      expect(r?.picture && existsSync(`docs/winners/${r.picture}`), `${w.id} has no committed screenshot`).toBe(true);
    }
  });

  it("any 'N of the 60 winners' it states is the scoreboard's number", () => {
    const m = /(\d+)\s+of\s+the\s+(\d+)\s+2025\s+Kiroween\s+winners/i.exec(readme);
    if (!m) return;
    expect(board).not.toBeNull();
    expect(Number(m[2])).toBe(WINNERS.length);
    expect(Number(m[1])).toBe(board!.winners.passed);
  });

  it("a scoreboard, when there is one, lists every winner and every hybrid pair", () => {
    if (!board) return;
    const names = new Set(board.rows.map((r) => r.name));
    for (const w of WINNERS) expect(names.has(w.id), w.id).toBe(true);
    for (const [a, b] of HYBRID_PAIRS) expect(names.has(`${a}+${b}`), `${a}+${b}`).toBe(true);
  });
});
