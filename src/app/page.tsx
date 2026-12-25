import type { Metadata } from "next";
import { AddChapter } from "@/components/AddChapter";
import { End } from "@/components/home/End";
import { Footer } from "@/components/home/Close";
import { Hero } from "@/components/home/Hero";
import s from "@/components/home/Home.module.css";
import { Ribbon } from "@/components/home/Ribbon";
import { Stories } from "@/components/home/Stories";
import { Together } from "@/components/home/Together";
import { Shelf } from "@/components/Shelf";
import { SiteNav } from "@/components/SiteNav";
import { Wordmark } from "@/components/Wordmark";
import { BRAND } from "@/lib/brand";
import type { BookGraph, BookLine } from "@/lib/types";
import { listSamples } from "./read/samples";

const about = "Tell it something you believe. A real author answers in their own words, with the page.";
export const metadata: Metadata = { title: { absolute: `${BRAND.name}: the first book that reads you` }, description: about };

/** The first thing anybody reads here: a belief we put to the shelf, and the line it chose. Both are in docs/SHELF-CHECK.md, row 3. */
const FIRST = { said: "Life is too short to do everything I want.", kind: "against", bookId: "seneca-shortness-of-life", nodeId: "long-enough-if-used" } as const;

function firstLine(samples: BookGraph[]): { book: BookGraph; line: BookLine } {
  const book = samples.find((b) => b.id === FIRST.bookId);
  const node = book?.nodes.find((n) => n.id === FIRST.nodeId);
  if (!book || !node) throw new Error("Home opens on a line that is not on the shelf.");
  return { book, line: { bookId: book.id, title: book.title, author: book.author ?? "", year: book.year ?? "", language: book.language, nodeId: node.id, idea: node.title, page: node.pageNumber ?? 1, passage: node.verbatimPassage } };
}

export default async function Home() {
  const samples = await listSamples();
  const { book, line } = firstLine(samples);
  return (
    <div className={`home ${s.home}`}>
      <header className="bar"><Wordmark /><SiteNav /></header>
      <main>
        <Hero first={{ said: FIRST.said, reply: { kind: FIRST.kind, line } }}>
          <h1>The first book that <em>reads you.</em></h1>
          <p>Tell it something you believe. A real author answers in their own words.</p>
        </Hero>
        <Together book={book} />
        <div className={s.case}>
          <div className={s.lip} aria-hidden="true" />
          <div className={s.back}>
            <section id="shelf" className={`${s.niche} ${s.shelf}`} aria-labelledby="shelf-title">
              <h2 id="shelf-title">Take a book.</h2>
              <p>{samples.length} real books. Read one, or argue with it.</p>
              <Shelf books={samples} />
            </section>
          </div>
          <div className={s.rail} aria-hidden="true"><p>Press a book to open it.</p></div>
          <div className={s.back}><Stories niche={s.niche} /></div>
          <div className={s.lip} aria-hidden="true" />
          <div className={s.back}><section id="add" className={`${s.niche} ${s.own}`} aria-label="Add your own book"><AddChapter /></section></div>
          <div className={s.plinth} aria-hidden="true" />
        </div>
        <End />
        <Ribbon />
      </main>
      <Footer />
    </div>
  );
}