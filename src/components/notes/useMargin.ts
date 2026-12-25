import { animate } from "motion";
import { useLayoutEffect, type RefObject } from "react";
import { springs } from "@/lib/client/springs";
import { placesNow, restsAt } from "@/lib/client/notePlaces";
import { pushApart } from "@/lib/client/stickies";
import { REHANG } from "./carry";
import { leftOf, topIn } from "./measure";

/** From the words to a note, from a note to the edge of the page, and between two notes. */
const FROM_WORDS = 34;
const FROM_EDGE = 14;
const APART = 18;
/** How far the lamp leans in from the edge of the window, as Lamp.module.css has it. No note hangs under it. */
const lampAt = (across: number) => (across < 1300 ? 89 : across < 1700 ? 117 : 152) + 8;
/** A note is this wide where there is room, and never narrower than it can be read at. */
const WIDE = 204;
const NARROW = 168;
/** A guess hangs this many lines above the author's own, so it is met first. */
const AHEAD = 4;

const wanted = new WeakMap<HTMLElement, number>();
const pushed = new WeakMap<HTMLElement, number>();
const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Hangs every [data-slip] beside the sentence named in its data-at, whatever kind of note it is, where the page
 * has a margin for them. Elsewhere they stay between the paragraphs.
 */
function hang(root: HTMLElement) {
  // While the page is held closer nothing is measured, because everything on it is larger.
  if (root.closest("[data-dive]")) return;
  const page = root.closest<HTMLElement>(".page");
  const across = document.documentElement.clientWidth;
  // Where the text rests, from the left edge of the window. While the book is being opened, its box on the screen is somewhere on the way.
  const right = leftOf(root) + root.offsetWidth;
  const margin = (page ? leftOf(page) + page.offsetWidth : across) - right;
  const width = Math.floor(Math.min(WIDE, margin - FROM_WORDS - FROM_EDGE, across - lampAt(across) - right - FROM_WORDS) / 2) * 2;
  const beside = across > 1040 && width >= NARROW;
  root.dataset.notes = beside ? "beside" : "between";
  root.style.setProperty("--note", `${width}px`);
  const all = [...root.querySelectorAll<HTMLElement>("[data-slip]")];
  const put = page ? placesNow() : {};
  const free = all.filter((note) => note.dataset.held === undefined && put[note.dataset.slip ?? ""]);
  // Those the reader has put somewhere are out of the text before anything is measured.
  for (const note of all) if (note.dataset.held === undefined) note.toggleAttribute("data-moved", free.includes(note));
  if (page) for (const note of free) {
    const line = root.querySelector(`[data-sentence="${note.dataset.at}"]`);
    const paper = note.offsetParent;
    const rest = line && restsAt(put[note.dataset.slip ?? ""], { left: leftOf(page), top: 0, width: page.offsetWidth }, topIn(line, root), note.offsetWidth, across);
    wanted.delete(note);
    pushed.delete(note);
    note.toggleAttribute("data-moved", Boolean(rest));
    animate(note, { y: 0 }, { duration: 0 });
    note.style.left = rest && paper ? `${rest.left - leftOf(paper)}px` : "";
    note.style.top = rest ? `${rest.top - topIn(paper, root)}px` : "";
  }
  const notes = all.filter((note) => note.dataset.moved === undefined);
  for (const note of notes) note.style.left = "";
  if (!beside) {
    for (const note of notes) {
      wanted.delete(note);
      pushed.delete(note);
      note.style.top = note.style.transform = "";
    }
    return;
  }
  const down = (el: Element | null | undefined) => topIn(el, root);
  const line = parseFloat(getComputedStyle(root).lineHeight);
  const places = notes.map((note) => {
    const sentence = root.querySelector(`[data-sentence="${note.dataset.at}"]`);
    const at = down(sentence ?? note.parentElement);
    const block = down(sentence?.closest("[data-block]"));
    const lines = note.dataset.ahead === undefined ? 0 : Math.min(AHEAD, Math.floor(Math.max(0, at - block) / line));
    return { top: at - lines * line, height: note.offsetHeight };
  });
  // What the reader said stands in the same margin on a wide window, and it does not move.
  const taken = [...root.querySelectorAll<HTMLElement>(".margin-said")].filter((said) => said.offsetHeight > 0).map((said) => ({ top: down(said), height: said.offsetHeight }));
  // The book's guess has to be met before its line, so it keeps its place and the reader's own notes make room.
  const guess = notes.findIndex((note) => note.dataset.kind === "guess");
  const others = places.filter((_, i) => i !== guess);
  const [first] = guess < 0 ? [] : pushApart([places[guess]], taken, APART);
  const rest = pushApart(others, guess < 0 ? taken : [...taken, { top: first, height: places[guess].height }], APART);
  const tops = notes.map((_, i) => (i === guess ? first : rest[guess >= 0 && i > guess ? i - 1 : i]));
  // Everything is read before anything is moved.
  const from = notes.map((note) => down(note.parentElement));
  notes.forEach((note, i) => {
    const want = Math.round(places[i].top - from[i]);
    const push = Math.round(tops[i] - places[i].top);
    // A note follows its own line at once. It only slides when another note makes room or takes it.
    const moved = wanted.get(note) !== want;
    if (moved) note.style.top = `${want}px`;
    if (moved || isStill()) animate(note, { y: push }, { duration: 0 });
    else if (pushed.get(note) !== push) animate(note, { y: push }, springs.small);
    wanted.set(note, want);
    pushed.set(note, push);
  });
}

/** key: changes when notes come or go. ready: false while the page still lies there without them. */
export function useMargin(root: RefObject<HTMLElement | null>, key: string, ready = true) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !ready) return;
    const again = () => hang(el);
    again();
    const sizes = new ResizeObserver(again);
    sizes.observe(el);
    for (const note of el.querySelectorAll("[data-slip]")) sizes.observe(note);
    window.addEventListener("resize", again);
    el.addEventListener(REHANG, again);
    // Once the book has been laid open, everything is where it stays. While it is still on its way, measuring would only hold it up.
    const flying = document.documentElement.dataset;
    const opened = new MutationObserver(() => flying.bookOut === undefined && flying.bookOpening === undefined && again());
    opened.observe(document.documentElement, { attributeFilter: ["data-book-out", "data-book-opening", "data-lamp"] });
    return () => {
      opened.disconnect();
      sizes.disconnect();
      window.removeEventListener("resize", again);
      el.removeEventListener(REHANG, again);
    };
  }, [root, key, ready]);
}
