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

const LONG = "When we consider how our houses are built and paid for, or not paid for, and their internal economy managed and sustained, I wonder that the floor does not give way under the visitor.";

test("a quote on Home is the nearest whole short sentence, and a clause only where there is none", () => {
  const says = (...texts: string[]) => quotable(texts.map((text, i) => ({ text, page: i + 1 })));
  expect(says("Life is long enough. ", "And so is this one.")).toEqual({ text: "Life is long enough.", page: 1 });
  expect(says(`He rose at six every day of his life; ${LONG}`, "The next one is short.")).toEqual({ text: "The next one is short.", page: 2 });
  expect(says(LONG, "Yes!", "\"I will not go, he said.", "This stands by itself.").text).toBe("This stands by itself.");
  expect(says("“We live a small part only of our lives.”").text).toBe("We live a small part only of our lives.");
  expect(says(LONG, `He rose at six every day of his life; ${LONG}`)).toEqual({ text: "He rose at six every day of his life …", page: 2 });
  expect(says(LONG).text).toBe("When we consider how our houses are built and paid for, or not paid for …");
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
