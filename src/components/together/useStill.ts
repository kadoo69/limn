import { useEffect, useRef, useState, type RefObject } from "react";
import type { Mate, PageNote } from "@/lib/together/types";

export interface Left { note: PageNote; mate: Mate }

const same = (a: Left | undefined, b: Left | undefined) => a?.note.text === b?.note.text && a?.note.at === b?.note.at && a?.note.tint === b?.note.tint;
const byId = (all: Left[]) => new Map(all.map((one) => [one.note.id, one]));

/** The ids of the notes that lie on the page otherwise than the friends have them now. */
export function unlike(lying: Left[], now: Left[]): string[] {
  const [had, has] = [byId(lying), byId(now)];
  return [...new Set([...had.keys(), ...has.keys()])].filter((id) => !same(had.get(id), has.get(id)));
}

/** Brings the page up to what the friends have now, but only for the notes that may change. Gives back the same list when nothing does. */
export function relay(lying: Left[], now: Left[], may: (id: string) => boolean, nth: (at: string) => number): Left[] {
  const change = unlike(lying, now).filter(may);
  if (change.length === 0) return lying;
  const kept = lying.filter(({ note }) => !change.includes(note.id));
  return [...kept, ...now.filter(({ note }) => change.includes(note.id))].sort((a, b) => nth(a.note.at) - nth(b.note.at) || Number(a.note.to !== null) - Number(b.note.to !== null));
}

/** A note hangs lower than its paragraph, so a paragraph this far above the window still has something in sight. */
const NEAR = "320px 0px 40px 0px";

/**
 * Keeps friends' notes from changing under the reader's eyes. What a friend adds, writes anew or takes back beside a paragraph that is
 * in sight waits until that paragraph is out of sight. arrived: ids that came while the reader was here. asked: ids the reader opened.
 * tucked: notes that are there but not laid out yet.
 */
export function useStill(text: RefObject<HTMLElement | null>, now: Left[], nth: (at: string) => number, { together, arrived, asked }: { together: boolean; arrived: string[]; asked: string[] }): { lying: Left[]; tucked: Left[] } {
  const [kept, setKept] = useState(now);
  const had = byId(kept);
  const lying = relay(kept, now, (id) => !together || (!had.has(id) && (!arrived.includes(id) || asked.includes(id))), nth);
  if (lying !== kept) setKept(lying);
  const latest = useRef({ now, nth });
  useEffect(() => {
    latest.current = { now, nth };
  });
  const held = unlike(lying, now);
  const places = byId([...now, ...lying]);
  const key = held.map((id) => `${id} ${places.get(id)?.note.at}`).join();
  useEffect(() => {
    if (!key) return;
    const at = new Map<Element, string[]>();
    for (const one of key.split(",")) {
      const [id, sentence] = one.split(" ");
      const block = text.current?.querySelector(`[data-sentence="${sentence}"]`)?.closest("[data-block]");
      if (block) at.set(block, [...(at.get(block) ?? []), id]);
    }
    // Where the browser does not hold the page still while something is laid in above it, only what is further down may change.
    const anchored = CSS.supports("overflow-anchor", "auto");
    const watch = new IntersectionObserver((entries) => {
      const free = entries.filter((e) => !e.isIntersecting && (anchored || e.boundingClientRect.top > 0)).flatMap((e) => at.get(e.target) ?? []);
      if (free.length > 0) setKept((was) => relay(was, latest.current.now, (id) => free.includes(id), latest.current.nth));
    }, { rootMargin: NEAR });
    for (const block of at.keys()) watch.observe(block);
    return () => watch.disconnect();
  }, [text, key]);
  const there = byId(lying);
  return { lying, tucked: now.filter(({ note }) => !there.has(note.id)) };
}
