"use client";

import { useState } from "react";
import s from "./palace.module.css";
import { tell } from "./words";

/** What a memory palace is, in the empty night beside the town. Whoever has lit a few windows knows it, and finds only the question, which can still be pressed. */
export function About({ told, away }: { told: boolean; away: boolean }) {
  const [asked, setAsked] = useState<boolean | null>(null);
  const open = asked ?? told;
  if (away) return null;
  return (
    <aside className={s.about} data-open={open} data-over={open && !told}>
      <h2><button type="button" data-tour="about" aria-expanded={open} onClick={() => setAsked(!open)}>{tell.about}</button></h2>
      {open && <><p>{tell.aboutOld}</p><p>{tell.aboutHere}</p></>}
    </aside>
  );
}
