import { describe, expect, it } from "vitest";

import { squarify } from "./squarify";

describe("squarify", () => {
  it("gives each tile an area proportional to its value", () => {
    const tiles = squarify([{ id: "a", value: 6 }, { id: "b", value: 3 }, { id: "c", value: 1 }], 100, 100);
    const area = (id: string) => {
      const t = tiles.find((x) => x.id === id)!;
      return t.w * t.h;
    };
    expect(area("a")).toBeCloseTo(6000, -1);
    expect(area("b")).toBeCloseTo(3000, -1);
    expect(area("c")).toBeCloseTo(1000, -1);
  });
  it("keeps every tile inside the box", () => {
    const tiles = squarify([5, 4, 3, 2, 1, 1, 0.5].map((value, i) => ({ id: i, value })), 160, 90);
    for (const t of tiles) {
      expect(t.x).toBeGreaterThanOrEqual(-1e-9);
      expect(t.y).toBeGreaterThanOrEqual(-1e-9);
      expect(t.x + t.w).toBeLessThanOrEqual(100 + 1e-9);
      expect(t.y + t.h).toBeLessThanOrEqual(100 + 1e-9);
    }
    expect(tiles.reduce((s, t) => s + t.w * t.h, 0)).toBeCloseTo(10000, 3);
  });
  it("drops zero and negative values", () => {
    expect(squarify([{ value: 0 }, { value: -3 }, { value: 2 }], 10, 10)).toHaveLength(1);
  });
  it("returns nothing for no items", () => {
    expect(squarify([], 10, 10)).toEqual([]);
  });
});
