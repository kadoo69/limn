import type { Metadata } from "next";
import { SiteNav } from "@/components/SiteNav";
import { Wordmark } from "@/components/Wordmark";
import { shelved, wordsIn } from "@/components/home/bindings";
import { Begin, type Choice } from "@/components/together/Begin";
import s from "@/components/together/Begin.module.css";
import { OnePage, type Leaf } from "@/components/together/OnePage";
import { planOf } from "@/lib/citadel/plan";
import { partsOf } from "@/lib/client/sittings";
import type { BookGraph } from "@/lib/types";
import { listSamples } from "../read/samples";

const about = "Pick a book and send a friend the link. Their notes wait on the pages ahead, and open when you get there.";
export const metadata: Metadata = { title: "Read together", description: about };

const FIRST = "seneca-shortness-of-life";
/** The sentences of its page 2 that stand on the page beside the words. */
const SHOWN = { "2-0": 1, "2-1": 5 };

const leafOf = (book: BookGraph): Leaf => ({
  title: book.title, page: 2,
  paragraphs: Object.entries(SHOWN).map(([key, most]) =>
    partsOf(book).flatMap((p) => p.blocks).flatMap((b) => b.rows.flat()).filter((c) => c.key === key).flatMap((c) => c.sentences.slice(0, most).map((text, i) => ({ id: `${key}/${i}`, text })))),
});

export default async function TogetherPage() {
  const samples = await listSamples();
  const first = samples.find((b) => b.id === FIRST);
  if (!first) throw new Error("The page about reading together opens on a book that is not on the shelf.");
  const books = [first, ...shelved(samples.filter((b) => b.id !== FIRST))].map((b): Choice => ({
    id: b.id, title: b.title, author: b.author ?? "", language: b.language, minutes: Math.max(1, Math.round(wordsIn(b) / 240)), plan: planOf(b),
  }));
  return (
    <div className={s.page}>
      <header className="bar"><Wordmark /><SiteNav here="together" /></header>
      <main className={s.main}>
        <div className={s.words}>
          <h1>Read with a friend.</h1>
          <p>{about}</p>
          <Begin books={books} />
        </div>
        <div className={s.scene}><OnePage leaf={leafOf(first)} book={{ ...first, pages: [], edges: [], nodes: [], topics: undefined }} /></div>
      </main>
    </div>
  );
}
