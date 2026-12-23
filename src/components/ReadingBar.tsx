import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";

/** Phones only: the page and the map take turns, and closing the book is always in reach. */
export function ReadingBar({ reader, state }: { reader: Reader; state: ReaderState }) {
  const tab = (view: "page" | "map", label: string) => (
    <button type="button" aria-pressed={state.view === view} onClick={() => reader.dispatch({ type: "view", view })}>{label}</button>
  );
  return (
    <div className="reading-bar" data-dock>
      <div className="switch" role="group" aria-label="Show">{tab("page", "Page")}{tab("map", "Map")}</div>
      <button type="button" className="press" onClick={() => reader.closeBook()}>Close the book</button>
    </div>
  );
}
