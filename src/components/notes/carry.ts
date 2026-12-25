import { animate } from "motion";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { CLEAR, placesNow, putNote } from "@/lib/client/notePlaces";
import { springs } from "@/lib/client/springs";
import { leftOf, topIn } from "./measure";
import { pressDown } from "./useSettle";

/** A press that moves less than this is only a press. */
const PRESS = 5;
const STEP = 12;
/** Asks useMargin to hang the notes again. */
export const REHANG = "rehang";

const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const noteOf = (el: Element) => el.closest<HTMLElement>("[data-slip]");
const barOf = () => document.querySelector<HTMLElement>("header.bar")?.offsetHeight ?? 0;
/** What is pressed or written in on the note is not taken hold of. */
const pressed = (target: EventTarget | null) => target instanceof Element && target.closest("textarea, input, a, button:not([data-lifts])") !== null;

/** Takes the note off the page, under the hand, and returns how to move it and how to lay it down. */
function lift(note: HTMLElement, hand: { x: number; y: number }) {
  const was = note.getBoundingClientRect();
  const [x, y] = [(hand.x - was.left) / was.width, hand.y - was.top];
  animate(note, { y: 0 }, { duration: 0 });
  // Between paragraphs it was as wide as they are. In the hand it is a small sheet, still held at the same spot.
  note.dataset.moved = "";
  note.dataset.held = "";
  note.style.left = note.style.top = "0";
  note.style.transform = "";
  const zero = note.getBoundingClientRect();
  const { width, height } = zero;
  const start = { left: hand.x - x * width, top: hand.y - Math.min(y, height - 10) };
  note.style.left = `${Math.round(start.left - zero.left)}px`;
  note.style.top = `${Math.round(start.top - zero.top)}px`;
  const from = note.getBoundingClientRect();
  const scrolled = window.scrollY;
  let at = { x: 0, y: 0 };
  const move = (dx: number, dy: number) => {
    const across = document.documentElement.clientWidth;
    const top = barOf() + CLEAR;
    const left = Math.min(across - CLEAR - width, Math.max(CLEAR, from.left + dx));
    const down = Math.max(top, Math.min(window.innerHeight - CLEAR - height, from.top + dy));
    at = { x: Math.round(left - from.left), y: Math.round(down - from.top + window.scrollY - scrolled) };
    note.style.translate = `${at.x}px ${at.y}px`;
  };
  const lay = () => {
    note.style.left = `${parseFloat(note.style.left) + at.x}px`;
    note.style.top = `${parseFloat(note.style.top) + at.y}px`;
    note.style.translate = "";
    delete note.dataset.held;
    // Counted the way useMargin counts, so the note lies where it was let go to the pixel.
    const page = note.closest<HTMLElement>(".page");
    const text = note.closest<HTMLElement>(".chapter-text");
    const line = text?.querySelector(`[data-sentence="${note.dataset.at}"]`);
    if (page && text && line) putNote(note.dataset.slip ?? "", { x: (leftOf(note) - leftOf(page)) / page.offsetWidth, y: (topIn(note, text) - topIn(line, text)) / page.offsetWidth });
    note.dispatchEvent(new Event(REHANG, { bubbles: true }));
  };
  move(0, 0);
  return { move, lay };
}

/** Pointer down on a note. The grip can be held by a finger, and with a mouse all of the paper that is not written on. */
export function takeHold(e: PointerEvent<HTMLElement>) {
  const note = e.currentTarget;
  const grip = e.target instanceof Element && e.target.closest("[data-grip]");
  if (e.button !== 0 || !note.dataset.slip || note.dataset.folded === "true" || pressed(e.target) || (!grip && e.pointerType !== "mouse")) return;
  const start = { x: e.clientX, y: e.clientY };
  const { pointerId } = e;
  let hand = start;
  let held: ReturnType<typeof lift> | null = null;
  const over = new AbortController();
  const how = { signal: over.signal };
  const move = () => held?.move(hand.x - start.x, hand.y - start.y);
  window.addEventListener("pointermove", (m) => {
    if (m.pointerId !== pointerId) return;
    hand = { x: m.clientX, y: m.clientY };
    if (!held && Math.hypot(hand.x - start.x, hand.y - start.y) < PRESS) return;
    if (!held) {
      held = lift(note, start);
      document.documentElement.toggleAttribute("data-carrying", true);
    }
    move();
  }, how);
  // The page may still be scrolled under it.
  window.addEventListener("scroll", move, { ...how, passive: true });
  const end = (u: globalThis.PointerEvent) => {
    if (u.pointerId !== pointerId) return;
    over.abort();
    if (!held) return;
    document.documentElement.toggleAttribute("data-carrying", false);
    held.lay();
    const sheet = note.querySelector<HTMLElement>("[data-sheet]");
    if (sheet) pressDown(sheet, null);
    // Letting go is not a press on what lies under the hand.
    const quiet = new AbortController();
    window.addEventListener("click", (c) => {
      c.preventDefault();
      c.stopPropagation();
    }, { capture: true, signal: quiet.signal });
    setTimeout(() => quiet.abort(), 0);
  };
  window.addEventListener("pointerup", end, how);
  window.addEventListener("pointercancel", end, how);
}

/** Taking hold of the paper does not take the caret out of the words. */
export const keepCaret = (e: MouseEvent) => !pressed(e.target) && e.preventDefault();

/** Back to its own place beside its line. */
export function putBack(from: Element) {
  const note = noteOf(from);
  if (!note?.dataset.slip || !placesNow()[note.dataset.slip]) return;
  const was = note.getBoundingClientRect();
  putNote(note.dataset.slip, null);
  note.dispatchEvent(new Event(REHANG, { bubbles: true }));
  if (isStill()) return;
  const now = note.getBoundingClientRect();
  const sheet = note.querySelector<HTMLElement>("[data-sheet]");
  if (sheet) animate(sheet, { x: [was.left - now.left, 0], y: [was.top - now.top, 0] }, springs.sheet);
}

const WAYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The arrow keys on the grip. */
export function moveByKey(e: KeyboardEvent<HTMLElement>) {
  const note = noteOf(e.currentTarget);
  const way = WAYS[e.key];
  if (!note || (!way && e.key !== "Escape") || e.altKey || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  e.stopPropagation();
  if (!way) return putBack(note);
  const { left, top } = note.getBoundingClientRect();
  const step = STEP * (e.shiftKey ? 4 : 1);
  const held = lift(note, { x: left, y: top });
  held.move(way[0] * step, way[1] * step);
  held.lay();
}
