import { useEffect, type RefObject } from "react";
import { lineEnds } from "@/lib/client/lineEnds";
import type { LaidBlock } from "@/lib/client/pageLayout";
import { passLine } from "@/lib/client/passed";
import type { Part } from "@/lib/client/sittings";
import { isStory, storyEnds } from "@/lib/client/story";
import type { BookGraph } from "@/lib/types";

/** Long enough to have read the end of a line. Someone flicking past has not. */
const READ_MS = 1200;

/** Notes which ideas the reader has read the line of, so their rooms open in the citadel. In a story it notes the parts and the people. Nothing on the page changes. */
export function usePassing(text: RefObject<HTMLElement | null>, book: BookGraph, parts: Part[], blocks: LaidBlock[]) {
  useEffect(() => {
    const ends = isStory(book) ? storyEnds(book, parts, blocks) : lineEnds(book, blocks);
    const waiting = new Map<Element, number>();
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        clearTimeout(waiting.get(target));
        if (!isIntersecting) continue;
        waiting.set(target, window.setTimeout(() => {
          watch.unobserve(target);
          for (const id of ends.get((target as HTMLElement).dataset.sentence ?? "") ?? []) passLine(book.id, id);
        }, READ_MS));
      }
      // The lowest part of the window is where the eye has not got to yet.
    }, { rootMargin: "0px 0px -20% 0px" });
    for (const el of text.current?.querySelectorAll<HTMLElement>("[data-sentence]") ?? []) if (ends.has(el.dataset.sentence ?? "")) watch.observe(el);
    return () => {
      watch.disconnect();
      waiting.forEach((id) => clearTimeout(id));
    };
  }, [text, book, parts, blocks]);
}
