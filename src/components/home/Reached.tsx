"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Plays what is in it once, when it is reached. Until then it shows how it ends, so it is right without scripts too. */
export function Reached({ className, children }: { className: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = root.current;
    if (!box || box.dataset.reached || box.getBoundingClientRect().top < window.innerHeight * 0.6) return;
    box.dataset.reached = "soon";
    const eye = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      box.dataset.reached = "now";
      eye.disconnect();
    }, { threshold: 0.55 });
    eye.observe(box);
    return () => {
      eye.disconnect();
      if (box.dataset.reached === "soon") delete box.dataset.reached;
    };
  }, []);
  return <div ref={root} className={className}>{children}</div>;
}
