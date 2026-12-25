import { describe, expect, it } from "vitest";
import { ROOFS } from "@/components/citadel/roofs";
import { recipeOf } from "@/components/citadel/recipes";
import { arrange } from "@/lib/client/city/arrange";
import { designOf, STYLES, styleOf } from "@/lib/client/city/design";
import { districtOf, partsOf, widthOf } from "@/lib/client/city/districts";
import { quarterOf } from "@/lib/client/city/quarters";
import { Model } from "@/lib/client/city/solids";

const ids = Array.from({ length: 60 }, (_, i) => `own-mjk2ab${i.toString(36)}`);
/** One id for every kind of building. */
const each = STYLES.map((style) => ids.find((id) => styleOf(id) === style)!);

function city(id: string, rooms: number[]) {
  const m = new Model();
  districtOf(id).build(m, partsOf(rooms));
  return { m, at: m.geometry().getAttribute("position").array };
}

describe("the building of a book somebody added", () => {
  it("is always the same for the same book", () => {
    for (const id of each) {
      expect(designOf(id)).toEqual(designOf(id));
      expect(city(id, [4, 5, 3]).at).toEqual(city(id, [4, 5, 3]).at);
      expect(widthOf(id, [4, 5, 3])).toBe(widthOf(id, [4, 5, 3]));
    }
  });

  it("is of another kind for each of nine books", () => {
    expect(each.every(Boolean)).toBe(true);
    expect(new Set(each.map((id) => city(id, [4, 5, 3]).at.join())).size).toBe(STYLES.length);
    expect(new Set(each.map((id) => JSON.stringify(ROOFS[recipeOf(id).roofs[1]]("rust", "cream", "sand")))).size).toBe(STYLES.length);
  });

  it("has one window for each idea, inside its own ground, from 1 part to 7 and from 1 idea to 12", () => {
    for (const id of each) for (const rooms of [[1], [12], [2, 1], [4, 5, 3], [1, 12, 1, 12], [12, 12, 12, 12, 12, 12, 12], Array<number>(36).fill(5)]) {
      const { m, at } = city(id, rooms);
      const total = rooms.reduce((a, b) => a + b, 0);
      expect(m.panes.map((p) => p.room).toSorted((a, b) => a - b)).toEqual(Array.from({ length: total }, (_, i) => i));
      expect(new Set(m.panes.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`)).size).toBe(total);
      expect(at.every(Number.isFinite)).toBe(true);
      const half = widthOf(id, rooms) / 2;
      expect(Math.max(...m.panes.map((p) => Math.abs(p.x)))).toBeLessThan(half);
      expect(arrange([{ bookId: id, rooms }], true).slots).toHaveLength(1);
    }
  }, 60_000);

  it("keeps its walls, windows and roofs from close by", () => {
    for (const id of each) {
      const [look, near, flat] = [designOf(id), quarterOf(id), recipeOf(id)];
      expect([near.head, flat.head]).toEqual([look.head, look.head]);
      expect([near.walls, flat.walls]).toEqual([look.walls, look.walls]);
      const m = new Model();
      for (const main of [true, false]) near.roof(m, { index: 0, count: 3, wall: 60, main, out: -1 });
      near.behind?.(m, [{ x: 0, foot: 0, top: 30 }], 30);
      expect(m.geometry().getAttribute("position").array.every(Number.isFinite)).toBe(true);
    }
  });
});
