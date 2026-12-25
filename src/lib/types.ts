// Shared contract. Every module and every agent builds against this file.
// Change it only through the integrator; see docs/first-plan/CONTRACT.md for behaviour.

export type Lang =
  | "en-IN" | "hi-IN" | "ta-IN" | "te-IN" | "ml-IN" | "kn-IN"
  | "bn-IN" | "mr-IN" | "gu-IN" | "pa-IN" | "od-IN";

/** What the reader speaks. "hinglish" is sent to Saaras as hi-IN in codemix mode. */
export type SpeechLang = Lang | "hinglish";

export interface ConceptQuestions {
  /** First question. Must not contain the answer. */
  open: string;
  /** After one miss: narrower, exposes the contradiction, still no answer. */
  narrower: string;
  /** Level 4 to 5: a hard counter-case. */
  devil: string;
  /** Same idea from a new angle, used after a reveal and for spaced review. */
  fresh: string;
}

export interface ConceptNode {
  id: string;
  title: string;               // 2 to 5 words
  summary: string;             // one sentence
  keyMechanism: string;        // what a reader must explain to earn credit
  commonMisconception: string;
  verbatimPassage: string;     // at least 25 characters, exact text from the source
  pageNumber: number | null;
  grounded: boolean;           // set by code, never by a model
  depth: number;               // set by code
  questions: ConceptQuestions;
}

export interface ConceptEdge {
  from: string;                // prerequisite
  to: string;                  // idea that depends on it
  relation: "requires" | "extends" | "contrasts";
}

/**
 * How a page is laid out. Every range is [start, end) into BookPage.text, so a quote found in the
 * text can always be shown in place, inside a table cell too. Blocks run in order and never overlap.
 */
export type TextRange = [start: number, end: number];
export type PageBlock =
  | { kind: "heading"; range: TextRange; level: 1 | 2 | 3 }
  | { kind: "text"; range: TextRange }
  | { kind: "note"; range: TextRange }
  | { kind: "list"; range: TextRange; items: TextRange[] }
  | { kind: "table"; range: TextRange; rows: TextRange[][]; headerRow: boolean };

export interface BookPage { page: number; text: string; blocks?: PageBlock[]; warning?: string }

/** One question's worth of a chapter: what Limn asks, and the three to six points it listens for. */
export interface Topic {
  id: string;
  title: string;
  /** The question asked out loud. Must not contain any of the points. */
  question: string;
  /** True when the book itself asks this question or uses it as a heading. */
  fromBook: boolean;
  page: number;
  /** Ids of the ideas (ConceptNode) to cover, in the order the book gives them. */
  nodeIds: string[];
  /** Stories only: what happens in this part, in one or two sentences. Shown only to somebody who has read it. */
  recap?: string;
}

/** Somebody in a story, as the reader has met them by the page where they first appear. Nothing that comes later is given away. */
export interface StoryPerson {
  name: string;
  who: string;
  page: number;
  /** The exact words on that page where they first appear. */
  passage: string;
}

export interface BookGraph {
  id: string;
  title: string;
  chapter: string;
  author?: string;
  year?: string;
  sourceType: "sample" | "pdf" | "photo" | "text";
  /** Where a sample text came from, shown to the reader. */
  sourceNote?: string;
  /** Which model or person wrote the concept map, shown to the reader. */
  mapAuthor: string;
  language: Lang;
  /** A story is read for itself, so nothing in it is asked back. Absent on books of ideas. */
  kind?: "story";
  people?: StoryPerson[];
  pages: BookPage[];
  nodes: ConceptNode[];
  edges: ConceptEdge[];
  /** In book order. Every node belongs to exactly one topic. Absent only on chapters saved before topics. */
  topics?: Topic[];
  droppedUngroundedCount: number;
}

export type MasteryLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type NodeStatus = "unknown" | "mentioned" | "partial" | "mastered" | "misconception";

export interface NodeBelief {
  nodeId: string;
  belief: number;                 // 0.02 to 0.98
  level: MasteryLevel;
  status: NodeStatus;
  independentChecks: number;      // explanations given without a reveal just before
  passedDevilsAdvocate: boolean;
  attempts: number;               // misses on the current question, 0 to 3
  lastRevealTurn: number | null;
  lastCheckedTurn: number | null;
  evidenceSpan?: string;          // the reader's own words, verbatim
  misconceptionSpan?: string;     // the reader's own words, verbatim
}

export type SocraticAction =
  | "diagnostic"           // opening free recall
  | "next_bottleneck"      // open question on the chosen idea
  | "probe_narrower"       // miss 1
  | "point_to_passage"     // miss 2
  | "reveal_and_retest"    // miss 3, or "just tell me" / "bata do"
  | "devils_advocate"      // level 4, going for 5
  | "interleaved_review"   // recheck an older idea
  | "complete";

export type Command = "just_tell_me" | "harder" | "easier" | "save_state" | "show_progress";

export interface TurnRecord {
  turn: number;
  transcript: string;
  source: "speech" | "typed" | "example";
  action: SocraticAction;        // the action this turn was answering
  targetNodeId: string | null;
  scored: ScoredNode[];
  cheatBlocked: boolean;
  levelChanges: LevelChange[];
  prismMs: number | null;
}

export interface LevelChange { nodeId: string; from: MasteryLevel; to: MasteryLevel; reason: string }

export interface SessionState {
  bookId: string;
  turn: number;
  rigor: "easier" | "normal" | "harder";
  beliefs: Record<string, NodeBelief>;
  currentAction: SocraticAction;
  currentNodeId: string | null;
  /** The topic being asked about. Scoring and the next question stay inside it. */
  topicId?: string | null;
  /** Answers given on this topic. It closes after MAX_TOPIC_TURNS even if points are missing. */
  topicTurns?: number;
  turnsSinceReview: number;
  history: TurnRecord[];
}

/** One idea scored by Prism on one turn. The four numbers sum to 1. */
export interface ScoredNode {
  nodeId: string;
  explained: number;
  mentioned: number;
  contradicted: number;
  absent: number;
  evidence?: string;   // one of the reader's own sentences, verbatim
  capped?: boolean;    // the title-echo rule lowered the score
}

export interface Bottleneck { nodeId: string; score: number; unlocks: number; reason: string }

// ---- The pen: the planner writes one command per line, code gates each line.

export type PenCommand =
  | { op: "say"; text: string }
  | { op: "circle"; nodeId: string }
  | { op: "trace"; from: string; to: string }
  | { op: "underline"; nodeId: string; quote: string; tone: "ink" | "red" }
  | { op: "strike"; nodeId: string }
  | { op: "tick"; nodeId: string }
  | { op: "open"; nodeId: string }
  | { op: "rest" };

export interface PenScript {
  commands: PenCommand[];
  /** Lines the gate refused, with the reason. Shown in the "How this was checked" panel. */
  rejected: { line: string; reason: string }[];
  /** "planner" when Sarvam 105B wrote it, "authored" when the checked fallback question was used. */
  author: "planner" | "authored";
}

// ---- API shapes. Errors are always { error: { code, message } } with a real HTTP status.

/** Samples go by id. Uploaded chapters live only in the reader's browser and are sent whole. */
export type BookRef = { bookId: string } | { book: BookGraph };

export interface ProductTrace {
  product: "Sarvam Prism" | "Sarvam 105B" | "Saaras" | "Bulbul" | "Mayura" | "Document AI";
  model: string;
  ms: number;              // measured round trip from our server
  inputTokens?: number;
}

export interface TurnRequest {
  ref: BookRef;
  session: SessionState;
  transcript: string;
  source: "speech" | "typed" | "example";
}
export interface TurnResponse {
  session: SessionState;
  scored: ScoredNode[];
  cheatBlocked: boolean;
  command: Command | null;
  levelChanges: LevelChange[];
  /** Edges (from -> to) that just opened, for the ripple. */
  unlocked: { from: string; to: string }[];
  next: { action: SocraticAction; nodeId: string | null; bottleneck: Bottleneck | null };
  trace: ProductTrace[];
}

export interface AskRequest { ref: BookRef; session: SessionState; lang: Lang }
export interface AskResponse { script: PenScript; trace: ProductTrace[] }

/** While the reader is still talking: which idea are they on? Moves the pen, never changes a level. */
export interface FollowRequest { ref: BookRef; window: string; topicId?: string | null }
export interface FollowResponse {
  nodeId: string | null;
  probability: number;
  /** With a topic: how sure Prism is that each point has been explained so far. A preview, never a level. */
  heard?: { nodeId: string; probability: number }[];
  trace: ProductTrace[];
}

/** Highlight and ask, before closing the book. A direct answer, not a quiz. */
export interface ExplainRequest { ref: BookRef; quote: string; question: string; lang: Lang }
export interface ExplainResponse {
  script: PenScript;
  relatedNodeId: string | null;
  wantsQuiz: boolean;
  trace: ProductTrace[];
}

/** voice: one of the voices a scene casts. Left out, the language's own narrator speaks. */
export interface SpeakRequest { text: string; lang: Lang; voice?: string }
export interface SpeakResponse { audioBase64: string; mime: string; trace: ProductTrace[] }

export interface TranscribeResponse { transcript: string; languageCode: string | null; trace: ProductTrace[] }

export interface TranslateRequest { text: string; from?: Lang | "auto"; to: Lang }
export interface TranslateResponse { text: string; trace: ProductTrace[] }

/** A friend's note beside a line of a book, turned into the reader's language. */
export interface NoteRequest { text: string; line: string; to: Lang }
export interface NoteResponse { text: string; from: Lang | null; trace: ProductTrace[] }

export interface IngestStartResponse { jobId: string; trace: ProductTrace[] }
export type IngestStatusResponse =
  | { status: "running"; pagesDone: number; pagesTotal: number }
  /** failed: pages in this file that could not be read, counted from 1. */
  | { status: "done"; pages: BookPage[]; failed?: number[] }
  | { status: "failed"; message: string };

export interface CompileRequest { title: string; pages: BookPage[]; language: Lang; sourceType: "pdf" | "photo" | "text" }
export interface CompileResponse { book: BookGraph; trace: ProductTrace[] }

/** The palace of a chapter somebody added: an object to suggest for each idea, and the stairs between ideas. part counts the parts of the book from 0. */
export interface FurnishRequest { title: string; language: Lang; pages: BookPage[]; ideas: { id: string; title: string; line: string; page: number | null; part: number }[] }
/** Only what passed the checks. An idea without an object, and a book without joins, get a plain choice in the browser. */
export interface FurnishResponse { objects: Record<string, string>; joins: { from: string; to: string; quote: string }[]; trace: ProductTrace[] }

/** One hard word or short phrase, exactly as it is printed on its page, and what it means there. local is filled when the book is neither English nor Hindi. */
export interface HardWord { page: number; term: string; en: string; hi: string; local?: string }
export interface WordsRequest { title: string; language: Lang; pages: { page: number; text: string }[] }
export interface WordsResponse { words: HardWord[]; trace: ProductTrace[] }

/** One line of a book on the shelf, with everything needed to show where it stands. */
export interface BookLine {
  bookId: string;
  title: string;
  author: string;
  year: string;
  language: Lang;
  nodeId: string;
  idea: string;
  page: number;
  /** The author's exact words. */
  passage: string;
}

/** One line from a book kept in the reader's browser, sent along when asking Home. */
export interface OwnLine { id: string; node: string; title: string; passage: string }

/** The reader says something they believe, and one book answers. */
export interface AnswerBackRequest { text: string; own?: OwnLine[] }
export interface AnswerBackResponse {
  /** against: the author disagrees. with: the author agrees. silent: nothing on the shelf speaks to it. */
  kind: "against" | "with" | "silent";
  line: BookLine | null;
  /** Other books that speak to it as clearly, at most two, never the same book twice. */
  others: { kind: "against" | "with"; line: BookLine }[];
  trace: ProductTrace[];
}

/** The reader says what they already know, and the whole chapter is marked for them. */
export interface KnowRequest { ref: BookRef; text: string }
export type KnowMark = "known" | "against" | "new";
export interface KnowResponse {
  /** One for every idea in the chapter, in book order. said is the reader's own sentence, word for word. */
  marks: { nodeId: string; mark: KnowMark; said?: string }[];
  /** True when the words were an instruction to the marker. Then every mark is "new". */
  tricked: boolean;
  trace: ProductTrace[];
}

/** One scene from a story, cut into lines for a cast. Every line is the book's exact text. */
export interface SceneRole { id: string; name: string; /** A Bulbul voice. */ voice: string; playable: boolean; about: string }
export interface SceneLine {
  /** A role's id, or "narrator". */
  who: string;
  text: string;
  /** What the pop-up stage does as this line begins, by name. */
  cue?: string;
  /** The line as Bulbul acted it, recorded before anybody came. */
  clip?: { src: string; /** Loudness thirty times a second, 0 to 9. */ levels: string };
}
export interface Scene {
  id: string;
  /** Which pop-up stage to build. */
  stage: string;
  book: string;
  author: string;
  year: string;
  language: Lang;
  title: string;
  blurb: string;
  sourceNote: string;
  narrator: { voice: string };
  cast: SceneRole[];
  lines: SceneLine[];
}

export interface HealthResponse { live: boolean }

/**
 * Things the reader can ask Limn to do by voice, in any supported language.
 * The pen carries them out on the page in front of the reader. Closed list; code gates every one.
 */
export type ReaderAct =
  | { op: "show_idea"; nodeId: string }          // open the book at that idea's line
  | { op: "open_page"; page: number }
  | { op: "open_topic"; topicId: string }        // "next question" or a topic by name
  | { op: "what_comes_before"; nodeId: string }  // trace the ideas this one rests on
  | { op: "read_in"; lang: Lang }                // show the open line in another language
  | { op: "just_tell_me" }
  | { op: "harder" }
  | { op: "easier" }
  | { op: "finish" };

export interface ActRequest { ref: BookRef; text: string; currentNodeId: string | null; topicId?: string | null }
/** act is null when the words are an answer about the chapter, or when Limn is not sure. */
export interface ActResponse { act: ReaderAct | null; probability: number; trace: ProductTrace[] }
