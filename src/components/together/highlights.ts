import { animate } from "motion";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { lineBoxes } from "@/lib/client/textRange";

/** How fast the pen goes over the paper, in seconds for one pixel. */
const PACE = 0.0011;

const LETTER = /[\p{L}\p{M}\p{N}]/u;

/** A hand rarely stops exactly between two words, so a stroke takes in the words it began and ended in. */
export function wholeWords(text: string, start: number, end: number): { start: number; end: number } {
  const inside = (i: number) => i > 0 && i < text.length && LETTER.test(text[i - 1]) && LETTER.test(text[i]);
  // Spaces at either end are not part of what was meant.
  while (start < end - 1 && /\s/.test(text[start])) start++;
  while (end > start + 1 && /\s/.test(text[end - 1])) end--;
  while (inside(start)) start--;
  while (inside(end)) end++;
  return { start, end };
}

/** The characters of each sentence that a range lies over. */
export function pickedIn(root: Element, range: Range): { sentence: string; start: number; end: number }[] {
  const upTo = (el: Element, node: Node, offset: number) => {
    const before = document.createRange();
    before.setStart(el, 0);
    before.setEnd(node, offset);
    return before.toString().length;
  };
  return [...root.querySelectorAll<HTMLElement>("[data-sentence]")].filter((el) => range.intersectsNode(el)).flatMap((el) => {
    const start = el.contains(range.startContainer) ? upTo(el, range.startContainer, range.startOffset) : 0;
    const end = el.contains(range.endContainer) ? upTo(el, range.endContainer, range.endOffset) : (el.textContent ?? "").length;
    return end > start ? [{ sentence: el.dataset.sentence ?? "", ...wholeWords(el.textContent ?? "", start, end) }] : [];
  });
}

/**
 * A highlight that is new on the page is drawn from its first letter to its last, a line at a time. The strokes are strips under
 * the words that only grow by a transform. When they are dry, the words carry the colour themselves, so it goes wherever they go.
 */
export function useStrokes(text: RefObject<HTMLElement | null>, under: RefObject<HTMLElement | null>, ids: string[]) {
  const drawn = useRef<Set<string> | null>(null);
  const key = ids.join();
  useLayoutEffect(() => {
    const [root, layer] = [text.current, under.current];
    const now = key ? key.split(",") : [];
    const had = drawn.current;
    drawn.current = new Set(now);
    if (!had || !root || !layer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const id of now) {
      if (had.has(id)) continue;
      const words = [...root.querySelectorAll<HTMLElement>(`[data-highlights~="${id}"]`)];
      if (words.length === 0) continue;
      const range = document.createRange();
      range.setStartBefore(words[0]);
      range.setEndAfter(words[words.length - 1]);
      const paper = layer.getBoundingClientRect();
      const strips = lineBoxes(range).map((box) => {
        const strip = document.createElement("i");
        strip.dataset.who = words[0].dataset.who;
        strip.style.cssText = `left:${box.left - paper.left - 2}px;top:${box.top - paper.top}px;width:${box.width + 4}px;height:${box.height}px;transform:scaleX(0)`;
        layer.append(strip);
        return strip;
      });
      words.forEach((el) => (el.dataset.wet = ""));
      let delay = 0;
      const strokes = strips.map((strip) => {
        const duration = Math.max(0.14, Math.min(0.55, strip.offsetWidth * PACE));
        const stroke = animate(strip, { scaleX: [0, 1] }, { duration, delay, ease: [0.3, 0.1, 0.5, 1] });
        delay += duration * 0.9;
        return stroke;
      });
      void Promise.all(strokes.map((s) => s.finished)).then(() => {
        words.forEach((el) => delete el.dataset.wet);
        strips.forEach((strip) => strip.remove());
      });
    }
  }, [text, under, key]);
}
