import { describe, expect, it } from "vitest";
import { excerpt } from "@/components/home/excerpt";

describe("excerpt", () => {
  it("marks a line that starts mid-sentence and leaves the author's words alone", () => {
    expect(excerpt("the very different genius")).toBe("… the very different genius");
    expect(excerpt("Life is long enough")).toBe("Life is long enough");
    expect(excerpt("हमारी कसौटी पर")).toBe("हमारी कसौटी पर");
  });
});
