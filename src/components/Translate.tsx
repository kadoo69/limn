import { LANG_NAMES, LANGS } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { Lang } from "@/lib/types";

interface Props { reader: Reader; state: ReaderState; source: Lang; id: string; text: string }

export function Translate({ reader, state, source, id, text }: Props) {
  const shown = state.translations[id];
  const waiting = shown !== undefined && shown.text === null;
  return (
    <div className="translate">
      <select
        className="link"
        aria-label="Read this passage in another language"
        value={shown?.lang ?? ""}
        disabled={waiting}
        onChange={(e) => {
          if (e.target.value) void reader.translate(id, text, e.target.value as Lang);
          else reader.dispatch({ type: "translation", key: id, value: null });
        }}
      >
        <option value="">{shown ? "Original only" : "Read it in"}</option>
        {LANGS.filter((l) => l !== source).map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
      </select>
      {waiting && <p className="quiet" role="status">Translating</p>}
      {shown?.text && <p className="translated" lang={shown.lang}>{shown.text}</p>}
    </div>
  );
}
