"use client";

import { motion, useReducedMotion } from "motion/react";
import s from "./Bird.module.css";

const BODY = "M7 18C8 9 16 4 25 6C33 8 36 14 42 18C49 22 57 20 64 14C61 27 51 38 36 39C21 40 10 32 9 23Z";
const BREAST = "M9 22C10 32 21 40 36 39C28 35 20 29 18 19C14 18 11 19 9 22Z";
const WING = "M27 18C36 15 47 21 58 31C47 37 33 35 27 28C25 25 24 21 27 18Z";

/** A small bird cut from paper, looking left. Its cloth deepens with how well the point is known. */
export function Bird({ level, className = "" }: { level: number; className?: string }) {
  return (
    <svg className={`${s.bird} ${className}`} viewBox="0 0 66 48" data-level={level} aria-hidden="true">
      <path className={s.legs} d="M27 38L26 47M34 38V47" />
      <path className={s.beak} d="M9 13L0 19L10 21Z" />
      <path className={s.body} d={BODY} />
      <path className={s.breast} d={BREAST} />
      <path className={s.wing} d={WING} />
      <circle className={s.eye} cx="17" cy="14.500" r="1.700" />
    </svg>
  );
}

/** It flies in from where the reader is speaking and settles, beating its wings until it lands. */
export function Landing({ level, delay = 0, from = [-260, 90], className = "" }: { level: number; delay?: number; from?: [number, number]; className?: string }) {
  const still = useReducedMotion();
  return (
    <motion.span
      className={`${s.landing} ${className}`} aria-hidden="true"
      initial={still ? { opacity: 0 } : { x: from[0], y: from[1], rotate: from[0] < 0 ? 16 : -16, opacity: 0 }}
      animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
      transition={still ? { duration: 0.18 } : { delay, x: { type: "spring", visualDuration: 1, bounce: 0, delay }, y: { type: "spring", visualDuration: 0.9, bounce: 0.24, delay }, rotate: { type: "spring", visualDuration: 1.1, bounce: 0.3, delay }, opacity: { duration: 0.2, delay } }}
      style={{ "--late": `${delay}s` } as React.CSSProperties}
    >
      <Bird level={level} className={from[0] < 0 ? s.turned : ""} />
    </motion.span>
  );
}
