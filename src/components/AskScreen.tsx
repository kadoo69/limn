import dynamic from "next/dynamic";
import type { ExampleAnswer } from "@/lib/client/chapter";
import { langOfText } from "@/lib/client/levels";
import { answersSince, pointsOf } from "@/lib/client/points";
import type { Reader } from "@/lib/client/reader";
import type { ReaderState } from "@/lib/client/readerState";
import { asStored, typeset } from "@/lib/client/typeset";
import { findTopic } from "@/lib/graph/topics";
import type { BookGraph, TurnRecord } from "@/lib/types";
import { sentencesOf } from "@/lib/client/chapter";
import { disagrees } from "@/lib/verify/marks";
import { AnswerDock } from "./AnswerDock";
import { By } from "./By";
import { ChecksPanel } from "./ChecksPanel";
import { ClosedBook } from "./ClosedBook";
import { ListeningFor } from "./ListeningFor";

const ConceptMap = dynamic(() => import("./ConceptMap").then((m) => m.ConceptMap), {
  ssr: false,
  loading: () => <div className="map" aria-hidden="true" style={{ minHeight: 240 }} />,
});
import { OpenPage } from "./OpenPage";
import { Question } from "./Question";
import { TopicDone } from "./TopicDone";
import { Shade } from "./Tree";

interface Props { book: BookGraph; reader: Reader; state: ReaderState; examples: ExampleAnswer[] }

/** The book is closed, and leans against a tree. One question, the reader's words, and a branch for each point Limn is listening for. */
export function AskScreen({ book, reader, state, examples }: Props) {
  const t = state.words;
  const { session, busy } = state;
  const points = pointsOf(book, state);
  const topic = findTopic(book, session?.topicId);
  const reviewed = points[0]?.node.questions.fresh;
  if (session?.currentAction === "complete" || state.last?.outcome === "unscored") {
    return <TopicDone book={book} reader={reader} state={state} points={points} question={state.reviewing ? (reviewed ?? "") : (topic?.question ?? "")} />;
  }
  const open = state.passageId !== null || state.openPage !== null;
  const answers = answersSince(session, state.topicStart);
  const quiet = busy === "listening" || state.draft.trim() !== "";
  return (
    <>
      <Shade leaves={state.view !== "map" || !reader.hasMap} />
      <section className="ask" aria-label={t.recallLabel}>
        <p className="ask-from">{state.reviewing ? t.reviewing : t.fromMemory}{topic?.fromBook && <span lang={book.language}>, {topic.title}</span>}</p>
        <Question state={state} />
        <AnswerDock book={book} reader={reader} state={state} examples={examples} />
        {state.last?.outcome === "tricked" && busy === "idle" && <p className="aside-note">{t.tricked}</p>}
        {answers.length > 0 && !quiet && state.said === null && (
          <div className="said-so-far">
            <h2>{t.saidSoFar}</h2>
            {[...answers].reverse().map((a) => <Said key={a.turn} book={book} answer={a} label={t.exampleAnswer} ui={t.lang} />)}
            {answers.at(-1)?.source === "speech" && <By model="saaras" did="Heard" lang={t.lang} />}
          </div>
        )}
        {state.live && answers.length > 0 && !quiet && (
          <div className="asks" data-shown={busy === "idle"}>
            <p>{t.youCanSay}</p>
            {t.asks.map((ask) => <button key={ask} type="button" disabled={busy !== "idle"} onClick={() => void reader.send(ask, "typed")}>“{ask}”</button>)}
          </div>
        )}
        <ChecksPanel book={book} state={state} />
      </section>
      {/* The list keeps its place while the book is open in front of it. */}
      <div className="ask-side" inert={open}>
        {reader.hasMap && state.view === "map" ? (
          <>
            <button type="button" className="link" onClick={() => reader.dispatch({ type: "view", view: "list" })}>{t.listeningFor}</button>
            <ConceptMap book={book} reader={reader} state={state} hidden={points.filter((p) => p.state === "blank" || p.state === "fading").map((p) => p.node.id)} />
          </>
        ) : (
          <ListeningFor book={book} reader={reader} state={state} points={points} />
        )}
        <button type="button" className="ask-book" data-act="book" aria-label={t.openBook} onClick={() => reader.read(session?.topicId ?? null)}>
          <ClosedBook book={book} named />
          <span aria-hidden="true">{t.openBook}</span>
        </button>
      </div>
      {open && <OpenPage key={`${state.passageId}-${state.openPage}`} book={book} reader={reader} state={state} />}
    </>
  );
}

/** One answer, with the sentences that earned something in full ink. */
function Said({ book, answer, label, ui }: { book: BookGraph; answer: TurnRecord; label: string; ui: string }) {
  const held = answer.scored.filter((s) => s.explained >= 0.5 && !s.capped && !disagrees(s) && s.evidence).map((s) => asStored(s.evidence ?? "").trim());
  return (
    <p lang={langOfText(answer.transcript, book.language)}>
      {answer.source === "example" && <small lang={ui}>{label}</small>}
      {sentencesOf(answer.transcript).map((s, i) => <span key={i} data-held={held.some((h) => h.includes(s.trim()) || s.includes(h))}>{typeset(s)}</span>)}
    </p>
  );
}
