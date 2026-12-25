import { langOfText } from "@/lib/client/levels";
import type { Reader } from "@/lib/client/reader";
import type { Told as SoFar } from "@/lib/client/story";
import type { Words } from "@/lib/client/words";
import type { BookGraph } from "@/lib/types";
import s from "./story.module.css";

/** Where the story had got to: the part before, and on request the ones before that. */
export function WhereWeWere({ book, words: t, recaps }: { book: BookGraph; words: Words; /** In the order of the book. The last one is told. */ recaps: SoFar["recaps"] }) {
  const last = recaps.at(-1);
  if (!last) return null;
  const earlier = recaps.slice(0, -1);
  return (
    <section className={s.told}>
      <h2>{t.whereWeWere}</h2>
      <p lang={langOfText(last.recap, book.language)}>{last.recap}</p>
      {earlier.length > 0 && (
        <details>
          <summary>{t.fromTheStart}</summary>
          {earlier.map(({ part, recap }) => <p key={part.topic.id} lang={langOfText(recap, book.language)}>{recap}</p>)}
        </details>
      )}
    </section>
  );
}

/** Everybody met so far. Each name leads to the page where they first came in. */
export function WhoIsWho({ book, reader, words: t, people }: { book: BookGraph; reader: Reader; words: Words; people: SoFar["people"] }) {
  if (people.length === 0) return null;
  return (
    <section className={s.people}>
      <h2>{t.whoIsWho}</h2>
      <ul>
        {people.map((met) => (
          <li key={met.person.name}>
            <button type="button" data-tour="who" onClick={() => reader.meet(met)}>
              <strong lang={langOfText(met.person.name, book.language)}>{met.person.name}</strong>
              <b aria-label={t.pageLong(met.person.page)}>{met.person.page}</b>
              <small lang={langOfText(met.person.who, book.language)}>{met.person.who}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
