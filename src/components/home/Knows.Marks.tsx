"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { still } from "./ink";
import s from "./Knows.module.css";
import { Marked } from "./Marked";

/** A page that marks itself when it is reached. It is marked unless it is about to be reached, so it is never found bare. */
export function Marks({ children }: { children: ReactNode }) {
  const root = useRef<HTMLOListElement>(null);
  const [bare, setBare] = useState(false);
  useEffect(() => {
    if (!root.current || still()) return;
    const near = new IntersectionObserver(([{ isIntersecting, boundingClientRect }]) => {
      if (isIntersecting && boundingClientRect.top >= window.innerHeight) setBare(true);
    }, { rootMargin: "0px 0px 50% 0px" });
    const reached = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      setBare(false);
      near.disconnect();
      reached.disconnect();
    }, { threshold: window.innerWidth > 1200 ? 0.4 : 0.15 });
    near.observe(root.current);
    reached.observe(root.current);
    return () => {
      near.disconnect();
      reached.disconnect();
    };
  }, []);
  return <ol className={s.page} data-bare={bare} ref={root}>{children}</ol>;
}

/** The line the two of you see differently. The pen is always under it, and the page decides when it shows. */
export const Differs = ({ children }: { children: string }) => <Marked drawn>{children}</Marked>;
