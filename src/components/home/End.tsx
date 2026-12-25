"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import clouds from "./art/clouds.webp";
import s from "./End.module.css";
import { cityWords, lookAtKept, NONE, watchKept } from "./kept";
import { NightCity } from "./NightCity";

const nothing = () => () => {};
const none = () => NONE;

/** The last screen: the same city by night. The windows that burn in it are this reader's own, and one line says how many. */
export function End() {
  const root = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  // What is kept is read when the reader is nearly here, and the night stands still while nobody can see it.
  useEffect(() => {
    const here = root.current;
    if (!here) return;
    const come = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) { setNear(true); come.disconnect(); } }, { rootMargin: "100% 0px" });
    const watch = new IntersectionObserver(([{ isIntersecting }]) => here.toggleAttribute("data-away", !isIntersecting));
    come.observe(here);
    watch.observe(here);
    return () => { come.disconnect(); watch.disconnect(); };
  }, []);
  const kept = useSyncExternalStore(near ? watchKept : nothing, near ? lookAtKept : none, none);
  const begun = kept.lit.length + kept.waiting > 0;
  return (
    <section ref={root} id="end" className={s.end} aria-labelledby="end-title" style={{ "--clouds": `url(${clouds.src})` } as CSSProperties}>
      <span className={s.sky} aria-hidden="true"><i /><b /></span>
      <div className={s.words}>
        <h2 id="end-title">Every other app reads you a book. <em>This one reads you back.</em></h2>
        <p>{cityWords(kept)}</p>
        {begun ? <Link className="press" href="/palace" prefetch={false}>Your palace</Link> : <Link className="press" href="/read/seneca-shortness-of-life" prefetch={false}>Start with Seneca</Link>}
      </div>
      <NightCity className={s.city} kept={kept} near={near} />
    </section>
  );
}
