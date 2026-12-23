"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Holds a drawing at its start until it is on screen. Without script it is simply finished. */
export function Seen({ className, children }: { className: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    el.dataset.seen = "false";
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      el.dataset.seen = "true";
      watcher.disconnect();
    }, { threshold: 0.45 });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return <div ref={root} className={className}>{children}</div>;
}
