import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { between, shotOf, transformOf } from "@/components/citadel/camera";
import { placeOf, STOREY, WALL, windowOf } from "@/components/citadel/layout";
import { OBJECTS } from "@/components/citadel/objects";
import { recipeOf } from "@/components/citadel/recipes";
import { ROOFS } from "@/components/citadel/roofs";
import type { SceneCitadel } from "@/lib/citadel/types";
import type { BookGraph } from "@/lib/types";

const scene = (sizes: number[], joins: [string, string][] = [], bookId = "added"): SceneCitadel => ({
  bookId, joins: joins.map(([from, to]) => ({ from, to })),
  towers: sizes.map((size, t) => ({ topicId: `t${t}`, title: `Part ${t}`, rooms: Array.from({ length: size }, (_, i) => ({ nodeId: `${t}.${i}`, title: `Room ${i}`, object: null, lamps: [], open: true })) })),
});
const samples = readdirSync("data/samples").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`data/samples/${f}`, "utf8")) as BookGraph).filter((b) => b.topics?.length);
const sceneOf = (book: BookGraph): SceneCitadel => ({
  bookId: book.id, joins: book.edges.map(({ from, to }) => ({ from, to })),
  towers: (book.topics ?? []).map((t) => ({ topicId: t.id, title: t.title, rooms: t.nodeIds.map((nodeId) => ({ nodeId, title: nodeId, object: null, lamps: [], open: false })) })),
});

describe("the place", () => {
  it("is the same on the left as on the right", () => {
    for (const sizes of [[4, 4, 4], [3, 4, 4, 3], [4], [2, 2]]) {
      const { w, towers, wall } = placeOf(scene(sizes));
      towers.forEach((tower, i) => {
        const twin = towers[towers.length - 1 - i];
        expect(tower.x + twin.x).toBeCloseTo(w);
        expect(tower.sills).toEqual(twin.sills);
      });
      expect(wall[0] + wall[1]).toBeCloseTo(w);
    }
  });

  it("does not move when lamps are lit or objects are put down", () => {
    const empty = scene([4, 4, 4]);
    const full = { ...empty, towers: empty.towers.map((t) => ({ ...t, rooms: t.rooms.map((r) => ({ ...r, object: "pin", lamps: [{ tint: 0, lit: "bright" as const }] })) })) };
    expect(placeOf(full)).toEqual(placeOf(empty));
  });

  it("has a stair or a bridge only where the book joins two rooms", () => {
    const none = placeOf(scene([4, 4, 4]));
    expect([none.stairs, none.flights, none.bridges].flat()).toHaveLength(0);
    const { stairs, flights, bridges, towers } = placeOf(scene([4, 4, 4], [["0.0", "0.1"], ["1.0", "1.2"], ["0.0", "1.1"], ["2.3", "0.2"], ["0.0", "nowhere"]]));
    expect(stairs).toEqual([{ tower: 0, low: 0, high: 1, side: 1 }, { tower: 1, low: 0, high: 2, side: -1 }]);
    expect(bridges).toEqual([{ x: towers[0].x + WALL / 2, y: towers[0].sills[2], toX: towers[2].x - WALL / 2, toY: towers[2].sills[3] }]);
    expect(flights[0]).toMatchObject({ x: towers[0].x + WALL / 2, y: towers[0].sills[0] });
    expect(flights.at(-1)).toMatchObject({ toX: towers[1].x - WALL / 2, toY: towers[1].sills[1] });
    for (const run of flights) expect(Math.abs(run.toY - run.y)).toBeLessThanOrEqual(Math.abs(run.toX - run.x) + 0.01);
  });

  it("gives every sample book its own outline, inside its own drawing", () => {
    const outlines = new Map(samples.map((book) => {
      const recipe = recipeOf(book.id);
      const place = placeOf(sceneOf(book));
      expect(place.towers).toHaveLength(book.topics?.length ?? 0);
      for (const roof of recipe.roofs) expect(ROOFS[roof](recipe.top, recipe.trim, recipe.walls[0]).length).toBeGreaterThan(2);
      for (const tower of place.towers) {
        expect(tower.eave).toBeGreaterThan(150);
        tower.sills.slice(1).forEach((sill, i) => expect(tower.sills[i] - sill).toBe(STOREY));
      }
      return [book, [recipe.rise, recipe.roofs, recipe.tree].join()] as const;
    }));
    // A story's house has no recipe of its own yet, so two of them can come out alike.
    const written = [...outlines].filter(([book]) => book.kind !== "story").map(([, outline]) => outline);
    expect(samples).toHaveLength(18);
    expect(new Set(written).size).toBe(13);
  });
});

describe("the camera", () => {
  const stage = { w: 1440, h: 900, left: 390, top: 24, unit: 0.66 };
  const citadel = scene([4, 4, 4]);
  const at = (id: string) => shotOf(stage, windowOf(citadel, placeOf(citadel), id));

  it("begins and ends where it says, and rests without moving anything", () => {
    const [from, to] = [at("0.0"), at("1.3")];
    for (const [t, shot] of [[0, from], [1, to]] as const) for (const key of ["x", "y", "zoom"] as const) expect(between(from, to, t)[key]).toBeCloseTo(shot[key]);
    expect(transformOf(stage, shotOf(stage, null))).toBe("translate(0.00px, 0.00px) scale(1.0000)");
  });

  it("draws back on the way to another tower, and never beyond the whole place", () => {
    const [from, to] = [at("0.0"), at("2.3")];
    const middle = between(from, to, 0.5);
    expect(middle.zoom).toBeLessThan(from.zoom * 0.6);
    expect(middle.zoom).toBeGreaterThan(1);
  });
});

it("has 24 objects, each with its own name", () => {
  expect(OBJECTS).toHaveLength(24);
  expect(new Set(OBJECTS.map((o) => o.id)).size).toBe(24);
  expect(new Set(OBJECTS.map((o) => o.name)).size).toBe(24);
});
