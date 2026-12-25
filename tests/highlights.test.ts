import { describe, expect, it } from "vitest";
import { wholeWords } from "@/components/together/highlights";

const cut = (text: string, start: number, end: number) => {
  const at = wholeWords(text, start, end);
  return text.slice(at.start, at.end);
};

describe("a stroke of the highlighter", () => {
  it("takes in the words it began and ended in, and no space around them", () => {
    expect(cut("dispose of it to the best advantage. ", 9, 28)).toBe("of it to the best advantage");
    expect(cut("Life is long enough, if you", 8, 19)).toBe("long enough");
    expect(cut("Life is long enough", 4, 8)).toBe("is");
  });
  it("does not cut a Hindi word at a vowel sign", () => {
    expect(cut("सबके लिए समय है", 6, 7)).toBe("लिए");
  });
});
