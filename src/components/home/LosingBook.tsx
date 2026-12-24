"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { typeset } from "@/lib/client/typeset";
import { wordsFor } from "@/lib/client/words";
import type { Lang } from "@/lib/types";
import s from "./Losing.module.css";
import { Marked } from "./Marked";

const PLEATS = 6;
/** Long enough to read a short sentence twice. */
const TELL_MS = 3_600;
/** How far each sheet closes. The one behind closes less, so its pleats show below the first. */
const SHUT = [87, 84.6];

interface Passed { say: string; page: number; text: string }
interface Land { page: number; before: string; line: string; after: string }

/** A sheet of the book that closes like a paper fan toward the top of the page. Each pleat hangs from the one above it. */
function Fan({ shut, folded, children }: { shut: number; folded: boolean; children: ReactNode }) {
  const quick = useReducedMotion();
  // While nothing moves an open sheet is one plain page, because print cut into pleats is never quite as sharp.
  const [settled, setSettled] = useState(true);
  const plain = settled && !folded;
  const how = quick ? { duration: 0 } : folded ? { duration: 1.15, ease: [0.5, 0, 0.16, 1] as const } : { type: "spring" as const, visualDuration: 0.85, bounce: 0.16 };
  const pleat = (i: number): ReactNode => i < PLEATS && (
    <motion.div
      className={s.pleat} data-first={i === 0} initial={false} transition={how}
      animate={{ rotateX: folded ? (i === 0 ? shut : i % 2 ? -2 * shut : 2 * shut) : 0 }}
      onAnimationStart={i === 0 ? () => setSettled(false) : undefined} onAnimationComplete={i === 0 ? () => setSettled(true) : undefined}
    >
      <div className={s.face}>
        <div style={{ top: `${-100 * i}%` }}>{children}</div>
        <motion.b data-under={i % 2 === 1} initial={false} animate={{ opacity: folded ? 1 : 0 }} transition={how} />
      </div>
      {pleat(i + 1)}
    </motion.div>
  );
  return (
    <div className={s.fan} data-folded={folded}>
      <div className={s.pleats} data-away={plain}>{pleat(0)}</div>
      {plain && <div className={s.plain}>{children}</div>}
      <span style={{ top: `${100 * Math.cos((shut * Math.PI) / 180)}%` }} />
    </div>
  );
}

/** Someone reading at a table, cut from the same paper as the stories. Asleep until the book finds them a line. */
function Drowsy({ awake }: { awake: boolean }) {
  return (
    <svg className={s.reader} viewBox="0 0 360 254" data-awake={awake} aria-hidden="true">
      <g className={s.cut}><path fill="#ecd9bf" d="M92 250V120C92 52 268 52 268 120V250Z" /><path fill="#dfbf9c" d="M106 250V126C106 70 254 70 254 126V250Z" /></g>
      <g className={`${s.cut} ${s.body}`}>
        <path fill="#7a3f28" d="M84 262C84 204 112 180 160 172H200C248 180 276 204 276 262Z" />
        <path fill="#c78f6c" d="M164 148H196V174C196 188 164 188 164 174Z" />
        <path fill="#fdf6ea" d="M156 170L180 192L204 170L212 176L190 206L180 194L170 206L148 176Z" />
      </g>
      <g className={`${s.cut} ${s.head}`}>
        <circle cx="180" cy="42" r="19" fill="#2e1a14" />
        <path fill="#cf4419" d="M162 54C172 48 188 48 198 54L196 64H164Z" />
        <path fill="#2e1a14" d="M132 108C122 48 238 48 228 108C230 130 224 142 216 148H144C136 142 130 130 132 108Z" />
        <path fill="#d39d7a" d="M146 100C146 78 214 78 214 100V122C214 166 146 166 146 122ZM140 112a8 9 0 1 0 0.100 0ZM220 112a8 9 0 1 0 0.100 0Z" />
        <path fill="#2e1a14" d="M142 108C142 72 172 64 204 74C218 80 220 96 218 108C208 104 200 96 194 86C180 100 160 104 142 108Z" />
        <g className={s.shutEyes} fill="none" stroke="#2e1a14" strokeWidth="2.600" strokeLinecap="round"><path d="M158 123C161 127 168 127 171 123" /><path d="M189 123C192 127 199 127 202 123" /></g>
        <g className={s.openEyes} fill="#2e1a14"><circle cx="165" cy="122" r="3.400" /><circle cx="195" cy="122" r="3.400" /></g>
      </g>
      <g className={`${s.cut} ${s.arm}`}>
        <path fill="#d39d7a" d="M212 142C214 130 226 126 234 132C242 138 242 150 238 160L226 168C216 162 210 152 212 142Z" />
        <path fill="#b5603c" d="M222 160L244 152C262 182 274 214 280 256H238C240 222 232 188 222 160Z" />
      </g>
      <g className={s.cut}>
        <path fill="#fdf6ea" d="M92 206C122 192 156 194 180 208C204 194 238 192 268 206V240H92Z" />
        <path fill="#b53d1b" d="M84 212C118 202 156 204 180 216C204 204 242 202 276 212L282 252H78Z" />
        <path fill="#8f2f14" d="M177 214L180 216L183 214V252H177Z" />
      </g>
      <g className={s.cut}><path fill="#dfbf9c" d="M26 246H334V254H26Z" /><path fill="#fdf6ea" d="M40 220H66C66 238 62 246 53 246C44 246 40 238 40 220ZM66 224C76 222 76 236 64 236L65 232C71 232 71 227 66 228Z" /></g>
    </svg>
  );
}

/** One page of a shelf book that can be told it is dull. The paper does the skipping, so nothing here needs the network. */
export function LosingBook({ id, title, author, lang, passed, land }: { id: string; title: string; author: string; lang: Lang; passed: Passed[]; land: Land }) {
  const t = wordsFor(lang);
  // Null while they read. Then the idea that is being told, and past the last one the book has landed.
  const [at, setAt] = useState<number | null>(null);
  const over = at !== null && at >= passed.length;
  const words = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (at === null || over) return;
    const next = setTimeout(() => setAt(at + 1), TELL_MS);
    return () => clearTimeout(next);
  }, [at, over]);
  // The button that was pressed is gone, so the keyboard follows the words.
  useEffect(() => {
    if (!moved.current || (document.activeElement !== document.body && !words.current?.contains(document.activeElement))) return;
    (at === null ? start : words).current?.focus({ preventScroll: true });
  }, [at]);
  const go = (to: number | null) => {
    moved.current = true;
    setAt(to);
  };
  const sheet = (page: number, text: ReactNode, under: number) => (
    <div className={s.sheet} data-under={under}>
      <p className={s.running}><span>{author.split(" ").at(-1)}</span><span>{title}</span></p>
      <div className={s.print} lang={lang}>{text}</div>
      <p className={s.folio}>{page}</p>
    </div>
  );
  const telling = at === null || over ? null : passed[at];
  return (
    <div className={s.book} data-over={over}>
      <div className={s.left}>
        <div className={s.words} ref={words} tabIndex={-1} role="status">
          {at === null && <button ref={start} type="button" className={`press ${s.bored}`} onClick={() => go(0)}>{t.bored}</button>}
          {telling && (
            <>
              <p className={s.lead}>{t.boredFair}</p>
              <p className={s.say} key={at} lang={lang}>{telling.say.split(/(?<= )/).map((word, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{word}</span>)}</p>
              <button type="button" className={`link ${s.later}`} onClick={() => go(passed.length)}>{t.boredNow}</button>
            </>
          )}
          {over && (
            <>
              <p className={s.say} lang={lang}><span>{t.boredHere}</span></p>
              <p className={s.lead}>{t.boredLine(t.page(land.page))}</p>
              <div className={s.ways}>
                <Link className="press" href={`/read/${id}`}>{t.carryOn}</Link>
                <button type="button" className="link" onClick={() => go(null)}>{t.boredBack}</button>
              </div>
            </>
          )}
        </div>
        <Drowsy awake={over} />
      </div>
      <div className={s.right}>
        <p className="unseen" lang={lang}>{at === null || !passed[at + 1] ? (at === null ? passed[0].text : land.before + land.line) : passed[at + 1].text}</p>
        <div className={s.stack} aria-hidden="true">
          <div className={s.landing}>{sheet(land.page, <p className={s.around}>{typeset(land.before)}<Marked drawn={over}>{typeset(land.line)}</Marked>{typeset(land.after)}</p>, 2)}</div>
          {passed.map((p, i) => <Fan key={p.say} shut={SHUT[i] ?? SHUT[1]} folded={at !== null && at >= i}>{sheet(p.page, <p>{typeset(p.text)}</p>, Math.min(i, 1))}</Fan>).reverse()}
        </div>
      </div>
    </div>
  );
}
