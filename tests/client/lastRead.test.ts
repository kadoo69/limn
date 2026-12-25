import { beforeEach, expect, test, vi } from "vitest";
import { forgetLast, keepLast, quotable, readLast, wayTo, type LastRead } from "@/lib/client/lastRead";

const LAST: LastRead = { bookId: "seneca-shortness-of-life", title: "On the Shortness of Life", author: "Seneca", lang: "en-IN", line: "Life is long enough.", page: 1, next: false };

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});

test("the line comes back as it was kept", () => {
  keepLast(LAST);
  expect(readLast()).toEqual(LAST);
  expect(wayTo(LAST)).toBe("/read/seneca-shortness-of-life?on");
});

test("a sentence that is quoted in the book gets no second pair of quotation marks", () => {
  keepLast({ ...LAST, line: "“We live a small part only of our lives.”" });
  expect(readLast()?.line).toBe("We live a small part only of our lives.");
  keepLast({ ...LAST, line: "“Yes,” he said, “and no.”" });
  expect(readLast()?.line).toBe("“Yes,” he said, “and no.”");
});

const LONG = "When we consider how our houses are built and paid for, or not paid for, and their internal economy managed and sustained, I wonder that the floor does not give way under the visitor.";

test("a quote on Home ends where a sentence or a clause ends", () => {
  expect(quotable(["Life is long enough. ", "Next."])).toBe("Life is long enough.");
  expect(quotable([`He rose at six; ${LONG}`, "Short."])).toBe("Short.");
  expect(quotable([`He rose at six every day of his life; ${LONG}`])).toBe("He rose at six every day of his life");
  expect(quotable([LONG, "The next one is short."])).toBe("The next one is short.");
  expect(quotable([LONG])).toBe("When we consider how our houses are built and paid for, or not paid for …");
});

test("a line kept by an older copy, cut after any word, goes back to its last whole clause", () => {
  localStorage.setItem("limn:last", JSON.stringify({ ...LAST, line: `${LONG.slice(0, 146)} …` }));
  expect(readLast()?.line).toBe("When we consider how our houses are built and paid for, or not paid for …");
});

test("an added chapter that was taken off the shelf is not offered", () => {
  keepLast({ ...LAST, bookId: "own-1" });
  expect(readLast()).toBeNull();
});

test("only the book that was finished is forgotten", () => {
  keepLast(LAST);
  forgetLast("walden");
  expect(readLast()).not.toBeNull();
  forgetLast(LAST.bookId);
  expect(readLast()).toBeNull();
});
