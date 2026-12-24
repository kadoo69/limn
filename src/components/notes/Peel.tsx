"use client";

import { animate, motionValue, styleEffect, transformValue } from "motion";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import s from "./Notes.module.css";

/** The sheet is cut into this many strips across, each hinged to the one above, so it bends like paper. */
const STRIPS = 12;
/** The free edge is on its way this long before the glued one lets go, in seconds. */
const HOLDS = 0.3;

interface Props { height: number; front: ReactNode; back: ReactNode; onDown: () => void }

/**
 * A note coming off the page. The loose lower edge lifts first and the sheet curls after it, the glue lets go,
 * and it lies down again with its back to the reader. Only transforms and opacity move.
 */
export function Peel({ height, front, back, onDown }: Props) {
  const air = useRef<HTMLDivElement>(null);
  const cast = useRef<HTMLElement>(null);
  const done = useRef(onDown);
  useLayoutEffect(() => {
    done.current = onDown;
  });
  useLayoutEffect(() => {
    const sheet = air.current;
    if (!sheet || !cast.current) return;
    const angles = Array.from({ length: STRIPS }, () => motionValue(0));
    const drop = motionValue(0);
    const lift = motionValue(0);
    const strips = [...sheet.querySelectorAll<HTMLElement>("[data-strip]")];
    // The shadow is as tall as the sheet looks from above.
    const reach = () => {
      let at = drop.get();
      let [top, bottom] = [at, at];
      for (const angle of angles) {
        at += Math.cos((angle.get() * Math.PI) / 180) * (height / STRIPS);
        [top, bottom] = [Math.min(top, at), Math.max(bottom, at)];
      }
      return { top, tall: bottom - top };
    };
    const effects = [
      styleEffect(sheet, { y: drop, z: lift }),
      styleEffect(cast.current, {
        opacity: transformValue(() => Math.min(1, lift.get() / 40)),
        y: transformValue(() => reach().top), scaleY: transformValue(() => Math.max(0.2, reach().tall / height)),
      }),
      ...strips.map((strip, i) => styleEffect(strip, { rotateX: transformValue(() => angles[i].get() - (i > 0 ? angles[i - 1].get() : 0)) })),
      // The light comes from above, so a face darkens as it turns away from it.
      ...strips.flatMap((strip, i) => {
        const [above, below, farther, nearer] = strip.querySelectorAll<HTMLElement>(":scope > div > i");
        const bend = (edge: number) => {
          const [a, b] = [angles[Math.max(0, edge - 1)].get(), angles[Math.min(STRIPS - 1, edge)].get()];
          return ((a + b) * Math.PI) / 360;
        };
        const front = (edge: number) => transformValue(() => Math.max(0, Math.sin(Math.min(Math.PI / 2, bend(edge)))) * 0.46);
        const back = (edge: number) => transformValue(() => Math.max(0, 1 + Math.cos(bend(edge))) * 0.56);
        // The back hangs upside down on its strip, so its upper edge is the strip's lower one.
        return [
          styleEffect(above, { opacity: front(i) }), styleEffect(below, { opacity: front(i + 1) }),
          styleEffect(farther, { opacity: back(i + 1) }), styleEffect(nearer, { opacity: back(i) }),
        ];
      }),
    ];
    const moves = [
      ...angles.map((angle, i) => {
        const free = (STRIPS - 1 - i) / (STRIPS - 1);
        return animate(angle, 180, { type: "spring", visualDuration: 0.66, bounce: 0.06, delay: HOLDS * free ** 0.8 });
      }),
      animate(drop, height, { type: "spring", visualDuration: 0.62, bounce: 0, delay: HOLDS * 0.8 }),
      animate(lift, [0, 58, 0], { duration: 1.15, times: [0, 0.46, 1], ease: ["easeOut", "easeInOut"] }),
    ];
    let over = false;
    void Promise.all(moves.map((m) => m.finished)).then(() => !over && done.current());
    return () => {
      over = true;
      moves.forEach((m) => m.stop());
      effects.forEach((stop) => stop());
    };
  }, [height]);

  // Cut on whole pixels. Anywhere else, letters that cross a cut lose a hair of their height as the sheet comes to rest.
  const cut = (i: number) => Math.round((height * i) / STRIPS);
  const strip = (i: number): ReactNode =>
    i < STRIPS && (
      <div className={s.strip} data-strip style={{ top: i === 0 ? 0 : cut(i) - cut(i - 1), height: cut(i + 1) - cut(i) }}>
        <div className={s.cut}><div style={{ top: 1 - cut(i), height }}>{front}</div><i /><i /></div>
        <div className={`${s.cut} ${s.over}`}><div style={{ top: 1 - height + cut(i + 1), height }}>{back}</div><i /><i /></div>
        {strip(i + 1)}
      </div>
    );
  return (
    <div className={s.peel} aria-hidden="true" inert>
      <i className={s.cast} ref={cast} />
      <div className={s.air} ref={air}>{strip(0)}</div>
    </div>
  );
}
