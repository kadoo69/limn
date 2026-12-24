import type { Metadata } from "next";
import Link from "next/link";
import { AddChapter } from "@/components/AddChapter";
import { Answer } from "@/components/home/Answer";
import { CarryOn } from "@/components/home/CarryOn";
import { Footer } from "@/components/home/Close";
import s from "@/components/home/Home.module.css";
import { City } from "@/components/home/City";
import { Land } from "@/components/home/Land";
import { Ribbon } from "@/components/home/Ribbon";
import { Stories } from "@/components/home/Stories";
import { Shelf } from "@/components/Shelf";
import { Wordmark } from "@/components/Wordmark";
import { BRAND } from "@/lib/brand";
import type { BookGraph, BookLine } from "@/lib/types";
import { listSamples } from "./read/samples";

const about = "Say something you believe, and a writer answers in the exact words of their book.";
export const metadata: Metadata = { title: { absolute: `${BRAND.name}: the first book that reads you` }, description: about };

/** What it takes to find the chapter someone left open, without sending the shelf twice. */
const outline = (book: BookGraph): BookGraph => ({
  ...book, pages: [], edges: [], topics: undefined, sourceNote: undefined,
  nodes: book.nodes.map((n) => ({ ...n, summary: "", keyMechanism: "", commonMisconception: "", verbatimPassage: "", questions: { open: "", narrower: "", devil: "", fresh: "" } })),
});

/** The first thing anybody reads here: a belief we put to the shelf, and the line it chose. Both are in docs/SHELF-CHECK.md. */
const FIRST = { said: "Travelling somewhere new will fix how I feel.", bookId: "emerson-self-reliance", nodeId: "travel-cannot-escape" };

function firstLine(samples: BookGraph[]): BookLine | null {
  const book = samples.find((b) => b.id === FIRST.bookId);
  const node = book?.nodes.find((n) => n.id === FIRST.nodeId);
  if (!book || !node) return null;
  return { bookId: book.id, title: book.title, author: book.author ?? "", year: book.year ?? "", language: book.language, nodeId: node.id, idea: node.title, page: node.pageNumber ?? 1, passage: node.verbatimPassage };
}

export default async function Home() {
  const samples = await listSamples();
  const line = firstLine(samples);
  return (
    <div className={s.home}>
      <header className="bar">
        <Wordmark />
        <nav className={s.links} aria-label="On this page">
          <a className="link" href="#shelf">The shelf</a><a className="link" href="#stories">Stories</a><a className="link" href="#add">Add your own</a><Link className="link" href="/palace">Your palace</Link>
        </nav>
        <CarryOn outlines={samples.map(outline)} />
      </header>
      <main>
        <div className={s.room}>
          <div className={s.desk}>
            <span className={s.table} aria-hidden="true" />
            <Answer first={line && { said: FIRST.said, line }} />
          </div>
          <div className={s.case}>
            <div className={s.lip} aria-hidden="true" />
            <section id="shelf" className={`${s.niche} ${s.shelf}`} aria-label="The shelf"><Shelf books={samples} /></section>
            <div className={s.rail} aria-hidden="true"><p>Take one down.</p></div>
            <section id="add" className={`${s.niche} ${s.own}`} aria-label="Add your own"><AddChapter /></section>
            <div className={s.plinth} aria-hidden="true" />
            <Ribbon className={s.ribbon} />
          </div>
        </div>
        <Land><Stories /><City /></Land>
      </main>
      <Footer />
    </div>
  );
}
