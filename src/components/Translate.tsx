import { isStory } from "@/lib/client/story";
import { LANG_NAMES, LANGS } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import type { Lang } from "@/lib/types";
import { By } from "./By";

interface Props { reader: Reader; state: ReaderState; source: Lang; id: string; text: string }

/** Every language Mayura can write, each in its own script. */
export function Translate({ reader, state, source, id, text }: Props) {
  const t = state.words;
  const shown = state.translations[id];
  const waiting = shown !== undefined && shown.text === null;
  return (
    <div className="translate">
      <select
        className="link"
        data-act="read_in"
        aria-label={t.readInLabel}
        value={shown?.lang ?? ""}
        disabled={waiting}
        onChange={(e) => {
          if (e.target.value) void reader.translate(id, text, e.target.value as Lang);
          else reader.dispatch({ type: "translation", key: id, value: null });
        }}
      >
        <option value="">{shown ? t.original : t.readIn}</option>
        {LANGS.filter((l) => l !== source).map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
      </select>
      {waiting && <p className="quiet" role="status">{t.translating}</p>}
      {shown?.text && <p className="translated" lang={shown.lang}>{shown.text}{shown.text !== text && !isStory(reader.book) && <By model="mayura" did="Translated" lang={t.lang} />}</p>}
    </div>
  );
}
