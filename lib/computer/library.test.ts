import { describe, expect, it } from "vitest";
import { allTags, filterLibrary, libraryEntries, libraryMessage, MAX_PICK, pickLabel } from "./library";
import { mentionedWinners } from "./mentions";
import { WINNERS } from "./winners";

const byId = (id: string) => WINNERS.find((w) => w.id === id)!;

describe("the library message", () => {
  it("is nothing for an empty pick", () => {
    expect(libraryMessage([])).toBe("");
    expect(pickLabel([])).toBe("Pick a winner");
  });

  it("one winner is a rebuild that @-mentions it", () => {
    const m = libraryMessage([byId("spookbnb")]);
    expect(mentionedWinners(m).map((w) => w.id)).toEqual(["spookbnb"]);
    expect(m).not.toMatch(/HYBRID/i);
    expect(pickLabel([byId("spookbnb")])).toBe("Rebuild SpookBnB");
  });

  it("two to six winners are one hybrid that names them all and fits a message", () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const picked = WINNERS.slice(0, n);
      const m = libraryMessage(picked);
      expect(m.length, `n=${n}`).toBeLessThanOrEqual(2000);
      expect(m).toContain("HAUNTED HYBRID");
      expect(mentionedWinners(m).map((w) => w.id), `n=${n}`).toEqual(picked.map((w) => w.id));
    }
    expect(pickLabel(WINNERS.slice(0, 3))).toMatch(/^Hybrid of 3: /);
  });

  it("never sends more than the cap, even if more are picked", () => {
    const m = libraryMessage(WINNERS.slice(0, 10));
    expect(mentionedWinners(m)).toHaveLength(MAX_PICK);
  });
});

describe("the library listing and its filters", () => {
  const entries = libraryEntries();
  it("has every winner, each with tags drawn from its needs", () => {
    expect(entries).toHaveLength(WINNERS.length);
    expect(entries.find((e) => e.id === "interactionkit")?.tags).toContain("camera");
    expect(entries.find((e) => e.id === "impulsekit")?.tags).toEqual([]);
  });

  it("filters by search, by tag (AND), and by category", () => {
    expect(filterLibrary(entries, "spook", [], null).map((e) => e.id)).toContain("spookbnb");
    const camera3d = filterLibrary(entries, "", ["camera", "3D"], null);
    expect(camera3d.every((e) => e.tags.includes("camera") && e.tags.includes("3D"))).toBe(true);
    expect(camera3d.map((e) => e.id)).toContain("typetodeath");
    expect(filterLibrary(entries, "", [], "Resurrection").every((e) => e.category === "Resurrection")).toBe(true);
    expect(allTags(entries)).toContain("AI");
  });
});
