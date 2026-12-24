"use client";

import { motion, MotionConfig, useInView, useSpring } from "motion/react";
import { useRef, type PointerEvent } from "react";
import { POPUPS } from "./popups";
import s from "./Stories.module.css";

/** Flat against the page, but not so flat that two sheets fight for the same plane. */
const FOLDED = 86;
const LEAN = 9;

/** A spread that stands up when it is reached, sheet by sheet from the back, and leans a little toward the pointer. */
export function PopUp({ scene }: { scene: keyof typeof POPUPS }) {
  const root = useRef<HTMLSpanElement>(null);
  const open = useInView(root, { once: true, amount: 0.45 });
  const turn = useSpring(0, { visualDuration: 0.5, bounce: 0 });
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { left, width } = root.current.getBoundingClientRect();
    turn.set(((e.clientX - left) / width - 0.5) * 2 * LEAN);
  };
  return (
    <MotionConfig reducedMotion="user">
      <span className={s.pop} ref={root} onPointerMove={lean} onPointerLeave={() => turn.set(0)} aria-hidden="true">
        <motion.span className={s.stage} style={{ rotateX: -15, rotateY: turn }}>
          <span className={s.floor} />
          {POPUPS[scene].map(({ back, art }, i) => (
            <span key={back} className={s.slot} style={{ transform: `translateZ(calc(${-back} * var(--deep)))` }}>
              <motion.svg
                viewBox="0 0 400 300" initial={{ rotateX: FOLDED, opacity: 0 }} animate={open ? { rotateX: 0, opacity: 1 } : undefined}
                transition={{ type: "spring", visualDuration: 0.75, bounce: 0.14, delay: 0.09 * i, opacity: { duration: 0.2, delay: 0.09 * i } }}
              >
                {art}
              </motion.svg>
            </span>
          ))}
        </motion.span>
      </span>
    </MotionConfig>
  );
}
