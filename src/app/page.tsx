import type { Metadata } from "next";
import Link from "next/link";
import { AddChapter } from "@/components/AddChapter";
import { Answer } from "@/components/home/Answer";
import { CarryOn } from "@/components/home/CarryOn";
import { Footer } from "@/components/home/Close";
import s from "@/components/home/Home.module.css";
import { Knows } from "@/components/home/Knows";
import { Losing } from "@/components/home/Losing";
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
  const samples = await listSamples();
  const smith = samples.find((b) => b.id === "adam-smith-division-of-labour");
  const seneca = samples.find((b) => b.id === "seneca-shortness-of-life");
  return (
    <div className={s.home}>
      <div className={`dawn ${s.sunrise}`} aria-hidden="true" />
      <header className="bar">
        <Wordmark />
        <nav className={s.links} aria-label="On this page">
          <a className="link" href="#shelf">The shelf</a><a className="link" href="#stories">Stories</a><a className="link" href="#add">Add your own</a><Link className="link" href="/palace">Your palace</Link>
        </nav>
        <CarryOn outlines={samples.map(outline)} />
      </header>
      <main>
        <Answer />
        <section id="shelf" className={s.shelf} aria-labelledby="shelf-title">
          <Shelf books={samples} />
          <div>
            <h2 id="shelf-title">The shelf that answers you.</h2>
            <p>Each book is a chapter you can finish in one sitting. When one of them has something to say to you, it comes out by itself.</p>
          </div>
        </section>
        <Stories />
        {seneca && <Losing book={seneca} />}
        {smith && <Knows book={smith} />}
        <section id="add" aria-labelledby="add-title">
          <h2 id="add-title">Add your own.</h2>
          <AddChapter />
        </section>
      </main>
      <Footer />
    </div>
  );
}
