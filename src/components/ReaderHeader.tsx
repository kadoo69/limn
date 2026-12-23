import { useSyncExternalStore } from "react";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { BookGraph } from "@/lib/types";
import { SoundIcon } from "./icons";
import { Wordmark } from "./Wordmark";

const NONE = () => 0;

export function ReaderHeader({ book, reader, state }: { book: BookGraph; reader: Reader; state: ReaderState }) {
  // Counted by the map once the ink has settled, so the number never runs ahead of what is on screen.
  const inked = useSyncExternalStore(reader.motion.subscribe, reader.motion.getInked, NONE);
  return (
    <header className="bar">
      <Wordmark />
      <p className="bar-title" lang={book.language}>{book.title}</p>
      <div className="bar-tools">
        {state.phase === "recall" && <p className="bar-count">{inked} of {book.nodes.length}<span> ideas in ink</span></p>}
        <button
          type="button" className="round" onClick={reader.toggleSound} aria-pressed={!state.muted}
          aria-label={state.muted ? "Turn the voice on" : "Turn the voice off"}
        >
          <SoundIcon off={state.muted} />
        </button>
        {state.phase === "reading" && <button type="button" className="press only-wide" onClick={() => reader.closeBook()}>Close the book</button>}
        {state.phase === "recall" && <button type="button" className="link" onClick={reader.finish}>Finish</button>}
        {state.phase === "finish" && <button type="button" className="link" onClick={reader.openBook}>Read again</button>}
      </div>
    </header>
  );
}
