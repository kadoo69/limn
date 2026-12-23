import type {
  BookGraph, ExplainResponse, Lang, LevelChange, PenScript, ProductTrace, ScoredNode, SessionState, SpeechLang,
  TurnResponse,
} from "@/lib/types";
import type { PenLogEntry } from "./penRunner";

export type Phase = "reading" | "recall" | "finish";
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
  trace: ProductTrace[];
  log: PenLogEntry[];
}

export interface ReaderState {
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
  passageId: string | null;
  note: PageNote | null;
  cardId: string | null;
  view: "page" | "map";
  opened: { from: string; to: string }[];
  translations: Record<string, Translation>;
  notice: string | null;
  checks: Checks;
}

export type ReaderAction =
  | { type: "health"; live: boolean }
  | { type: "saved"; session: SessionState }
  | { type: "close-book"; session: SessionState }
  | { type: "open-book" }
  | { type: "finish" }
  | { type: "resume" }
  | { type: "session"; session: SessionState }
  | { type: "busy"; busy: Busy }
  | { type: "slow" }
  | { type: "heard"; text: string }
  | { type: "draft"; text: string }
  | { type: "turn"; response: TurnResponse; transcript: string; source: AnswerSource; aboutId: string | null }
  | { type: "unscored"; transcript: string; source: AnswerSource; aboutId: string | null }
  | { type: "script"; script: PenScript; trace: ProductTrace[] }
  | { type: "passage"; nodeId: string | null }
  | { type: "note"; note: { paragraph: string; quote: string } | null }
  | { type: "note-asking"; question: string }
  | { type: "note-answer"; response: ExplainResponse }
  | { type: "note-failed" }
  | { type: "card"; nodeId: string | null }
  | { type: "view"; view: "page" | "map" }
  | { type: "translation"; key: string; value: Translation | null }
  | { type: "notice"; text: string | null }
  | { type: "lang"; lang: SpeechLang }
  | { type: "muted"; muted: boolean }
  | { type: "trace"; trace: ProductTrace[] }
  | { type: "pen-log"; entry: PenLogEntry };

const NO_CHECKS: Checks = { scored: [], rejected: [], author: null, trace: [], log: [] };
const KEEP_CALLS = 14;
const KEEP_LOG = 40;

export function initialState(book: BookGraph): ReaderState {
  return {
    phase: "reading", session: null, saved: null, live: null, lang: book.language, muted: false, busy: "idle", slow: false,
    heard: "", draft: "", lines: [], last: null, passageId: null, note: null, cardId: null, view: "page", opened: [],
    translations: {}, notice: null, checks: NO_CHECKS,
  };
}

function withTrace(checks: Checks, trace: ProductTrace[]): Checks {
  return { ...checks, trace: [...checks.trace, ...trace].slice(-KEEP_CALLS) };
}

function spokenLines(script: PenScript): string[] {
  return script.commands.flatMap((c) => (c.op === "say" ? [c.text] : []));
}

export function reduce(state: ReaderState, action: ReaderAction): ReaderState {
  switch (action.type) {
    case "health":
      return { ...state, live: action.live };
    case "saved":
      return { ...state, saved: action.session };
    case "close-book":
      return {
        ...state, phase: "recall", session: action.session, saved: null, note: null, cardId: null, passageId: null, lines: [],
        last: null, notice: null, opened: [],
      };
    case "open-book":
      return { ...state, phase: "reading", saved: state.session, view: "page", cardId: null, passageId: null, busy: "idle", notice: null };
    case "finish":
      return { ...state, phase: "finish", busy: "idle", cardId: null, notice: null };
    case "resume":
      return { ...state, phase: "recall", notice: null };
    case "session":
      return { ...state, session: action.session };
    case "busy":
      return { ...state, busy: action.busy, slow: false, notice: action.busy === "idle" ? state.notice : null };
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
        last: {
          transcript: action.transcript, source: action.source, aboutId: action.aboutId,
          outcome: response.cheatBlocked ? "tricked" : "scored", changes: response.levelChanges, scored: response.scored,
        },
        checks: { ...withTrace(state.checks, response.trace), scored: response.scored },
      };
    }
    case "unscored":
      return {
        ...state, draft: "", heard: "", busy: "idle", opened: [],
        last: { transcript: action.transcript, source: action.source, aboutId: action.aboutId, outcome: "unscored", changes: [], scored: [] },
      };
    case "script": {
      const { script } = action;
      const opens = script.commands.find((c) => c.op === "open" || c.op === "underline");
      return {
        ...state,
        busy: "idle",
        slow: false,
        lines: spokenLines(script),
        passageId: opens && "nodeId" in opens ? opens.nodeId : null,
        checks: { ...withTrace(state.checks, action.trace), rejected: script.rejected, author: script.author },
      };
    }
    case "passage":
      return { ...state, passageId: action.nodeId };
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
        checks: { ...withTrace(state.checks, response.trace), rejected: response.script.rejected, author: response.script.author },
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
      return { ...state, notice: action.text };
    case "lang":
      return { ...state, lang: action.lang };
    case "muted":
      return { ...state, muted: action.muted };
    case "trace":
      return { ...state, checks: withTrace(state.checks, action.trace) };
    case "pen-log":
      return { ...state, checks: { ...state.checks, log: [...state.checks.log, action.entry].slice(-KEEP_LOG) } };
  }
}
