"use client";

import { animate } from "motion";
import { useEffect, useLayoutEffect, useRef, type FormEvent, type RefObject } from "react";
import { langOfText } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { springs } from "@/lib/client/springs";
import { MOST, opening, TINTS, type Pad, type Sticky } from "@/lib/client/stickies";
import { hand } from "../home/hand";
import { MicIcon } from "../icons";
import { keepCaret, takeHold } from "./carry";
import { Grip } from "./Grip";
import { BinIcon } from "./icons";
import s from "./Notes.module.css";
import { withKeys } from "./hands";
import { pressDown } from "./useSettle";

interface Props { sticky: Sticky; pad: Pad | null; reader: Reader; state: ReaderState; away: boolean; /** Said on the note when friends can read it. */ seen: string | null }

/** A closed note says about six lines, so a long one does not fill the margin. Pressing it opens all of it. */
const CLOSED = 96;

const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The reader's own note, in their own hand. Pressing it lifts it off again to be changed. */
export function MyNote({ sticky, pad, reader, state, away, seen }: Props) {
  const t = state.words;
  const { text, tint } = pad ?? sticky;
  const writing = pad !== null;
  const sheet = useRef<HTMLDivElement>(null);
  const cast = useRef<HTMLElement>(null);
  const written = useRef<HTMLButtonElement>(null);
  const held = useRef(writing);

  // A blank note comes out of the button that was pressed.
  const from = useRef(pad?.from ?? null);
  useLayoutEffect(() => {
    const [el, start] = [sheet.current, from.current];
    from.current = null;
    if (!el || !start || isStill()) return;
    const box = el.getBoundingClientRect();
    animate(el, { x: [start.x - box.left, 0], y: [start.y - box.top, 0], scale: [0.5, 1] }, springs.sheet);
    animate(el, { opacity: [0, 1] }, { duration: 0.16 });
  }, []);

  useEffect(() => {
    if (held.current && !writing) {
      if (sheet.current) pressDown(sheet.current, cast.current);
      if (document.activeElement === document.body) {
        // A ring around the paper is for somebody who moves with the keys.
        written.current?.toggleAttribute("data-calm", !withKeys());
        written.current?.focus({ preventScroll: true });
      }
    }
    held.current = writing;
  }, [writing]);

  return (
    <aside className={`${s.slip} ${hand}`} data-slip={sticky.id} data-kind="own" data-tint={TINTS[tint]} data-at={sticky.at} data-keep-pen data-writing={writing} data-away={away} inert={away} aria-label={t.yourNote} lang={t.lang} onPointerDown={takeHold} onMouseDown={keepCaret}>
      <div className={s.hang}>
        <i className={s.cast} ref={cast} />
        <div className={s.sheet} ref={sheet} data-sheet>
          <i className={s.shadow} />
          {pad ? <Writing sheet={sheet} pad={pad} reader={reader} state={state} /> : (
            <button type="button" ref={written} className={s.written} data-lifts aria-label={t.changeNote(text)} onBlur={(e) => e.currentTarget.removeAttribute("data-calm")} onClick={() => reader.changeSticky(sticky.id)}>
              <span className={s.hand} lang={langOfText(text, reader.book.language)}>{opening(text, CLOSED)}</span>
              {seen && <small className={s.seen}>{seen}</small>}
            </button>
          )}
          <Grip words={t} />
        </div>
      </div>
    </aside>
  );
}

/** The same piece of paper while it is being written on. */
function Writing({ sheet, pad, reader, state }: { sheet: RefObject<HTMLDivElement | null>; pad: Pad; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const field = useRef<HTMLTextAreaElement>(null);
  const listening = state.busy === "listening";
  const hearing = state.busy === "hearing";
  useEffect(() => {
    const el = field.current;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(el.value.length, el.value.length);
    const keepVisible = () => {
      const slip = el?.closest<HTMLElement>("[data-slip]");
      if (!slip) return;
      const vv = window.visualViewport;
      if (!vv) return void slip.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const rect = slip.getBoundingClientRect();
      const visibleBottom = vv.offsetTop + vv.height - 12;
      const visibleTop = vv.offsetTop + 72;
      if (rect.bottom > visibleBottom) window.scrollBy({ top: rect.bottom - visibleBottom, behavior: "smooth" });
      else if (rect.top < visibleTop) window.scrollBy({ top: rect.top - visibleTop, behavior: "smooth" });
    };
    const isCoarse = window.matchMedia("(pointer: coarse)").matches;
    // On a phone the note can be under the fold or behind the keyboard when it opens.
    const timer = window.setTimeout(keepVisible, 80);
    const vv = isCoarse ? window.visualViewport : null;
    let vvTimer = 0;
    const onVvResize = () => {
      clearTimeout(vvTimer);
      vvTimer = window.setTimeout(keepVisible, 60);
    };
    vv?.addEventListener("resize", onVvResize);
    // A tap outside sticks the note; on touch screens ignore drags so scrolling does not close it.
    let downAt: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && sheet.current?.contains(e.target)) { downAt = null; return; }
      downAt = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) downAt = null;
    };
    const onUp = (e: PointerEvent) => {
      if (!downAt) return;
      downAt = null;
      if (!(e.target instanceof Node && sheet.current?.contains(e.target))) reader.stick();
    };
    const onCancel = () => { downAt = null; };
    const outside = (e: PointerEvent) => !(e.target instanceof Node && sheet.current?.contains(e.target)) && reader.stick();
    if (isCoarse) {
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    } else {
      window.addEventListener("pointerdown", outside);
    }
    window.addEventListener("pagehide", reader.stick);
    return () => {
      clearTimeout(timer);
      clearTimeout(vvTimer);
      vv?.removeEventListener("resize", onVvResize);
      if (isCoarse) {
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
      } else {
        window.removeEventListener("pointerdown", outside);
      }
      window.removeEventListener("pagehide", reader.stick);
    };
  }, [reader, sheet]);

  // What was said is on the paper, so a keyboard goes on from there. On a phone this would only bring the keys up over it.
  const heard = useRef(false);
  useEffect(() => {
    if (heard.current && !hearing && window.matchMedia("(hover: hover)").matches) field.current?.focus({ preventScroll: true });
    heard.current = hearing;
  }, [hearing]);

  const stick = (e: FormEvent) => {
    e.preventDefault();
    if (!hearing) reader.stick();
  };
  const throwAway = () => {
    const el = sheet.current;
    if (!el || isStill()) return reader.throwAway(pad.id);
    animate(el, { opacity: [1, 0] }, { duration: 0.2, delay: 0.12 });
    void animate(el, { y: -26, rotateX: 64 }, { duration: 0.32, ease: [0.4, 0, 0.7, 0.4] }).finished.then(() => reader.throwAway(pad.id));
  };
  const hint = listening ? t.listeningShort : hearing ? t.noteWriting : t.noteHint;
  return (
    <form className={s.writing} onSubmit={stick} onKeyDown={(e) => e.key === "Escape" && reader.stick()}>
      {/* Set twice in the same place: once unseen, to make the paper as tall as the words, and once to write on. */}
      <div className={s.field} lang={langOfText(pad.text || hint, reader.book.language)}>
        <span className={s.hand} aria-hidden="true">{pad.text || hint}{" "}</span>
        <textarea
          ref={field} className={s.hand} rows={1} value={pad.text} maxLength={MOST} readOnly={hearing} aria-label={t.yourNote} placeholder={hint}
          onChange={(e) => reader.write({ text: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && stick(e)}
        />
      </div>
      <div className={s.papers} role="group" aria-label={t.notePaper}>
        {TINTS.map((name, tint) => (
          <button key={name} type="button" data-tint={name} aria-label={t.notePapers[name]} title={t.notePapers[name]} aria-pressed={tint === pad.tint} onClick={() => reader.write({ tint })}><i /></button>
        ))}
      </div>
      <div className={s.tools}>
        {state.live && (
          <button type="button" className={s.tool} disabled={hearing} aria-pressed={listening} aria-label={listening ? t.noteSayStop : t.noteSay} title={listening ? t.noteSayStop : t.noteSay} onClick={() => (listening ? reader.stopListening() : void reader.listen("sticky"))}><MicIcon /></button>
        )}
        <button type="button" className={s.tool} aria-label={t.throwAway} title={t.throwAway} onClick={throwAway}><BinIcon /></button>
        <button type="submit" className={s.stick} disabled={hearing || listening || !pad.text.trim()}>{t.stickIt}</button>
      </div>
    </form>
  );
}
