import { beforeEach, expect, test, vi } from "vitest";
import night from "@/components/home/art/night.json";
import { cityWords, keptIdeas, litPlaces } from "@/components/home/kept";
import type { Plan } from "@/lib/citadel/types";

const NOW = new Date(2026, 11, 25, 12).getTime();
const DAY = 86_400_000;
const windows = night.windows as Record<string, Record<string, number[]>>;
const [bookId, others] = Object.entries(windows)[0];
const ids = Object.keys(others);
const plan: Plan = { bookId, joins: [], towers: [{ topicId: bookId, title: "", rooms: ids.map((nodeId) => ({ nodeId, title: "" })) }] };
const lamp = (days: number, glow: string) => ({ gap: 3, due: NOW + days * DAY, glow });

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
const keep = (lamps: Record<string, unknown>) => kept.set(`limn:citadel:${bookId}`, JSON.stringify({ rooms: Object.fromEntries(Object.keys(lamps).map((id) => [id, { object: "key", words: "in my own words" }])), lamps, shared: null, unsent: false }));

test("a new reader has no window, and none is made up", () => {
  const none = keptIdeas([plan], NOW);
  expect(none).toEqual({ lit: [], waiting: 0 });
  expect(cityWords(none)).toBe("Your first window is still dark. One idea lights it.");
  expect(litPlaces(none)).toEqual([]);
});

test("a due idea still burns and waits, a forgotten one is dark and waits", () => {
  keep({ [ids[0]]: lamp(2, "bright"), [ids[1]]: lamp(-1, "bright"), [ids[2]]: lamp(-1, "out") });
  const mine = keptIdeas([plan], NOW);
  expect(mine).toEqual({ lit: [{ bookId, nodeId: ids[0] }, { bookId, nodeId: ids[1] }], waiting: 2 });
  expect(cityWords(mine)).toBe("2 windows are lit in your city. 2 are waiting for you.");
  expect(litPlaces(mine)).toEqual([others[ids[0]], others[ids[1]]]);
});

test("one is said as one", () => {
  const one = { bookId, nodeId: ids[0] };
  expect(cityWords({ lit: [one], waiting: 0 })).toBe("1 window is lit in your city.");
  expect(cityWords({ lit: [one], waiting: 1 })).toBe("1 window is lit in your city. 1 is waiting for you.");
  expect(cityWords({ lit: [], waiting: 1 })).toBe("1 window is waiting for you in your city.");
});

test("every idea lights its own window, also those of an added chapter, and 24 are the most", () => {
  const lit = [{ bookId, nodeId: ids[0] }, ...Array.from({ length: 30 }, (_, i) => ({ bookId: "own-1", nodeId: `idea-${i}` }))];
  const places = litPlaces({ lit, waiting: 0 });
  expect(places).toHaveLength(24);
  expect(places.every(Boolean)).toBe(true);
  expect(new Set(places.map(String)).size).toBe(24);
});
