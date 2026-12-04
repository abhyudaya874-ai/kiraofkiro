import { describe, expect, it } from "vitest";
import { COLS, ROWS, addCell, compose, letterOf, plusSpots, removeCell, roomFor, span, type Cell } from "./idea-grid";

const at = (r: number, c: number): Cell => ({ r, c });
const img = (name: string) => ({ name, id: name });

describe("the idea grid", () => {
  it("starts with the prompt box, which offers a + on its right and one below it", () => {
    expect(plusSpots([at(0, 0)])).toEqual([{ from: at(0, 0), dir: "right", to: at(0, 1) }, { from: at(0, 0), dir: "down", to: at(1, 0) }]);
  });

  it("grows to 2 rows by 3 columns and no further", () => {
    let cells = [at(0, 0)];
    for (let guard = 0; guard < 20 && plusSpots(cells).length; guard++) { const s = plusSpots(cells)[0]; cells = addCell(cells, s.from, s.dir); }
    expect(cells).toHaveLength(ROWS * COLS);
    expect(plusSpots(cells)).toEqual([]);
    expect(addCell(cells, at(0, 2), "right")).toHaveLength(6);
    expect(addCell(cells, at(1, 0), "down")).toHaveLength(6);
  });

  it("a free cell two boxes could open gets one + only", () => {
    const spots = plusSpots([at(0, 0), at(0, 1), at(1, 0)]);
    expect(spots.filter((s) => s.to.r === 1 && s.to.c === 1)).toHaveLength(1);
    expect(new Set(spots.map((s) => `${s.to.r}:${s.to.c}`)).size).toBe(spots.length);
  });

  it("the prompt box cannot be closed; another box closes and the rest keep their places", () => {
    const cells = [at(0, 0), at(0, 1), at(0, 2)];
    expect(removeCell(cells, at(0, 0))).toEqual(cells);
    expect(removeCell(cells, at(0, 1))).toEqual([at(0, 0), at(0, 2)]);
    expect(span([at(0, 0)])).toEqual({ cols: 1, rows: 1 });
    expect(span([at(0, 0), at(1, 2)])).toEqual({ cols: 3, rows: 2 });
  });

  it("two screenshots per box, four in all", () => {
    expect(roomFor({ images: [1] }, 1)).toBe(1);
    expect(roomFor({ images: [] }, 3)).toBe(1);
    expect(roomFor({ images: [], busy: 2 }, 0)).toBe(0);
    expect(roomFor({ images: [1, 2] }, 2)).toBe(0);
  });
});

describe("what the grid sends", () => {
  it("one filled box is a normal message; empty boxes are skipped", () => {
    expect(compose([{ cell: at(0, 0), content: { text: "  ", images: [] } }])).toBeNull();
    expect(compose([{ cell: at(0, 1), content: { text: "", images: [] } }, { cell: at(0, 0), content: { text: "build a pumpkin game", images: [] } }])).toEqual({ message: "build a pumpkin game", images: [], apps: 1 });
  });

  it("two or more are one hybrid, lettered in reading order whatever order they were opened in, with screenshots named after their app", () => {
    const out = compose([
      { cell: at(1, 0), content: { text: "@faxi fax in, fax out", images: [img("x.png")] } },
      { cell: at(0, 0), content: { text: "@spookbnb haunted rentals", images: [] } },
      { cell: at(0, 1), content: { text: "@seance folklore globe", images: [img("y.png"), img("z.png")] } },
    ])!;
    expect(out.apps).toBe(3);
    expect(out.message).toContain("these three apps");
    expect(out.message.indexOf("APP A: @spookbnb")).toBeLessThan(out.message.indexOf("APP B: @seance"));
    expect(out.message).toContain("APP C: @faxi fax in, fax out Screenshots: App C 1.png.");
    expect(out.images.map((i) => i.name)).toEqual(["App B 1.png", "App B 2.png", "App C 1.png"]);
  });

  it("an empty box in between keeps everyone's letter, so the message matches the labels on screen", () => {
    const cells = [at(0, 0), at(0, 1), at(0, 2)];
    expect(cells.map((x) => letterOf(cells, x))).toEqual(["A", "B", "C"]);
    const out = compose([{ cell: at(0, 0), content: { text: "@spookbnb", images: [] } }, { cell: at(0, 1), content: { text: "", images: [] } }, { cell: at(0, 2), content: { text: "@faxi", images: [img("q.png")] } }])!;
    expect(out.message).toContain("these two apps");
    expect(out.message).toContain("APP A: @spookbnb");
    expect(out.message).toContain("APP C: @faxi Screenshots: App C 1.png.");
    expect(out.message).not.toContain("APP B");
    expect(out.images.map((i) => i.name)).toEqual(["App C 1.png"]);
  });
});
