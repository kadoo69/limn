"use client";

import { useEffect, useRef, useState } from "react";
import { dayOf, keepTime, readTime, TIMES, timeToTell, type Time } from "@/lib/client/readingTime";
import type { Words } from "@/lib/client/words";

const TOLD_MS = 1_500;

/** Four words to press, and then one sentence. */
function Times({ words: t }: { words: Words }) {
  const [when, setWhen] = useState<Time | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (when) said.current?.focus({ preventScroll: true });
  }, [when]);
  const pick = (time: Time) => {
    keepTime({ when: time, day: dayOf(new Date()), told: false });
    setWhen(time);
  };
  if (when) return <p className="read-again" role="status" tabIndex={-1} ref={said}>{t.timeKept(t.times[when])}</p>;
  return (
    <div className="read-again" role="group" aria-label={t.readAgain}>
      <p>{t.readAgain}</p>
      {TIMES.map((time) => <button key={time} type="button" className="link" onClick={() => pick(time)}>{t.times[time]}</button>)}
    </div>
  );
}

/** At the end of the first part somebody finishes. Once it has been seen it does not come back, answered or not. */
export function ReadAgain({ words }: { words: Words }) {
  const [asked] = useState(() => readTime() === null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!asked || !root.current) return;
    const sight = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      sight.disconnect();
      if (readTime() === null) keepTime({ when: null, day: dayOf(new Date()), told: false });
    }, { threshold: 1 });
    sight.observe(root.current);
    return () => sight.disconnect();
  }, [asked]);
  return asked && <div ref={root}><Times words={words} /></div>;
}

/** Beside the way back to their line: what the reader said they would do, once, when they have done it. */
export function AsYouSaid({ words: t }: { words: Words }) {
  const [when] = useState(() => timeToTell(readTime(), new Date()));
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    if (!when) return;
    // On the way from Home into the book the doorstep is there for a moment only. That does not count as said.
    const told = setTimeout(() => {
      const kept = readTime();
      if (kept && !kept.told) keepTime({ ...kept, told: true });
    }, TOLD_MS);
    return () => clearTimeout(told);
  }, [when]);
  if (!when) return null;
  if (changing) return <Times words={t} />;
  return <p className="read-again"><span>{t.asYouSaid(t.times[when])}</span><button type="button" className="link" onClick={() => setChanging(true)}>{t.changeTime}</button></p>;
}
