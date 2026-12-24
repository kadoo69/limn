import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { SoundIcon } from "./icons";
import { LampButton } from "./LampButton";
import { Wordmark } from "./Wordmark";

/** The bar steps back while someone reads or talks, and returns when they move. */
export function ReaderHeader({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  const t = state.words;
  const { phase } = state;
  return (
    <header className="bar">
      <Wordmark />
      {phase !== "contents" && <button type="button" className="bar-title" lang={book.language} title={t.contents} onClick={reader.contents}>{book.title}</button>}
      <div className="bar-tools">
        <LampButton on={t.lampOn} off={t.lampOff} />
        {phase === "reading" && (
          <button type="button" className="round text-size" onClick={reader.nextTextSize} aria-label={`${t.textSize}: ${t.textSizes[state.textSize]}`} title={t.textSize}>
            <span aria-hidden="true">A</span><span aria-hidden="true">A</span>
          </button>
        )}
        {(phase === "recall" || phase === "reading") && (
          <button type="button" className="round" onClick={reader.toggleSound} aria-pressed={!state.muted} aria-label={state.muted ? t.voiceOn : t.voiceOff}>
            <SoundIcon off={state.muted} />
          </button>
        )}
        {phase === "recall" && <button type="button" className="link" data-act="finish" onClick={reader.finish}>{t.finish}</button>}
        {(phase === "reading" || phase === "finish") && <button type="button" className="link" onClick={reader.contents}>{t.contents}</button>}
      </div>
    </header>
  );
}
