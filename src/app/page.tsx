import { AddChapter } from "@/components/AddChapter";
import { readAccuracy } from "@/components/home/accuracy";
import { Footer, Sarvam } from "@/components/home/Close";
import s from "@/components/home/Home.module.css";
import { Honest } from "@/components/home/Honest";
import { Notes } from "@/components/home/Notes";
import { Opening } from "@/components/home/Opening";
import { homeBook } from "@/components/home/passage";
import { Story } from "@/components/home/Story";
import { Voice } from "@/components/home/Voice";
import { Why } from "@/components/home/Why";
import { Shelf } from "@/components/Shelf";
import { Wordmark } from "@/components/Wordmark";
import type { BookGraph } from "@/lib/types";
import { listSamples, readRecording, sampleExamples } from "./read/samples";

const JAMES = "william-james-habit";
const SMITH = "adam-smith-division-of-labour";

/** Enough of a sample to say how far a reader has got, without sending its pages twice. */
const outline = (book: BookGraph): BookGraph => ({ ...book, pages: [] });

export default async function Home() {
  const [samples, recording, accuracy, onHabit, onLabour] = await Promise.all([listSamples(), readRecording(), readAccuracy(), sampleExamples(JAMES), sampleExamples(SMITH)]);
  const james = samples.find((b) => b.id === JAMES);
  const smith = samples.find((b) => b.id === SMITH);
  const recorded = samples.find((b) => b.id === recording?.bookId);
  const page = james ? homeBook(james) : null;
  return (
    <div className={s.home}>
      <div className={`dawn ${s.sunrise}`} aria-hidden="true" />
      <header className="bar">
        <Wordmark from />
        <nav className={s.links} aria-label="On this page"><a className="link" href="#chapters">Chapters</a><a className="link" href="#add">Add your own</a></nav>
      </header>
      <main>
        {james && page && <Opening sample={james} page={page} played={recorded ?? null} recording={recorded ? recording : null} outlines={samples.map(outline)} />}
        {smith && <Story book={smith} examples={onLabour} />}
        <Notes />
        {smith && <Voice book={smith} />}
        <Why />
        <section id="chapters" aria-labelledby="chapters-title">
          <h2 id="chapters-title" className={s.title}>Three chapters to begin with</h2>
          <Shelf books={samples} />
        </section>
        <section id="add" aria-labelledby="add-title">
          <h2 id="add-title" className={s.title}>Add your own</h2>
          <AddChapter />
        </section>
        {james && <Honest book={james} examples={onHabit} accuracy={accuracy} />}
        <Sarvam />
      </main>
      <Footer />
    </div>
  );
}
