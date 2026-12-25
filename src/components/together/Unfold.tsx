"use client";

import { animate, motionValue, styleEffect, transformValue } from "motion";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import s from "./together.module.css";

/** Where a note of this height is folded, on whole pixels. A small one is folded once, a larger one like a letter. */
export function foldsOf(height: number): number[] {
  const many = height < 176 ? 2 : 3;
  return Array.from({ length: many + 1 }, (_, i) => Math.round((height * i) / many));
}

interface Props { height: number; paper: ReactNode; cover: ReactNode; onOpen: () => void }

/**
 * A folded note coming open by itself. The flap that has the name on it swings up and over, then the last fold drops out of it.
 * Only transforms and opacity move.
 */
export function Unfold({ height, paper, cover, onOpen }: Props) {
  const air = useRef<HTMLDivElement>(null);
  const done = useRef(onOpen);
  useLayoutEffect(() => {
    done.current = onOpen;
  });
  const cuts = foldsOf(height);
  const many = cuts.length - 1;
  useLayoutEffect(() => {
    const root = air.current;
    if (!root) return;
    const flaps = [...root.querySelectorAll<HTMLElement>("[data-flap]")];
    // The first flap lies right over the glued part. What is folded into it lies a hair under it.
    const angles = flaps.map((_, i) => motionValue(i === 0 ? 180 : 178));
    const lift = motionValue(0);
    const effects = [
      styleEffect(root, { z: lift }),
      ...flaps.map((flap, i) => styleEffect(flap, { rotateX: angles[i] })),
      // The light comes from above, so a flap is darkest while it stands up from the page.
      ...flaps.flatMap((flap, i) => {
        const [front, back] = flap.querySelectorAll<HTMLElement>(":scope > div > i");
        const turn = () => Math.max(0, Math.sin((angles[i].get() * Math.PI) / 180));
        return [styleEffect(front, { opacity: transformValue(() => turn() * 0.5) }), styleEffect(back, { opacity: transformValue(() => turn() * 0.3) })];
      }),
    ];
    const moves = [
      ...angles.map((angle, i) => animate(angle, 0, { type: "spring", visualDuration: 0.72, bounce: i === angles.length - 1 ? 0.16 : 0, delay: 0.08 + i * 0.4 })),
      animate(lift, [0, 34, 0], { duration: 1.3, ease: ["easeOut", "easeInOut"] }),
    ];
    let over = false;
    void Promise.all(moves.map((m) => m.finished)).then(() => !over && done.current());
    return () => {
      over = true;
      moves.forEach((m) => m.stop());
      effects.forEach((stop) => stop());
    };
  }, [height]);

  const slice = (i: number) => <div className={s.cut} style={{ height: cuts[i + 1] - cuts[i] }}><div style={{ top: -cuts[i], height }}>{paper}</div><i /></div>;
  const flap = (i: number): ReactNode => i < many && (
    <div className={s.flap} data-flap style={{ top: cuts[i] - cuts[i - 1], height: cuts[i + 1] - cuts[i] }}>
      {slice(i)}
      <div className={`${s.cut} ${s.under}`} style={{ height: cuts[i + 1] - cuts[i] }}>{i === 1 ? cover : <span className={s.blank} />}<i /></div>
      {flap(i + 1)}
    </div>
  );
  return (
    <div className={s.air} aria-hidden="true" inert>
      <div ref={air} className={s.open}>
        <div className={s.flap} style={{ top: 0, height: cuts[1] }}>{slice(0)}{flap(1)}</div>
      </div>
    </div>
  );
}
