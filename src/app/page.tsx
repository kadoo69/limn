import { AddChapter } from "@/components/AddChapter";
import { Folio, type FolioStory } from "@/components/Folio";
import { Recording } from "@/components/Recording";
import { Shelf } from "@/components/Shelf";
import { Wordmark } from "@/components/Wordmark";
import { BRAND } from "@/lib/brand";
import type { Recording as RecordedRun } from "@/lib/client/reader";
import type { BookGraph } from "@/lib/types";
import { listSamples, readRecording } from "./read/samples";

const HERO = "william-james-habit";
const SPOTS: { id: string; x: number; y: number; from?: string }[] = [
  { id: "plasticity", x: 270, y: 112 },
  { id: "nerve-paths", x: 270, y: 258, from: "plasticity" },
  { id: "attention", x: 152, y: 404, from: "nerve-paths" },
  { id: "simplifies", x: 374, y: 404, from: "nerve-paths" },
  { id: "sensation-cue", x: 152, y: 544, from: "attention" },
  { id: "need-for-habit", x: 374, y: 544, from: "simplifies" },
];
const EXAMPLE = {
  told: "nerve-paths",
  said: "When a current goes down a path once, the path gets easier to travel.",
  levels: { plasticity: 4, "nerve-paths": 3, attention: 1, simplifies: 2 } as Record<string, 0 | 1 | 2 | 3 | 4 | 5>,
};

/** What the book on Home shows: a moment from the recorded session if there is one, or else a labelled example. */
function storyFor(book: BookGraph, recording: RecordedRun | null): FolioStory {
  const passage = (book.pages[0]?.text ?? "").split(/\s+/).slice(0, 96).join(" ");
  const shown = new Set(SPOTS.map((s) => s.id));
  const moment = recording?.bookId === book.id
    ? recording.steps.flatMap(({ turn }) => turn.levelChanges.filter((c) => c.to > c.from && shown.has(c.nodeId)).map((c) => ({ turn, told: c.nodeId })))
      .find(({ turn, told }) => (turn.session.beliefs[told]?.evidenceSpan?.length ?? 999) <= 110)
    : undefined;
  const beliefs = moment?.turn.session.beliefs;
  return {
    bookId: book.id,
    passage,
    told: moment?.told ?? EXAMPLE.told,
    said: (moment && beliefs?.[moment.told]?.evidenceSpan) || EXAMPLE.said,
    note: moment && recording ? `From a session recorded on ${recording.recordedAt.slice(0, 10)}.` : "An example, drawn from William James on habit.",
    ideas: SPOTS.map((spot) => ({
      ...spot,
      title: book.nodes.find((n) => n.id === spot.id)?.title ?? spot.id,
      level: beliefs ? (beliefs[spot.id]?.level ?? 0) : (EXAMPLE.levels[spot.id] ?? 0),
    })),
  };
}

export default async function Home() {
  const [samples, recording] = await Promise.all([listSamples(), readRecording()]);
  const hero = samples.find((b) => b.id === HERO);
  const recordedBook = samples.find((b) => b.id === recording?.bookId);
  const { word, said, kind, meaning } = BRAND.entry;
  return (
    <div className="home">
      <div className="dawn" aria-hidden="true" />
      <header className="bar"><Wordmark from /></header>
      <main>
        <section className="hero">
          <div className="hero-words">
            <h1>Close the book, and say <em>what you remember.</em></h1>
            <p>{BRAND.name} turns a chapter into a map of its ideas. Explain one out loud and ink spreads through it. Where your memory and the page differ, a light shows you the line.</p>
            <div className="hero-actions">
              {samples.length > 0 && <a className="press" href="#chapters">Choose a chapter</a>}
              <a className="link onward" href="#add">Add your own</a>
            </div>
            <p className="entry"><strong>{word}</strong> ({said}), <em>{kind}.</em> {meaning}</p>
          </div>
          {hero && <Folio story={storyFor(hero, recording)} />}
        </section>

        {recording && recordedBook && <Recording book={recordedBook} recording={recording} />}

        <section id="chapters" aria-labelledby="chapters-title">
          <h2 id="chapters-title">Three chapters to begin with</h2>
          <Shelf books={samples} />
        </section>

        <section id="add" aria-labelledby="add-title">
          <h2 id="add-title">Add your own</h2>
          <AddChapter />
        </section>
      </main>
    </div>
  );
}
