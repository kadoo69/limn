import { describe, expect, it } from "vitest";
import { placeWords, poolOf, restAt } from "@/components/tour/geometry";
import { present, TOURS } from "@/components/tour/stops";

const phone = { left: 20, top: 12, right: 370, bottom: 824 };
const size = { width: 348, height: 140 };
const every = Object.values(TOURS).flatMap((t) => t.stops);

describe("the words of the tour", () => {
  it("are one short sentence or two, without dashes", () => {
    for (const { en } of every) {
      expect(en.split(/\s+/).length, en).toBeLessThanOrEqual(14);
      expect(en).not.toMatch(/[—–]/);
    }
  });
  it("are there in Hindi wherever a Hindi book can be open", () => {
    for (const spot of ["book", "page", "story", "storyPage"] as const) for (const stop of TOURS[spot].stops) expect(stop.hi, stop.en).toBeTruthy();
  });
  it("count only what is on the page", () => {
    const found = present(TOURS.page.stops, (selector) => (selector.includes("listen") ? null : ({} as Element)));
    expect(found).toHaveLength(TOURS.page.stops.length - 1);
  });
});

describe("where things stand", () => {
  it("puts the words under a control, and over it where there is no room below", () => {
    expect(placeWords({ left: 20, top: 100, width: 120, height: 44 }, size, phone).side).toBe("below");
    expect(placeWords({ left: 20, top: 760, width: 120, height: 44 }, size, phone).side).toBe("above");
  });
  it("never lets the words leave the window", () => {
    for (const box of [{ left: 330, top: 14, width: 60, height: 44 }, { left: -40, top: 0, width: 900, height: 2_000 }, { left: 0, top: 800, width: 390, height: 60 }]) {
      const at = placeWords(box, size, phone);
      expect(at.left).toBeGreaterThanOrEqual(phone.left);
      expect(at.left + size.width).toBeLessThanOrEqual(phone.right);
      expect(at.top).toBeGreaterThanOrEqual(phone.top);
      expect(at.top + size.height).toBeLessThanOrEqual(phone.bottom);
    }
  });
  it("lights the whole control, and only what can be seen of a very large one", () => {
    const pool = poolOf({ left: 100, top: 100, width: 200, height: 44 }, phone);
    expect([pool.x, pool.y]).toEqual([200, 122]);
    expect(pool.rx).toBeGreaterThan(100);
    expect(poolOf({ left: 0, top: -5_000, width: 390, height: 9_000 }, phone).ry).toBeLessThan(700);
  });
  it("moves the page only when it has to", () => {
    expect(restAt({ left: 20, top: 200, width: 100, height: 44 }, 140, phone)).toBeNull();
    const rest = restAt({ left: 20, top: 2_400, width: 100, height: 44 }, 140, phone)!;
    expect(rest).toBeGreaterThan(phone.top);
    expect(rest + 44 + 140).toBeLessThan(phone.bottom);
  });
});
