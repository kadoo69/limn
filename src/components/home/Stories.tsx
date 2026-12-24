import Link from "next/link";
import { PopUp } from "./PopUp";
import s from "./Stories.module.css";

const STORIES = [
  { id: "alice-tea-party", scene: "teaParty", title: "A Mad Tea-Party", lang: "en", from: "Lewis Carroll, 1865", say: "The table is laid, and nobody invited you." },
  { id: "cabuliwallah", scene: "cabuliwallah", title: "The Cabuliwallah", lang: "en", from: "Rabindranath Tagore, 1892", say: "A stranger from Kabul stops at your door." },
  { id: "idgah", scene: "idgah", title: "ईदगाह", lang: "hi", from: "Premchand, 1933", say: "Eid morning, and three paise to spend." },
] as const;

/** Three scenes with a part left open. */
export function Stories() {
  return (
    <section id="stories" className={s.stories} aria-labelledby="stories-title">
      <header>
        <h2 id="stories-title">Step into a story.</h2>
        <p>Take a part and say the lines. The others in the scene speak back, word for word as they were written.</p>
      </header>
      <ul>
        {STORIES.map(({ id, scene, title, lang, from, say }) => (
          <li key={id}>
            <Link href={`/play/${id}`}>
              <PopUp scene={scene} />
              <strong lang={lang}>{title}</strong>
              <span>{from}</span>
              <em>{say}</em>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
