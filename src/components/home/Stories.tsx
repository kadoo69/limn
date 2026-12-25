import { readdir } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { PopUp } from "./PopUp";
import s from "./Stories.module.css";

const STORIES = [
  { id: "alice-tea-party", scene: "teaParty", title: "A Mad Tea-Party", lang: "en", from: "Lewis Carroll, 1865", say: "The table is laid, and nobody invited you." },
  { id: "cabuliwallah", scene: "cabuliwallah", title: "The Cabuliwallah", lang: "en", from: "Rabindranath Tagore, 1892", say: "A stranger from Kabul stops at your door." },
  { id: "idgah", scene: "idgah", title: "ईदगाह", lang: "hi", from: "Premchand, 1933", say: "Eid morning, and three paise to spend." },
] as const;

/** A card only opens once its scene is in the book box, so nobody is sent to a page that is not there. */
async function openScenes(): Promise<string[]> {
  "use cache";
  const files = await readdir(path.join(process.cwd(), "data", "scenes")).catch(() => []);
  return files.filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
}

/** Three scenes with a part left open, standing side by side on a board. */
export async function Stories({ niche }: { niche: string }) {
  const open = await openScenes();
  return (
    <section id="stories" className={`${niche} ${s.stories}`} aria-labelledby="stories-title">
      <h2 id="stories-title">Step into a story.</h2>
      <p>Take a part. The others answer what you say.</p>
      <ul>
        {STORIES.map(({ id, scene, title, lang, from, say }) => {
          const card = (
            <>
              <PopUp scene={scene} />
              <span className={s.words}>
                <strong lang={lang}>{title}</strong>
                <span>{from}</span>
                <em>{say}</em>
                <b>{open.includes(id) ? "Take a part" : "Opening soon"}</b>
              </span>
            </>
          );
          return <li key={id}>{open.includes(id) ? <Link href={`/play/${id}`}>{card}</Link> : <div>{card}</div>}</li>;
        })}
      </ul>
    </section>
  );
}