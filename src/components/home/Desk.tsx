"use client";

import { AnimatePresence, motion, MotionConfig, useSpring } from "motion/react";
import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import type { LastRead } from "@/lib/client/lastRead";
import type { BookLine } from "@/lib/types";
import { clothOf } from "../Cover";
import { nameOf } from "./bindings";
import s from "./Desk.module.css";
import { still } from "./ink";
import { INKS, Writer } from "./writers";

/** Most people who arrive have no book here yet, so its cover is fetched only when there is one. */
const DeskBook = lazy(() => import("./DeskBook"));

const { cream, sand, straw, clay, rust, umber, dark, red } = INKS;
const LEAN = 7;
/** Flat behind the desk, where a pop-up waits before it is pulled up. */
const FOLDED = 84;

const Sheet = ({ depth, children }: { depth: number; children: ReactNode }) => (
  <span className={s.sheet} style={{ transform: `translateZ(${depth}px)` }}><svg viewBox="0 0 480 520" preserveAspectRatio="xMidYMax">{children}</svg></span>
);

/** The window a writer works by. The sun in it is the one red thing in the room. */
const wall = (
  <g>
    <path fill={sand} d="M84 350V166C84 72 152 14 240 14C328 14 396 72 396 166V350Z" />
    <path fill={cream} d="M100 350V168C100 82 162 30 240 30C318 30 380 82 380 168V350Z" />
    <circle cx="322" cy="150" r="37" fill={red} />
    <path fill={straw} d="M100 248C140 218 176 224 214 242C262 206 326 206 380 236V350H100Z" />
    <path fill={clay} d="M100 290C156 262 214 274 262 288C306 264 344 266 380 280V350H100Z" />
    <path fill={sand} d="M236 30H244V350H236ZM100 176H380V183H100Z" />
    <path fill={straw} d="M70 332H410V350H70Z" />
  </g>
);
const chair = (
  <g>
    <path fill={clay} fillRule="evenodd" d="M160 420V222C160 184 194 166 226 166C258 166 292 184 292 222V420H276V330H176V420ZM176 316H276V226C276 200 252 182 226 182C200 182 176 200 176 226Z" />
    <path fill={clay} d="M196 200H204V320H196ZM222 182H230V320H222ZM248 200H256V320H248Z" />
  </g>
);
const desk = (
  <g>
    <path fill={umber} d="M72 366H96L92 508H80ZM384 366H408L400 508H388Z" />
    <path fill={clay} d="M66 360H414V426H66Z" />
    <path fill={rust} d="M80 372H200V414H80ZM280 372H400V414H280Z" />
    <path fill={cream} d="M140 389a5 5 0 1 0 0.100 0ZM340 389a5 5 0 1 0 0.100 0Z" />
    <path fill={umber} d="M46 346H434V361H46Z" />
    {/* A sheet of paper hangs over the edge while nobody sits here. A writer has a name plate in its place. */}
    <g className={s.blank}>
      <path fill={cream} d="M206 348H276L279 404C262 410 246 398 230 404C222 407 212 406 205 402Z" />
      <path stroke={straw} strokeWidth="2" d="M216 364H266M216 374H262M217 384H250" />
    </g>
  </g>
);
const things = (
  <g>
    <path fill={rust} d="M70 332H142V346H70Z" /><path fill={sand} d="M76 319H138V332H76Z" /><path fill={dark} d="M72 308H132V319H72Z" />
    <path fill={cream} d="M80 312H124V314H80ZM78 337H134V339H78Z" />
    <path fill={dark} d="M156 346V330C156 324 162 324 162 320V316H178V320C178 324 184 324 184 330V346Z" />
    <path fill={cream} d="M168 322C162 288 142 262 122 250C124 278 138 306 168 322Z" /><path fill={sand} d="M168 322C158 296 142 270 122 250C142 262 162 288 168 322Z" />
    <path fill={umber} d="M366 338H418V346H366ZM388 262H395V340H388Z" />
    <path fill={rust} d="M364 224H420L438 270H346Z" /><path fill={umber} d="M364 224H420L422 230H362Z" />
  </g>
);
/** What waits on the floor in front: a cat, and a plant that could use some water. */
const front = (
  <g>
    <path fill={dark} d="M62 516C44 508 40 478 54 462C58 456 60 450 60 444C54 436 54 424 58 412L68 422C72 420 80 420 84 422L94 412C98 424 98 436 92 444C92 456 104 466 106 484C108 500 102 512 96 516ZM104 516C124 518 134 504 128 490C126 484 118 484 118 490C122 500 114 508 102 506Z" />
    <path fill={cream} d="M68 432a2.200 2.200 0 1 0 0.100 0ZM84 432a2.200 2.200 0 1 0 0.100 0ZM68 470C72 478 82 478 86 470C88 484 86 494 77 496C68 494 66 484 68 470Z" />
    <path fill={rust} d="M424 516L416 470H464L456 516Z" /><path fill={umber} d="M411 462H469V473H411Z" />
    <path fill={clay} d="M438 462C420 444 410 424 412 400C430 414 438 432 440 450C438 420 444 392 462 376C468 404 456 436 446 462Z" />
  </g>
);

/** A writer's room that stands up out of the page. For a reader who comes back it is their own chair, and their book is on the desk. */
export function Desk({ className, writer, first, last, lit }: { className: string; writer: BookLine | null; first: boolean; last: LastRead | null; lit: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const turn = useSpring(0, { visualDuration: 0.6, bounce: 0 });

  // The whole book leans a little toward the pointer, wherever on it the pointer is.
  useEffect(() => {
    const book = root.current?.parentElement;
    if (!book || still()) return;
    const lean = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const { left, width } = book.getBoundingClientRect();
      turn.set(((e.clientX - left) / width - 0.5) * 2 * LEAN);
    };
    const rest = () => turn.set(0);
    book.addEventListener("pointermove", lean);
    book.addEventListener("pointerleave", rest);
    return () => {
      book.removeEventListener("pointermove", lean);
      book.removeEventListener("pointerleave", rest);
    };
  }, [turn]);

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className={`${s.desk} ${className}`} data-lit={lit} data-named={writer !== null} aria-hidden="true">
        <span className={s.cast} />
        <motion.span className={s.stage} style={{ rotateY: turn }}>
          <Sheet depth={-46}>{wall}</Sheet>
          <Sheet depth={-22}>{chair}</Sheet>
          <span className={`${s.sheet} ${s.riser}`} style={{ transform: "translateZ(-10px)" }}><span>
            <AnimatePresence mode="wait" initial={false}>
              {writer && (
                <motion.svg
                  key={writer.bookId} data-first={first} viewBox="0 0 480 520" preserveAspectRatio="xMidYMax" initial={{ rotateX: FOLDED, y: "14%", opacity: 0 }} animate={{ rotateX: 0, y: "0%", opacity: 1 }}
                  exit={{ rotateX: FOLDED, y: "14%", opacity: 0, transition: { duration: 0.32, ease: [0.5, 0, 0.8, 0.4] } }}
                  transition={{ type: "spring", visualDuration: 0.85, bounce: 0.24, delay: 0.25, opacity: { duration: 0.18, delay: 0.25 } }}
                >
                  <svg x="70" y="56" width="312" height="364" viewBox="0 0 240 280"><Writer bookId={writer.bookId} {...clothOf(writer.bookId)} /></svg>
                </motion.svg>
              )}
            </AnimatePresence>
          </span></span>
          <Sheet depth={8}>{desk}</Sheet>
          <span className={`${s.sheet} ${s.front}`} style={{ transform: "translateZ(12px)" }}><span className={s.top}>
            <AnimatePresence mode="wait" initial={false}>
              {writer && (
                <motion.span
                  key={writer.bookId} className={s.plate} data-first={first} lang={writer.language.slice(0, 2)} initial={{ rotateX: -FOLDED, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}
                  exit={{ rotateX: -FOLDED, opacity: 0, transition: { duration: 0.32, ease: [0.5, 0, 0.8, 0.4] } }}
                  transition={{ type: "spring", visualDuration: 0.6, bounce: 0.3, delay: 0.6, opacity: { duration: 0.12, delay: 0.6 } }}
                ><b><span>{writer.author || writer.title}</span><span>{writer.language.startsWith("en") ? nameOf(writer) : writer.author || writer.title}</span></b></motion.span>
              )}
            </AnimatePresence>
          </span></span>
          {last && <span className={s.sheet} style={{ transform: "translateZ(12px)" }}><Suspense><DeskBook last={last} /></Suspense></span>}
          <span className={`${s.sheet} ${s.beam}`} style={{ transform: "translateZ(12px)" }}><svg viewBox="0 0 480 520" preserveAspectRatio="xMidYMax"><path fill="#ffd9a8" d="M348 270H436L456 346H328Z" /></svg></span>
          <Sheet depth={16}>{things}</Sheet>
          <Sheet depth={46}>{front}</Sheet>
        </motion.span>
      </div>
    </MotionConfig>
  );
}