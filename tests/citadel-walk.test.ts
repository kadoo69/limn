import { describe, expect, it } from "vitest";
import { MAX_WALK, walkOf } from "@/lib/citadel/rooms";
import type { Lamps, Mine, Plan } from "@/lib/citadel/types";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;

const makePlan = (count: number): Plan => ({
  bookId: "test-book",
  towers: [
    {
      topicId: "t1",
      title: "Part 1",
      rooms: Array.from({ length: count }, (_, i) => ({ nodeId: `r${i}`, title: `Room ${i}` })),
    },
  ],
  joins: [],
});

const makeMine = (count: number, lamps: Lamps): Mine => ({
  passed: Array.from({ length: count }, (_, i) => `r${i}`),
  rooms: Object.fromEntries(Array.from({ length: count }, (_, i) => [`r${i}`, { object: "lamp", words: "Because it stays" }])),
  lamps,
});

describe("walkOf", () => {
  it("caps at 8 rooms, picks oldest due rooms first, then fills in building order as a path", () => {
    const plan = makePlan(12);
    const mine = makeMine(12, {
      r0: { gap: 1, due: NOW + 10 * DAY, glow: "bright" },
      r1: { gap: 1, due: NOW + 2 * DAY, glow: "bright" },
      r2: { gap: 1, due: NOW + 3 * DAY, glow: "bright" },
      r3: { gap: 1, due: NOW + 4 * DAY, glow: "bright" },
      r4: { gap: 1, due: NOW + 5 * DAY, glow: "bright" },
      r5: { gap: 1, due: NOW + 6 * DAY, glow: "bright" },
      r6: { gap: 1, due: NOW - 1 * DAY, glow: "dim" },
      r7: { gap: 1, due: NOW + 7 * DAY, glow: "bright" },
      r8: { gap: 1, due: NOW - 5 * DAY, glow: "dim" },
      r9: { gap: 1, due: NOW + 8 * DAY, glow: "bright" },
      r10: { gap: 1, due: NOW, glow: "dim" },
      // r11 has no lamp yet, so it is due and oldest
    });

    const walk = walkOf(plan, mine, NOW);
    expect(walk).toHaveLength(MAX_WALK);
    // Due: r11 (no lamp), r8 (-5d), r6 (-1d), r10 (0d); remaining 4 in building order: r0, r1, r2, r3.
    expect(walk.map((s) => s.nodeId)).toEqual(["r0", "r1", "r2", "r3", "r6", "r8", "r10", "r11"]);
    expect(walk.filter((s) => s.due).map((s) => s.nodeId)).toEqual(["r6", "r8", "r10", "r11"]);
  });

  it("chooses the oldest 8 when more than 8 rooms are due and keeps building order", () => {
    const plan = makePlan(10);
    const lamps: Lamps = Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [`r${i}`, { gap: 1 as const, due: NOW - i * DAY, glow: "dim" as const }]),
    );

    const walk = walkOf(plan, makeMine(10, lamps), NOW);
    expect(walk).toHaveLength(MAX_WALK);
    // r0 (0d) and r1 (-1d) are the most recent due rooms, so they are deferred.
    expect(walk.map((s) => s.nodeId)).toEqual(["r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9"]);
  });
});
