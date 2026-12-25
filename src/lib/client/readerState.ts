import { addJobs, type Done, type Job } from "./jobs";
import type { Belief } from "./belief";
import type { Known } from "./known";
import type {
  BookGraph, ExplainResponse, Lang, LevelChange, PenScript, ProductTrace, ScoredNode, SessionState, SpeechLang,
  TurnResponse,
} from "@/lib/types";
import { sentencesOf } from "./chapter";
import type { LastTime, Skip } from "./readOn";
import type { KeptGuess, Pad, Sticky } from "./stickies";
import type { PenLogEntry } from "./penRunner";
import { wordsFor, type Words } from "./words";

/** The contents page, a part of the chapter, one question with the book closed, and the end. */
export type Phase = "contents" | "reading" | "recall" | "finish";
/** Offered once, after the first spoken answer. The microphone never opens by itself without a yes. */
export type HandsFree = "off" | "offered" | "on" | "declined";
/** "hearing" is Saaras at work, "weighing" is Prism, "asking" is the pen choosing its next line. */
export type Busy = "idle" | "listening" | "hearing" | "weighing" | "asking";
export type AnswerSource = "speech" | "typed" | "example";

export interface TurnView {
  transcript: string;
  source: AnswerSource;
  outcome: "scored" | "tricked" | "unscored";
  aboutId: string | null;
  changes: LevelChange[];
  scored: ScoredNode[];
}

export interface PageNote {
  paragraph: string;
  quote: string;
  status: "open" | "asking" | "answered";
  question: string;
  lines: string[];
  relatedNodeId: string | null;
  wantsQuiz: boolean;
}

export interface Translation { lang: Lang; text: string | null }

export interface Checks {
  scored: ScoredNode[];
  rejected: PenScript["rejected"];
  author: PenScript["author"] | null;
  done: Done[];
  log: PenLogEntry[];
}

export interface ReaderState {
  /** What the screens say, in the book's language. */
  words: Words;
  phase: Phase;
  session: SessionState | null;
  /** A session kept from an earlier visit, offered but not forced. */
  saved: SessionState | null;
  live: boolean | null;
  lang: SpeechLang;
  muted: boolean;
  busy: Busy;
  slow: boolean;
  heard: string;
  draft: string;
  lines: string[];
  last: TurnView | null;
  /** The idea whose line the book is open at, after it was closed. */
  passageId: string | null;
  /** A page opened by number, with no idea in mind. */
  openPage: number | null;
  /** The reader's words the open page disagrees with. */
  said: string | null;
  /** Answers scored since the book was closed. */
  answered: number;
  /** Ideas the reader asked to be asked about again, on a day that has come. */
  due: string[];
  note: PageNote | null;
  cardId: string | null;
  view: "list" | "map";
  /** The part being read. Null is the whole chapter. */
  part: string | null;
  /** The part the reader was last in, from an earlier visit. */
  place: string | null;
  /** True when reading and asking take turns, part by part. */
  bySitting: boolean;
  /** One idea from last time, asked on its own. */
  reviewing: string | null;
  /** The turn at which this question was opened. */
  topicStart: number;
  /** Points that came up while the reader was still talking. */
  provisional: string[];
  /** Points that came up and did not hold. */
  fading: string[];
  handsFree: HandsFree;
  opened: { from: string; to: string }[];
  translations: Record<string, Translation>;
  notice: string | null;
  /** 0, 1 or 2: how large the book is printed. Kept in this browser. */
  textSize: number;
  /** How fast the voice is heard: one of SPEEDS. Kept in this browser. */
  speed: number;
  /** What the reader already knows, marked through the chapter. */
  known: Known | null;
  /** The belief this book answered on Home, when it was the one that answered. */
  belief: Belief | null;
  /** The book being read to the reader. Null when it is not. */
  aloud: Aloud | null;
  /** The dive through the part's own lines. Null when the reader is reading by themselves. */
  dive: Dive | null;
  /** The way past a dull stretch. at: the idea being told. over: the book is open at the line to go on from. */
  skip: (Skip & { at: number; over: boolean }) | null;
  /** Where the reader stopped on an earlier visit, or before going back to the contents. */
  stopped: LastTime | null;
  /** Where the reader was before they went to look at the page somebody in the story first came in on. */
  visiting: { part: string | null; /** Null when they came from the contents, and go back to the line they stopped at. */ y: number | null } | null;
  /** The slip with the story so far is out. */
  soFar: boolean;
  /** What the reader guessed on the book's notes. Kept in this browser, and never counted. */
  guesses: KeptGuess[];
  /** The reader's own notes, in book order. Kept in this browser. */
  stickies: Sticky[];
  /** The note being written or changed. */
  pad: Pad | null;
  /** True when the best next step is to press Talk again. */
  tryAgain: boolean;
  checks: Checks;
}

export type Aloud = "waiting" | "reading" | "paused";

/** stops: the ideas it goes down to, in the order they are printed. */
export interface Dive { stops: string[]; at: number; held: boolean; over: boolean }

export type ReaderAction =
  | { type: "known"; known: Known | null }
  | { type: "belief"; belief: Belief | null }
  | { type: "aloud"; aloud: Aloud | null }
  | { type: "dive"; dive: Dive | null }
  | { type: "skip"; skip: ReaderState["skip"] }
  | { type: "stopped"; stopped: LastTime | null }
  | { type: "visiting"; from: ReaderState["visiting"] }
  | { type: "so-far"; open: boolean }
  | { type: "guesses"; guesses: KeptGuess[] }
  | { type: "stickies"; stickies: Sticky[] }
  | { type: "pad"; pad: Pad | null }
  | { type: "health"; live: boolean }
  | { type: "saved"; session: SessionState }
  | { type: "due"; ids: string[] }
  | { type: "close-book"; session: SessionState; reviewing?: string | null; bySitting?: boolean }
  | { type: "open-book"; part: string | null; bySitting: boolean }
  | { type: "contents" }
  | { type: "place"; topicId: string }
  | { type: "provisional"; ids: string[] }
  | { type: "hands-free"; value: HandsFree }
  | { type: "finish" }
  | { type: "resume" }
  | { type: "session"; session: SessionState }
  | { type: "busy"; busy: Busy }
  | { type: "slow" }
  | { type: "heard"; text: string }
  | { type: "draft"; text: string }
  | { type: "turn"; response: TurnResponse; transcript: string; source: AnswerSource; aboutId: string | null; moment?: { nodeId: string; said: string } | null }
  | { type: "unscored"; transcript: string; source: AnswerSource; aboutId: string | null }
  | { type: "script"; script: PenScript; trace: ProductTrace[] }
  | { type: "passage"; nodeId: string | null; page?: number }
  | { type: "note"; note: { paragraph: string; quote: string } | null }
  | { type: "note-asking"; question: string }
  | { type: "note-answer"; response: ExplainResponse }
  | { type: "note-failed" }
  | { type: "card"; nodeId: string | null }
  | { type: "view"; view: "list" | "map" }
  | { type: "translation"; key: string; value: Translation | null }
  | { type: "notice"; text: string | null; tryAgain?: boolean }
  | { type: "lang"; lang: SpeechLang }
  | { type: "muted"; muted: boolean }
  | { type: "text-size"; size: number }
  | { type: "speed"; speed: number }
  | { type: "trace"; job: Job; trace: ProductTrace[] }
  | { type: "pen-log"; entry: PenLogEntry };

const NO_CHECKS: Checks = { scored: [], rejected: [], author: null, done: [], log: [] };
const KEEP_LOG = 40;

export function initialState(book: BookGraph): ReaderState {
  return {
    words: wordsFor(book.language), phase: "contents", session: null, saved: null, live: null, lang: book.language, muted: false, busy: "idle", slow: false,
    heard: "", draft: "", lines: [], last: null, passageId: null, openPage: null, said: null, answered: 0, due: [], note: null, cardId: null, view: "list", opened: [],
    part: null, place: null, bySitting: true, reviewing: null, topicStart: 0, provisional: [], fading: [], handsFree: "off",
    translations: {}, notice: null, textSize: 0, speed: 1, known: null, belief: null, aloud: null, dive: null, skip: null, stopped: null, visiting: null, soFar: false, guesses: [], stickies: [], pad: null, tryAgain: false, checks: NO_CHECKS,
  };
}

/** The book, closed again. */
const SHUT = { passageId: null, openPage: null, said: null } as const;

function withJobs(checks: Checks, job: Job, calls: ProductTrace[]): Checks {
  return { ...checks, done: addJobs(checks.done, job, calls) };
}

/** The words a question gives back to the reader. They are a line of their own. */
export const GIVEN_BACK = /^(?:You said|आपने कहा), “[^”]*”[.।]?/;

/** What the pen says, a line at a time. The question itself is always the last line. */
function spokenLines(script: PenScript): string[] {
  return script.commands.flatMap((c) => {
    if (c.op !== "say") return [];
    const given = GIVEN_BACK.exec(c.text)?.[0] ?? "";
    return [given, ...sentencesOf(c.text.slice(given.length))].map((s) => s.trim()).filter(Boolean);
  });
}

export function reduce(state: ReaderState, action: ReaderAction): ReaderState {
  switch (action.type) {
    case "health":
      return { ...state, live: action.live };
    case "saved":
      return { ...state, saved: action.session };
    case "due":
      return { ...state, due: action.ids };
    case "close-book":
      return {
        ...state, phase: "recall", session: action.session, saved: null, note: null, cardId: null, lines: [], ...SHUT,
        last: null, notice: null, tryAgain: false, opened: [], due: [], view: "list", draft: "", heard: "", provisional: [], fading: [],
        reviewing: action.reviewing ?? null, bySitting: action.bySitting ?? state.bySitting, topicStart: action.session.turn - (action.reviewing ? 0 : (action.session.topicTurns ?? 0)),
      };
    case "open-book":
      return {
        ...state, phase: "reading", part: action.part, bySitting: action.bySitting, place: action.part ?? state.place, view: "list",
        cardId: null, note: null, ...SHUT, busy: "idle", notice: null, due: [], visiting: null, soFar: false,
      };
    case "visiting":
      return { ...state, visiting: action.from, soFar: false };
    case "so-far":
      return { ...state, soFar: action.open };
    case "contents":
      return { ...state, phase: "contents", view: "list", cardId: null, note: null, ...SHUT, busy: "idle", notice: null, visiting: null };
    case "place":
      return { ...state, place: action.topicId };
    case "provisional":
      return { ...state, provisional: action.ids };
    case "hands-free":
      return { ...state, handsFree: action.value };
    case "finish":
      return { ...state, phase: "finish", busy: "idle", view: "list", cardId: null, ...SHUT, notice: null };
    case "resume":
      return { ...state, phase: "recall", view: "list", cardId: null, notice: null };
    case "session":
      return { ...state, session: action.session };
    case "busy":
      return { ...state, busy: action.busy, slow: false, notice: action.busy === "idle" ? state.notice : null, tryAgain: action.busy === "idle" && state.tryAgain };
    case "slow":
      return { ...state, slow: state.busy !== "idle" && state.busy !== "listening" };
    case "heard":
      return { ...state, heard: action.text };
    case "draft":
      return { ...state, draft: action.text };
    case "turn": {
      const { response } = action;
      return {
        ...state,
        session: response.session,
        draft: "",
        heard: "",
        opened: response.unlocked,
        ...SHUT,
        provisional: [],
        fading: state.provisional,
        handsFree: action.source === "speech" && state.handsFree === "off" ? "offered" : state.handsFree,
        ...(action.moment && { passageId: action.moment.nodeId, said: action.moment.said }),
        answered: state.answered + (response.cheatBlocked ? 0 : 1),
        last: {
          transcript: action.transcript, source: action.source, aboutId: action.aboutId,
          outcome: response.cheatBlocked ? "tricked" : "scored", changes: response.levelChanges, scored: response.scored,
        },
        checks: { ...withJobs(state.checks, "marked", response.trace), scored: response.scored },
      };
    }
    case "unscored":
      return {
        ...state, draft: "", heard: "", busy: "idle", opened: [], provisional: [], fading: [],
        last: { transcript: action.transcript, source: action.source, aboutId: action.aboutId, outcome: "unscored", changes: [], scored: [] },
      };
    case "script": {
      const { script } = action;
      const translations = { ...state.translations };
      delete translations.question;
      const opens = script.commands.find((c) => c.op === "open" || c.op === "underline");
      return {
        ...state,
        busy: "idle",
        slow: false,
        lines: spokenLines(script),
        translations,
        // The line that disagrees stays open while the question about it is asked.
        ...(opens && "nodeId" in opens ? { ...SHUT, passageId: opens.nodeId, said: opens.nodeId === state.passageId ? state.said : null } : state.said ? {} : SHUT),
        checks: { ...withJobs(state.checks, "asked", action.trace), rejected: script.rejected, author: script.author },
      };
    }
    case "passage":
      return { ...state, ...SHUT, passageId: action.nodeId, openPage: action.page ?? null };
    case "note":
      return {
        ...state,
        notice: null,
        note: action.note && { ...action.note, status: "open", question: "", lines: [], relatedNodeId: null, wantsQuiz: false },
      };
    case "note-asking":
      return state.note ? { ...state, note: { ...state.note, status: "asking", question: action.question } } : state;
    case "note-answer": {
      const { response } = action;
      if (!state.note) return state;
      return {
        ...state,
        note: {
          ...state.note, status: "answered", lines: spokenLines(response.script), relatedNodeId: response.relatedNodeId,
          wantsQuiz: response.wantsQuiz,
        },
        checks: { ...withJobs(state.checks, "explained", response.trace), rejected: response.script.rejected, author: response.script.author },
      };
    }
    case "note-failed":
      return state.note ? { ...state, note: { ...state.note, status: "open" } } : state;
    case "card":
      return { ...state, cardId: action.nodeId };
    case "view":
      return { ...state, view: action.view };
    case "translation": {
      const translations = { ...state.translations };
      if (action.value) translations[action.key] = action.value;
      else delete translations[action.key];
      return { ...state, translations };
    }
    case "notice":
      return { ...state, notice: action.text, tryAgain: action.tryAgain ?? false };
    case "lang":
      return { ...state, lang: action.lang };
    case "muted":
      return { ...state, muted: action.muted };
    case "known":
      return { ...state, known: action.known, heard: "", notice: null };
    case "belief":
      return { ...state, belief: action.belief };
    case "aloud":
      return { ...state, aloud: action.aloud, notice: action.aloud ? null : state.notice };
    case "dive":
      return { ...state, dive: action.dive, notice: action.dive ? null : state.notice };
    case "skip":
      return { ...state, skip: action.skip, notice: action.skip ? null : state.notice };
    case "stopped":
      return { ...state, stopped: action.stopped };
    case "guesses":
      return { ...state, guesses: action.guesses };
    case "stickies":
      return { ...state, stickies: action.stickies };
    case "pad":
      return { ...state, pad: action.pad, notice: action.pad ? null : state.notice };
    case "speed":
      return { ...state, speed: action.speed };
    case "text-size":
      return { ...state, textSize: action.size };
    case "trace":
      return { ...state, checks: withJobs(state.checks, action.job, action.trace) };
    case "pen-log":
      return { ...state, checks: { ...state.checks, log: [...state.checks.log, action.entry].slice(-KEEP_LOG) } };
  }
}
