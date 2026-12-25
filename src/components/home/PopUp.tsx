"use client";

import { motion, useSpring } from "motion/react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { still } from "./still";
import { SHEETS } from "./sheets";
import s from "./Stories.module.css";

/** Flat against the page, but not so flat that two sheets fight for the same plane. */
const FOLDED = 86;
const LEAN = 9;

/** A spread that stands up when it is reached, sheet by sheet from the back, and leans a little toward the pointer. It stands unless it is about to be reached, so it is never found empty. */
export function PopUp({ scene }: { scene: keyof typeof SHEETS }) {
  const root = useRef<HTMLSpanElement>(null);
  const [folded, setFolded] = useState(false);
  const turn = useSpring(0, { visualDuration: 0.5, bounce: 0 });
  useEffect(() => {
    if (!root.current || still()) return;
    const near = new IntersectionObserver(([{ isIntersecting, boundingClientRect }]) => {
      if (isIntersecting && boundingClientRect.top >= window.innerHeight) setFolded(true);
    }, { rootMargin: "0px 0px 50% 0px" });
    const reached = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      setFolded(false);
      near.disconnect();
      reached.disconnect();
    }, { threshold: 0.35 });
    near.observe(root.current);
    reached.observe(root.current);
    return () => {
      near.disconnect();
      reached.disconnect();
    };
  }, []);
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !root.current || still()) return;
    const { left, width } = root.current.getBoundingClientRect();
    turn.set(((e.clientX - left) / width - 0.5) * 2 * LEAN);
  };
  return (
    <span className={s.pop} ref={root} onPointerMove={lean} onPointerLeave={() => turn.set(0)} aria-hidden="true">
      <motion.span className={s.stage} style={{ rotateX: -15, rotateY: turn }}>
        <span className={s.floor} />
        {SHEETS[scene].map(({ back, art }, i) => (
          <span key={back} className={s.slot} style={{ transform: `translateZ(calc(${-back} * var(--deep)))` }}>
            <motion.img
              src={art.src} width={art.width} height={art.height} alt="" loading="lazy" decoding="async" initial={false} animate={folded ? { rotateX: FOLDED, opacity: 0 } : { rotateX: 0, opacity: 1 }}
              transition={folded ? { duration: 0 } : { type: "spring", visualDuration: 0.75, bounce: 0.14, delay: 0.09 * i, opacity: { duration: 0.2, delay: 0.09 * i } }}
            />
          </span>
        ))}
      </motion.span>
    </span>
  );
}
