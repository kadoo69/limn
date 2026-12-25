"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import type { BookLine } from "@/lib/types";
import { clothOf } from "../Cover";
import { nameOf } from "./bindings";
import s from "./Desk.module.css";
import { INKS, Writer } from "./writers";

const { cream, sand, clay, rust, umber, dark } = INKS;
/** Flat behind the desk, where a pop-up waits before it is pulled up. */
const FOLDED = 84;

const Sheet = ({ depth, children }: { depth: number; children: ReactNode }) => (
  <span className={s.sheet} style={{ transform: `translateZ(${depth}px)` }}><svg viewBox="0 0 480 520" preserveAspectRatio="xMidYMax">{children}</svg></span>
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

/** The writer who answers comes forward: a desk that stands up before the city, with its owner and a name plate. */
export function Desk({ className, writer }: { className: string; writer: BookLine }) {
  const name = writer.author || writer.title;
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={`${s.desk} ${className}`} aria-hidden="true" initial={{ rotateX: FOLDED, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}
        transition={{ type: "spring", visualDuration: 0.6, bounce: 0.22, delay: 0.15, opacity: { duration: 0.15, delay: 0.15 } }}
      >
        <span className={s.cast} />
        <span className={s.stage}>
          <Sheet depth={-22}>{chair}</Sheet>
          <span className={`${s.sheet} ${s.riser}`} style={{ transform: "translateZ(-10px)" }}><span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.svg
                key={writer.bookId} viewBox="0 0 480 520" preserveAspectRatio="xMidYMax" initial={{ rotateX: FOLDED, y: "14%", opacity: 0 }} animate={{ rotateX: 0, y: "0%", opacity: 1 }}
                exit={{ rotateX: FOLDED, y: "14%", opacity: 0, transition: { duration: 0.24, ease: [0.5, 0, 0.8, 0.4] } }}
                transition={{ type: "spring", visualDuration: 0.6, bounce: 0.24, opacity: { duration: 0.18 } }}
              >
                <svg x="70" y="56" width="312" height="364" viewBox="0 0 240 280"><Writer bookId={writer.bookId} {...clothOf(writer.bookId)} /></svg>
              </motion.svg>
            </AnimatePresence>
          </span></span>
          <Sheet depth={8}>{desk}</Sheet>
          <span className={`${s.sheet} ${s.front}`} style={{ transform: "translateZ(12px)" }}><span className={s.top}>
            <span className={s.plate} lang={writer.language.slice(0, 2)}><b><span>{writer.language.startsWith("en") ? nameOf(writer) : name}</span></b></span>
          </span></span>
          <Sheet depth={16}>{things}</Sheet>
          <Sheet depth={46}>{front}</Sheet>
        </span>
      </motion.div>
    </MotionConfig>
  );
}
