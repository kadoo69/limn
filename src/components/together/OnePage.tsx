"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Drawn } from "@/lib/client/ahead";
import type { Mate, PageNote } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";
import { useMargin } from "../notes/useMargin";
import s from "./Begin.module.css";
import { FriendNote } from "./FriendNote";
import { useStrokes } from "./highlights";
import { Markers } from "./Markers";
import { Painted } from "./Painted";
import { togetherWords } from "./words";

const t = togetherWords("en");
export interface Line { id: string; text: string }
/** One page of a real book: its sentences, in their paragraphs. */
export interface Leaf { title: string; page: number; paragraphs: Line[][] }

const NOTE: PageNote = { id: "example-asha", at: "2-0/0", line: "", text: "I read this line twice. Then I put my phone in the other room.", tint: 2, to: null };
/** What happens on the page, and when, in milliseconds. */
const PLAY = [600, 1_500, 2_700, 5_600, 6_700];

/** The real page of the app with two friends on it, played once: a marker, two highlighters, and a note that unfolds when its line is reached. */
export function OnePage({ leaf, book }: { leaf: Leaf; book: BookGraph }) {
  const text = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = PLAY.map((at, i) => window.setTimeout(() => setStep(i + 1), still ? 0 : at));
    return () => timers.forEach((id) => clearTimeout(id));
  }, []);
  useMargin(text, "sample");
  const marks = useMemo(() => {
    const drawn: [number, string, number, string | null][] = [[2, "all duration is time, not life", 0, null], [5, "they are choked by their own good things", 2, "Leo"]];
    const out = new Map<string, Drawn[]>();
    for (const [from, quote, tint, name] of drawn) {
      const line = leaf.paragraphs.flat().find((l) => l.text.includes(quote));
      if (step < from || !line) continue;
      const start = line.text.indexOf(quote);
      out.set(line.id, [{ id: `sample-${tint}`, cell: line.id, start, end: start + quote.length, quote, tint, name }]);
    }
    return out;
  }, [leaf, step]);
  useStrokes(text, under, [...marks.values()].flat().map((h) => h.id));
  const mates: Mate[] = [
    { key: "asha", name: "Asha", tint: 1, highlights: [], notes: [NOTE], place: step >= 1 ? { part: null, at: "2-0/0", writing: null } : null },
    { key: "leo", name: "Leo", tint: 2, highlights: [], notes: [], place: step >= 4 ? { part: null, at: "2-1/4", writing: null } : null },
  ];
  return (
    <div className={s.leaf} aria-hidden="true" inert>
      <div className="page-strokes" ref={under} />
      <p className={s.running}><cite>{leaf.title}</cite><span>{leaf.page}</span></p>
      <div className={s.text} ref={text}>
        {leaf.paragraphs.map((lines, i) => (
          <div key={i}>
            <p data-block={i}>{lines.map((l) => <span key={l.id} data-sentence={l.id}><Painted sentence={l.text} from={0} marks={marks.get(l.id)} words={t} /></span>)}</p>
            {i === 0 && <FriendNote note={NOTE} mate={mates[0]} company={{ book, putNote: () => {}, dropNote: () => {} }} shared={{ opened: step >= 3 ? [NOTE.id] : [], landed: [], mates, notes: [] }} words={t} away={false} />}
          </div>
        ))}
      </div>
      <Markers text={text} mates={mates.filter((m) => m.place)} page={() => ""} words={t} />
    </div>
  );
}
