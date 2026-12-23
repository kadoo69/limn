"use client";

import { useEffect, useRef } from "react";
import type { PenRunner } from "@/lib/client/penRunner";

/** The light that moves over the page, and the layer its marks are drawn on. PenRunner drives both. */
export function LiveInkCursor({ pen }: { pen: PenRunner }) {
  const marks = useRef<SVGGElement>(null);
  const light = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (marks.current && light.current) return pen.attach(marks.current, light.current);
  }, [pen]);
  return (
    <div aria-hidden="true">
      <svg className="pen-layer"><g ref={marks} /></svg>
      <div className="pen-light" ref={light}><i /><b /></div>
    </div>
  );
}
