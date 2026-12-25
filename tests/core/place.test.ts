import { describe, expect, it } from "vitest";
import { frameOf, HEART, momentOf } from "@/lib/client/place/frame";
import { airOf, LIGHTS, toneOf } from "@/lib/client/place/light";
import { SCENES, sceneOf } from "@/lib/client/place/scenes";
import { put, s } from "@/lib/client/place/sheets";

const WINDOWS: [number, number][] = [[1440, 900], [1920, 1080], [1024, 768], [390, 844]];

describe("the place around the book", () => {
  it("draws every part of every book in every window without a broken number", () => {
    for (const book of SCENES) for (const [w, h] of WINDOWS) for (let at = 0; at < 6; at++) {
      const { sheets, moving, sun } = sceneOf(book, frameOf(w, h, 684), momentOf(at));
      expect(sheets.length).toBeGreaterThan(5);
      expect(sun.way.flat().every(Number.isFinite)).toBe(true);
      for (const { d } of [...sheets, ...moving].flatMap((one) => one.shapes)) expect(d, `${book} part ${at + 1}`).not.toMatch(/NaN|undefined|Infinity|e-/);
    }
  });

  it("puts something new in every later part, and not the same thing twice in a row", () => {
    const drawn = (book: string, at: number) => sceneOf(book, frameOf(1440, 900, 887), { ...momentOf(0), at }).sheets.length;
    for (const book of SCENES) for (const at of [1, 2]) expect(drawn(book, at), `${book} part ${at + 1}`).toBeGreaterThan(drawn(book, 0));
  });

  it("looks the same on every visit", () => {
    const once = () => JSON.stringify(sceneOf("thoreau-walden", frameOf(1440, 900, 887), momentOf(1)));
    expect(once()).toBe(once());
  });

  it("stands in the middle of the opening in the left page", () => {
    // Measured in the browser: the words with their margins, and the middle of the opening.
    for (const [w, h, page, middle] of [[1920, 1080, 1128.6, 256.3], [1512, 860, 888.5, 206.4], [1240, 860, 688, 163.5], [1194, 672, 683, 150.3], [1041, 800, 657, 146.5], [390, 844, 627.6, 195]]) {
      const f = frameOf(w, h, page);
      expect(Math.abs(f.ox + HEART.x * f.u - middle)).toBeLessThan(2);
    }
  });

  it("moves and enlarges an outline without bending it", () => {
    expect(put([s("red", "M0 -10L5 0H-5V-2h4v3a2 2 0 0 1 2 0Z", { line: 2 })], 100, 50, 2)[0]).toMatchObject({ d: "M100 30L110 50H90V46h8v6a4 4 0 0 1 4 0Z", line: 4 });
  });

  it("knows the colour of every paper by day and by lamplight", () => {
    for (const lamp of [false, true]) for (const light of LIGHTS) for (const ink of ["cream", "sand", "straw", "clay", "rust", "umber", "dark", "red", "lamp", "cloud"] as const) expect(toneOf(ink, 0.5, airOf(light, lamp))).toMatch(/^(#|rgb)/);
  });
});
