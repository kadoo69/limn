"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { desk } from "@/lib/client/addChapter";
import { arrive } from "./arrive";
import s from "./add.module.css";

/** What is on the desk, and the way back. It takes the focus, so the keyboard carries on from here. */
export function SceneTop({ art, title, line, other }: { art?: ReactNode; title: string; line: string; other: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => arrive(heading.current), []);
  return (
    <header className={s.top}>
      {art}
      <div>
        <h3 ref={heading} tabIndex={-1} className={s.topTitle}>{title}</h3>
        <p className={s.small}>{line}</p>
      </div>
      <button type="button" className={`link ${s.link}`} onClick={desk.clear}>{other}</button>
    </header>
  );
}
