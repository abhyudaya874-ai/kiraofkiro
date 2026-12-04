import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PREBUILT, PREBUILT_KIT, findPrebuilt, prebuiltFiles, prebuiltPage, prebuiltWinners } from "./prebuilt";
import { WINNERS } from "./winners";

const pub = (f: string) => join(process.cwd(), "public", f);
const read = (f: string) => readFileSync(pub(f), "utf8");

describe("the ready-made hybrids", () => {
  it("are 10 to 12 hybrids of 2, 4 or 6 different winners, every size present", () => {
    expect(PREBUILT.length).toBeGreaterThanOrEqual(10);
    expect(PREBUILT.length).toBeLessThanOrEqual(12);
    expect(new Set(PREBUILT.map((p) => p.id)).size).toBe(PREBUILT.length);
    for (const p of PREBUILT) {
      expect([2, 4, 6], p.id).toContain(p.winners.length);
      expect(new Set(p.winners).size, p.id).toBe(p.winners.length);
      expect(prebuiltWinners(p).length, p.id).toBe(p.winners.length);
    }
    for (const n of [2, 4, 6]) expect(PREBUILT.some((p) => p.winners.length === n), `${n}`).toBe(true);
    expect(WINNERS.length).toBeGreaterThan(0);
  });
  it.each(PREBUILT.map((p) => p.id))("%s is a React app on THE KIT, with a picture for its card", (id) => {
    for (const f of prebuiltFiles(id)) expect(existsSync(pub(f)), f).toBe(true);
    expect(existsSync(pub(`prebuilt/${id}/shot.jpg`))).toBe(true);
    const page = read(prebuiltPage(id));
    const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(page)?.[1] ?? "{}") as { imports?: Record<string, string> };
    expect(map.imports?.react).toMatch(/^https:\/\/esm\.sh\/react@19/);
    expect(map.imports?.htm).toMatch(/^https:\/\/esm\.sh\/htm@/);
    expect(page).toContain('<script type="module" src="./app.js"></script>');
    expect(page).toContain("../_kit/kit.css");
    const app = read(`prebuilt/${id}/app.js`);
    expect(app).toContain('from "../_kit/kit.js"');
    expect(app).toMatch(/\bmount\(/);
    // an app imports only the shared kit, never another app (an import would mount that app too)
    for (const m of app.matchAll(/from "([^"]+)"/g)) expect(m[1], m[1]).toMatch(/^\.\.\/_kit\//);
  });
  it("the shared kit fits in one write to the cloud computer each, and every id is found", () => {
    for (const f of PREBUILT_KIT) expect(read(f).length, f).toBeLessThan(60_000);
    expect(findPrebuilt(PREBUILT[0].id)).toBe(PREBUILT[0]);
    expect(findPrebuilt("../../etc/passwd")).toBeUndefined();
  });
});
