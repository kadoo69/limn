import type { Metadata } from "next";
import { AddChapter } from "@/components/AddChapter";
import { readAccuracy } from "@/components/home/accuracy";
import { Answer } from "@/components/home/Answer";
import { CarryOn } from "@/components/home/CarryOn";
import { Footer } from "@/components/home/Close";
import s from "@/components/home/Home.module.css";
import { Knows } from "@/components/home/Knows";
import { Stories } from "@/components/home/Stories";
import { Shelf } from "@/components/Shelf";
import { Wordmark } from "@/components/Wordmark";
import { BRAND } from "@/lib/brand";
import type { BookGraph } from "@/lib/types";
import { listSamples } from "./read/samples";

const about = "Say something you believe, and a writer answers in the exact words of their book.";
export const metadata: Metadata = { title: { absolute: `${BRAND.name}: the first book that reads you` }, description: about };

/** What it takes to find the chapter someone left open, without sending the shelf twice. */
const outline = (book: BookGraph): BookGraph => ({
  ...book, pages: [], edges: [], topics: undefined, sourceNote: undefined,
  nodes: book.nodes.map((n) => ({ ...n, summary: "", keyMechanism: "", commonMisconception: "", verbatimPassage: "", questions: { open: "", narrower: "", devil: "", fresh: "" } })),
});

export default async function Home() {
  const [samples, accuracy] = await Promise.all([listSamples(), readAccuracy()]);
  const smith = samples.find((b) => b.id === "adam-smith-division-of-labour");
  return (
    <div className={s.home}>
      <div className={`dawn ${s.sunrise}`} aria-hidden="true" />
      <header className="bar">
        <Wordmark />
        <nav className={s.links} aria-label="On this page">
          <a className="link" href="#stories">Stories</a><a className="link" href="#shelf">The shelf</a><a className="link" href="#add">Add your own</a>
        </nav>
        <CarryOn outlines={samples.map(outline)} />
      </header>
      <main>
        <Answer />
        <Stories />
        {smith && <Knows book={smith} accuracy={accuracy} />}
        <section id="shelf" className={s.shelf} aria-labelledby="shelf-title">
          <h2 id="shelf-title">The shelf.</h2>
          <p>Each one is a chapter you can finish in one sitting. These are the books that answer you.</p>
          <Shelf books={samples} />
        </section>
        <section id="add" aria-labelledby="add-title">
          <h2 id="add-title">Add your own.</h2>
          <AddChapter />
        </section>
      </main>
      <Footer />
    </div>
  );
}
