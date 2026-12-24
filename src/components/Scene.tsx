"use client";

import { motion, useSpring } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { BookGraph } from "@/lib/types";
import { Landing } from "./Bird";
import { clothOf } from "./Cover";
import { CROWN_BACK, CROWN_FRONT } from "./Tree";
import s from "./Scene.module.css";

const [cream, sand, straw, clay, rust, umber, dark, red] = ["#fdf6ea", "#ecd9bf", "#dfbf9c", "#d39d7a", "#b5603c", "#7a3f28", "#2e1a14", "#cf4419"];
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FOLDED = 88;
const LEAN = 7;
/** How long the closed book lies on the table before it opens. */
const LANDED_MS = 280;

const tuft = (x: number, h: number) => `M${x} 300C${x - 3} ${300 - h * 0.6} ${x - 9} ${300 - h} ${x - 13} ${300 - h * 1.1}C${x - 4} ${300 - h * 0.8} ${x} ${300 - h * 0.6} ${x + 2} ${300 - h * 0.4}C${x + 3} ${300 - h * 0.9} ${x + 7} ${300 - h * 1.3} ${x + 13} ${300 - h * 1.4}C${x + 8} ${300 - h} ${x + 9} ${300 - h * 0.5} ${x + 10} 300Z`;
const pine = (x: number, h: number) => `M${x} ${300 - h}C${x + h * 0.16} ${300 - h * 0.6} ${x + h * 0.2} ${300 - h * 0.3} ${x + h * 0.14} 300H${x - h * 0.14}C${x - h * 0.2} ${300 - h * 0.3} ${x - h * 0.16} ${300 - h * 0.6} ${x} ${300 - h}Z`;

/** Two people on a bench, seen from behind. One of them is talking. */
const bench = (
  <g transform="translate(47 0)">
    <path fill={red} transform="translate(-5 0)" d="M92 264C89 236 94 223 110 218C117 223 125 223 132 218C148 223 153 237 151 264Z" />
    <path fill={umber} transform="translate(237.6 0) scale(-1 1)" d="M103 204C101 188 111 180 122 181C134 182 142 192 139 206C138 214 134 218 130 219H112C106 217 103 212 103 204ZM126 182C131 173 141 176 139 184C137 189 131 189 126 186Z" />
    <path fill={sand} transform="translate(5 0)" d="M156 264C154 236 158 224 174 219C181 223 189 223 196 219C211 224 215 238 213 264Z" />
    <path fill={dark} transform="translate(5 0)" d="M168 206C166 192 174 184 185 184C196 184 203 192 201 206C200 214 196 219 192 220H177C172 218 169 213 168 206Z" />
    <path fill={rust} d="M74 240H232V250H74ZM74 256H232V266H74Z" />
    <path fill={umber} d="M84 234H92V300H84ZM214 234H222V300H214ZM68 272H238V280H68Z" />
  </g>
);

type Point = readonly [x: number, y: number];
/** The boughs of the tree in mirrored pairs: from the fork, past a bend, to the tip, and how thick each one starts. */
const BOUGHS: readonly [Point, Point, Point, number][] = [
  [[192, 214], [156, 158], [54, 142], 15], [[208, 214], [244, 158], [346, 142], 15], [[196, 208], [168, 117], [90, 80], 15],
  [[204, 208], [232, 117], [310, 80], 15], [[198, 202], [194, 100], [150, 32], 14], [[202, 202], [206, 100], [250, 32], 14],
];
const on = ([a, b, c]: readonly [Point, Point, Point, number], t: number): Point => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t ** 2 * c[k]) as unknown as Point;
const STEPS = 14;

/** A bough as one cut of paper: it thins to nothing at the tip. */
function cutBough(bough: (typeof BOUGHS)[number]): string {
  const sides: [string[], string[]] = [[], []];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const [[x, y], [px, py], [qx, qy]] = [on(bough, t), on(bough, Math.max(0, t - 0.02)), on(bough, Math.min(1, t + 0.02))];
    const long = Math.hypot(qx - px, qy - py) || 1;
    const half = (bough[3] / 2) * (1 - t) ** 0.8;
    sides[0].push(`${(x - ((qy - py) / long) * half).toFixed(1)} ${(y + ((qx - px) / long) * half).toFixed(1)}`);
    sides[1].unshift(`${(x + ((qy - py) / long) * half).toFixed(1)} ${(y - ((qx - px) / long) * half).toFixed(1)}`);
  }
  return `M${[...sides[0], ...sides[1]].join("L")}Z`;
}

/** Where a bird can sit: which bough, and how far along it. The order fills the tree evenly. */
const PERCHES = ([[2, 0.74], [3, 0.74], [0, 0.74], [1, 0.74], [4, 0.86], [5, 0.86], [2, 0.96], [3, 0.96], [0, 0.96], [1, 0.96], [0, 0.5], [1, 0.5], [4, 0.6], [5, 0.6], [2, 0.5], [3, 0.5]] as const).map(([bough, t]) => ({ at: on(BOUGHS[bough], t), side: bough % 2 ? 1 : -1 }));

interface Sheet { back: number; art: ReactNode }

const hills: Sheet = { back: 0.8, art: <g><path fill={sand} d="M-6 300V226C40 196 96 200 146 222C196 244 262 200 316 204C356 206 388 220 406 232V300Z" /><path fill={straw} d={[pine(34, 96), pine(58, 74), pine(342, 74), pine(366, 96)].join("")} /></g> };
const mound: Sheet = { back: 0.62, art: <path fill={straw} d="M-4 300V270C60 246 130 250 200 262C270 274 340 254 404 260V300Z" /> };
const grass: Sheet = { back: 0.08, art: <g><path fill={rust} d={[[20, 24], [44, 16], [96, 20], [356, 16], [380, 24]].map(([x, h]) => tuft(x, h)).join("")} /><path fill={cream} d="M300 300V280h8V300Z" /><path fill={clay} d="M290 283C292 266 316 266 318 283Z" /></g> };
const tree: Sheet = { back: 0.46, art: (
  <g>
    <path fill={sand} transform="translate(7.7 -44) scale(0.88 0.86)" d={CROWN_BACK} />
    <path fill={cream} transform="translate(21.8 -36) scale(0.84 0.82)" d={CROWN_FRONT} opacity="0.75" />
    <path fill={umber} transform="translate(-8 0)" d="M196 300C200 268 199 238 192 208C196 198 203 194 206 194C210 194 217 198 219 208C211 238 212 268 220 300C213 297 210 294 208 288C206 294 203 297 196 300Z" />
    <path fill={umber} transform="translate(-8 0)" d="M197 270C196 284 188 294 172 300H204ZM214 270C216 284 226 294 244 300H208Z" />
    <path fill={umber} d={BOUGHS.map(cutBough).join("")} />
    {BOUGHS.map((bough) => {
      const [x, y] = on(bough, 1);
      const way = Math.atan2(y - bough[1][1], x - bough[1][0]) * (180 / Math.PI);
      return [[1, 0], [0.86, 48], [0.7, -44]].map(([t, turn]) => <path key={`${x}${t}`} fill={clay} d="M0 0C5 -9 17 -11 26 -3C19 6 7 7 0 0Z" transform={`translate(${on(bough, t).map((n) => n.toFixed(1)).join(" ")}) rotate(${(way + turn).toFixed(0)}) scale(0.78)`} />);
    })}
  </g>
) };

interface Props {
  /** How well each point is known, one for each bird. */
  levels?: number[];
  /** The page that is gone, for an address that leads nowhere. */
  lost?: boolean;
  /** The book on the table. Without one it is a plain red book. */
  book?: BookGraph;
}

/** The book comes down on the table, opens, and what the reader can explain stands up out of it. */
export function Scene({ levels = [], lost = false, book }: Props) {
  const { cloth, line } = book ? clothOf(book.id) : { cloth: "#b53d1b", line: "#fdf6ea" };
  const root = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState<"shut" | "open" | "up">("shut");
  const turn = useSpring(0, { visualDuration: 0.5, bounce: 0 });
  useEffect(() => {
    const html = document.documentElement;
    const timers: number[] = [];
    const open = (wait: number) => {
      watch.disconnect();
      timers.push(window.setTimeout(() => setStep("open"), wait), window.setTimeout(() => setStep("up"), wait && wait + 460));
    };
    // When the page has just folded into the closed book, the scene waits for it to come down on the table.
    const watch = new MutationObserver(() => { if (!html.hasAttribute("data-book-out")) open(LANDED_MS); });
    if (still()) open(0);
    else if (html.hasAttribute("data-book-out")) watch.observe(html, { attributeFilter: ["data-book-out"] });
    else open(LANDED_MS);
    return () => { watch.disconnect(); timers.forEach(clearTimeout); };
  }, []);
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !root.current || still()) return;
    const { left, width } = root.current.getBoundingClientRect();
    turn.set(((e.clientX - left) / width - 0.5) * 2 * LEAN);
  };
  const up = step === "up";
  const sheets = lost ? [hills, mound, { back: 0.3, art: bench }, grass] : [hills, mound, tree, { back: 0.22, art: bench }, grass];
  const fast = typeof window !== "undefined" && still();
  return (
    <span className={s.scene} ref={root} style={{ "--cloth": cloth, "--cloth-line": line } as CSSProperties} data-step={step} data-lost={lost} onPointerMove={lean} onPointerLeave={() => turn.set(0)} aria-hidden="true">
      <motion.span className={s.stage} style={{ rotateX: -15, rotateY: turn }}>
        <span className={s.table}>
          <span className={s.under} />
          <span className={s.right} data-book />
          <span className={s.left}><i /><b>{book && <><span lang={book.language}>{book.title}</span>{book.author && <small lang={book.language}>{book.author}</small>}</>}</b></span>
        </span>
        {sheets.map(({ back, art }, i) => (
          <span key={back} className={s.slot} style={{ transform: `translateZ(calc(${-back} * var(--deep)))` }}>
            <motion.svg
              viewBox="0 0 400 300" initial={false} animate={up ? { rotateX: 0, opacity: 1 } : { rotateX: FOLDED, opacity: 0 }}
              transition={fast ? { duration: 0 } : { type: "spring", visualDuration: 0.85, bounce: 0.16, delay: 0.1 * i, opacity: { duration: 0.2, delay: 0.1 * i } }}
            >
              {art}
            </motion.svg>
            {back === tree.back && up && levels.slice(0, PERCHES.length).map((level, n) => {
              const { at: [x, y], side } = PERCHES[n];
              return (
                <span key={n} className={s.perch} style={{ left: `${x / 4}%`, top: `${y / 3}%` }}>
                  <Landing level={level} delay={0.9 + 0.16 * n} from={[side * 320, -120]} />
                </span>
              );
            })}
          </span>
        ))}
        {lost && <span className={s.gone}><Flown /></span>}
      </motion.span>
    </span>
  );
}

/** A bird has the page in its beak. */
function Flown() {
  return (
    <svg viewBox="0 0 220 150">
      <path fill={clay} d="M92 62C104 30 130 10 168 2C160 30 146 52 116 74Z" />
      <path fill={rust} d="M58 70C60 60 70 55 80 58C104 64 128 60 160 72C176 78 194 78 212 70C202 88 184 98 160 98C128 102 96 98 78 88C66 86 58 80 58 70Z" />
      <path fill={umber} d="M100 74C126 44 158 28 204 26C190 52 164 74 124 84Z" />
      <path fill={cream} d="M60 78C66 94 96 102 132 99C108 94 88 86 78 74C70 72 62 73 60 78Z" />
      <path fill={red} d="M59 66L46 72L60 76Z" />
      <circle cx="70" cy="67" r="2" fill={cream} />
      <g transform="rotate(9 47 74)">
        <path fill={cream} d="M14 74L72 70L76 146L20 150Z" />
        <path stroke={straw} strokeWidth="2.500" strokeLinecap="round" d="M26 92L64 89M27 101L65 98M28 110L66 107M29 119L56 117" />
      </g>
    </svg>
  );
}
