"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { desk, type Trouble, type Work } from "@/lib/client/addChapter";
import { sentencesOf } from "@/lib/client/chapter";
import { By } from "../By";
import { arrive } from "./arrive";
import { Found, FoundWords } from "./Found";
import { OwnCover } from "./OwnCover";
import { PageFace } from "./PageFace";
import { readable, ReadAhead, status } from "./ReadAhead";
import a from "./add.module.css";
import s from "./wait.module.css";

const GAP = 10;
const SHAPE = 1.38;
const SIZES = [150, 128, 112, 98, 86, 76, 66, 58, 50, 42];
const LONGEST_LINE = 150;

/** The largest size at which every page can be seen at once. */
function grid(count: number, width: number, height: number) {
  const fit = (wide: number) => {
    const columns = Math.max(1, Math.floor((width + GAP) / (wide + GAP)));
    return { wide, columns, rows: Math.ceil(count / columns) };
  };
  return SIZES.map(fit).find(({ wide, rows }) => rows * (wide * SHAPE + GAP) - GAP <= height) ?? fit(SIZES[SIZES.length - 1]);
}

/** The first whole sentence on a page, as proof that it was read. */
function opening(text: string): string {
  const line = sentencesOf(text.replace(/\s+/g, " ")).map((x) => x.trim()).find((x) => x.length >= 40) ?? "";
  return line.length > LONGEST_LINE ? `${line.slice(0, line.lastIndexOf(" ", LONGEST_LINE))} …` : line;
}

/** Reading, and finding the questions, shown with the reader's own pages. Every count comes from Sarvam or from the pages themselves. */
export function Wait({ work, canChoose }: { work: Work; canChoose: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [width, setWidth] = useState(0);
  const [ahead, setAhead] = useState(false);
  const { phase, numbers, read, parts, cover, book } = work;
  const face = useCallback((n: number) => desk.face(n), []);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const watcher = new ResizeObserver(() => setWidth(el.clientWidth));
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [ahead]);

  const ready = phase === "ready" && book !== null;
  const settled = ready || phase === "trouble";
  // Someone who is reading is never moved. The news waits beside the page.
  useEffect(() => {
    if (!ahead) arrive(heading.current);
  }, [settled, ahead]);

  const pictures = work.sourceType !== "text";
  const bound = cover.length > 0 && phase !== "cutting" && phase !== "reading";
  const reading = parts.filter((p) => p.state === "reading");
  const lit = new Set(reading.map((p) => p.at[p.done]));
  const early = new Set(reading.flatMap((p) => p.at.slice(0, p.done)));
  const failed = new Set(parts.filter((p) => p.state === "failed").flatMap((p) => p.at));
  const count = Object.keys(read).length + early.size;

  const { wide, columns, rows } = grid(numbers.length, width, width < 520 ? 380 : 440);
  const tall = wide * SHAPE;
  const coverWide = width < 520 ? 210 : 264;
  const coverTall = Math.round(coverWide * 1.42);
  const high = bound || !pictures ? coverTall + 56 : Math.max(rows * (tall + GAP) + 16, 200);
  const used = Math.min(numbers.length, columns) * (wide + GAP) - GAP;

  const canRead = readable(work).some((p) => p.words.text.trim());
  if (ahead) {
    return (
      <section className={s.wait} data-ahead aria-label="Your chapter">
        <div className={`${s.words} ${s.beside}`}>
          <h3 ref={heading} tabIndex={-1} className={a.lead} lang={work.language}>{work.title || "Your pages"}</h3>
          {phase !== "trouble" && !ready && <p role="status" className={s.sum}>{status(work)}</p>}
          {phase === "trouble" && work.trouble && <Fix trouble={work.trouble} heading some canChoose={canChoose} />}
          {ready ? <FoundWords book={book} work={work} onSee={() => setAhead(false)} /> : phase !== "trouble" && (
            <div className={s.leave}><button type="button" className={`link ${a.link}`} onClick={desk.stop}>Stop</button></div>
          )}
        </div>
        <ReadAhead work={work} />
      </section>
    );
  }

  return (
    <section className={s.wait} data-phase={phase} aria-label="Adding your chapter">
      <div className={s.words}>
        <h3 ref={heading} tabIndex={-1} className={a.lead} lang={ready ? work.language : undefined}>{headline(work, count)}</h3>
        {phase === "reading" && <Reading work={work} />}
        {phase === "mapping" && <Finding since={work.mapping} />}
        {phase === "trouble" && work.trouble && <Fix trouble={work.trouble} some={Object.keys(read).length > 0} canChoose={canChoose} />}
        {ready && <FoundWords book={book} work={work} />}
        {(phase === "cutting" || phase === "reading" || phase === "mapping") && (
          <div className={a.actions}>
            {canRead && <button type="button" className={`press ${a.press} ${s.arriving}`} onClick={() => setAhead(true)}>Start reading</button>}
            <button type="button" className={`link ${a.link}`} onClick={desk.stop}>Stop</button>
          </div>
        )}
      </div>
      <div ref={stage} className={s.stage} style={ready ? { minHeight: high } : { height: high }}>
        {pictures && width > 0 && !ready && (
          <ol className={s.pages} data-bound={bound} aria-hidden="true">
            {numbers.map((n, i) => {
              const at = i + 1;
              const state = read[at] || early.has(at) ? "read" : failed.has(at) ? "failed" : lit.has(at) ? "lit" : "waiting";
              const x = bound ? (width - wide) / 2 + ((i * 7) % 5) - 2 : (i % columns) * (wide + GAP) + Math.max(0, (width - used) / 2);
              const y = bound ? (coverTall - tall) / 2 + 20 + ((i * 5) % 7) - 3 : Math.floor(i / columns) * (tall + GAP) + 8;
              return (
                <li
                  key={n} data-state={state}
                  style={{
                    width: wide, height: tall, transform: `translate(${x}px, ${y}px) scale(${bound ? (coverWide * 0.96) / wide : 1})`,
                    "--turn": `${(i % 20) * 60}ms`, "--fall": `${bound ? Math.min(i * 22, 620) : 0}ms`,
                  } as CSSProperties}
                >
                  <PageFace number={n} load={face} />
                </li>
              );
            })}
          </ol>
        )}
        {ready && width > 0 && <Found book={book} width={width} from={{ width: coverWide, height: coverTall }} />}
        {bound && (
          <div className={s.book} data-open={ready} style={{ width: coverWide, height: coverTall, "--after": pictures ? "760ms" : "0ms" } as CSSProperties}>
            <OwnCover title={work.title} lang={work.language} rows={cover} drawing={phase === "mapping" ? "now" : "done"} />
          </div>
        )}
      </div>
    </section>
  );
}

function headline({ phase, title, numbers, trouble, note }: Work, count: number): string {
  if (phase === "cutting") return note ? "Taking out your pages" : "Getting your pages ready";
  if (phase === "reading") return count === 0 ? "Reading your pages" : `${count} of ${numbers.length} ${numbers.length === 1 ? "page" : "pages"} read`;
  if (phase === "mapping") return "Finding the parts of your chapter";
  if (phase === "ready") return title;
  return trouble?.heading ?? "";
}

function Reading({ work }: { work: Work }) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurn((t) => t + 1), 4_600);
    return () => clearInterval(timer);
  }, []);
  const lines = Object.entries(work.read).map(([at, { text }]) => ({ page: work.numbers[Number(at) - 1], line: opening(text) })).filter((l) => l.line);
  const now = lines.length > 0 ? lines[turn % lines.length] : null;
  return (
    <div className={s.heard}>
      {now ? <blockquote key={now.page} lang={work.language}>“{now.line}”<cite>page {now.page}</cite></blockquote> : <p>Sarvam Document AI has them now.</p>}
      {now && <By model="documentAi" did="Read" />}
    </div>
  );
}

function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60 ? `${seconds} ${seconds === 1 ? "second" : "seconds"}` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

function Finding({ since }: { since: number | null }) {
  const [now, setNow] = useState(since ?? 0);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className={s.heard}>
      <p>Sarvam 105B is working out what your pages answer, and the points a good answer needs. A point stays only if its exact line is on your page.</p>
      <p className={s.time}>{clock(now - (since ?? now))} so far. A long chapter can take a few minutes.</p>
    </div>
  );
}

function Fix({ trouble, some, canChoose, heading = false }: { trouble: Trouble; some: boolean; canChoose: boolean; heading?: boolean }) {
  const main = {
    map: { label: "Try again", act: desk.drawAgain },
    pages: { label: "Read them again", act: desk.readAgain },
    fit: { label: "Use what fits", act: desk.drawWhatFits },
    keep: { label: "Keep this one", act: desk.keepAgain },
    choose: { label: canChoose ? "Choose other pages" : "Start again", act: desk.stop },
  }[trouble.fix];
  return (
    <div role="alert">
      {heading && <p><strong>{trouble.heading}</strong></p>}
      <p>{trouble.words}</p>
      <div className={a.actions}>
        <button type="button" className={`press ${a.press}`} onClick={main.act}>{main.label}</button>
        {trouble.fix === "pages" && some && <button type="button" className={`link ${a.link}`} onClick={desk.drawAgain}>Go on without them</button>}
        {trouble.fix !== "choose" && <button type="button" className={`link ${a.link}`} onClick={desk.stop}>{canChoose ? "Go back" : "Start again"}</button>}
      </div>
    </div>
  );
}
