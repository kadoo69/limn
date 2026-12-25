import { animate, motionValue } from "motion";
import { resolveDirectAct } from "@/lib/act/intent";
import { decodeState, encodeState } from "@/lib/export/markdown";
import { findTopic, MAX_TOPIC_TURNS, nextTopic, openTopic, topicsOf } from "@/lib/graph/topics";
import { authoredScript, withoutRepeat } from "@/lib/pen/script";
import { advance, detectCommand, newSession } from "@/lib/socratic/engine";
import type {
  AskResponse, BookGraph, Command, ConceptNode, Lang, PenCommand, PenScript, ProductTrace, ReaderAct, SessionState,
  SpeechLang, TurnResponse,
} from "@/lib/types";
import { disagrees } from "@/lib/verify/marks";
import { dueToday, forgetTomorrow } from "./again";
import { breathsOf, type Breath } from "./aloud";
import { api, ApiError, refOf, refWith } from "./api";
import { keepBelief, readBelief } from "./belief";
import { closeOver, isFlying, isShut, openFrom, turnOver } from "./bookFlight";
import { sentencesOf } from "./chapter";
import { recede } from "./focus";
import { EXPLAINED, isDisputed, langOfText, levelOf, nodeById, replyLang, wasAsked, weakest } from "./levels";
import { keepKnown, markBlocks, readKnown } from "./known";
import { MapMotion } from "./mapMotion";
import { keepPlace, keepSpeed, keepTextSize, readPlace, readSpeed, readTextSize, SPEEDS } from "./place";
import { PenRunner, type PenHost, type PenPlace } from "./penRunner";
import { forgetLast, keepLast, quotable, type Near } from "./lastRead";
import { putNote } from "./notePlaces";
import { keepStop, lastTime, lineAt, nodesOf, planSkip, readStop, startOf } from "./readOn";
import { springs } from "./springs";
import { initialState, reduce, type AnswerSource, type ReaderAction, type ReaderState } from "./readerState";
import { holdAudio, MicError, releaseAudio, VoiceCapture, type StopReason } from "./recorder";
import { blocksOfNode } from "./pageLayout";
import { checkStickies, keepGuesses, keepStickies, MOST, placeOfSticky, readMargins, sentenceOfQuote, type Pad, type Sticky } from "./stickies";
import { nextPart, partOfNode, partsOf, topicOfNode, type Part } from "./sittings";
import { dropSession, keepSession, readPageFace, readSession } from "./storage";
import { isStory, nextInStory, passPart, type Met } from "./story";
import { passedIn } from "./passed";
import { findRange } from "./textRange";
import { VoicePlayer } from "./voicePlayer";
import { troubleWords, type Words } from "./words";

const SLOW_MS = 6_000;
const GAIN_MS = 1_800;
const FOLLOW_BAR = 0.5;
/** A point comes up when Prism is this sure of it twice in a row. */
const HEARD_BAR = 0.7;
const HEARD_TWICE = 2;
const FOLLOW_CHARS = 1_900;
const TRANSLATE_CHARS = 900;
/** Anything longer is an answer, so nobody waits while Limn wonders whether it was a request. */
const ACT_WORDS = 25;
/** A line longer than this is underlined up to its first full stop. */
const LINE_CHARS = 170;
export const MAX_ANSWER = 2_000;

/** How long the page waits before it follows the voice again, once the reader has scrolled away. */
const LOOK_AROUND_MS = 5_000;

/** How much larger the page is while the reader is down among its lines. */
const CLOSER = 1.13;
const CAMERA_MS = 1_150;
/** How long the line somebody comes back to stands out. */
const FOUND_MS = 4_200;
/** The book opens before the dive starts. */
const OPENING_MS = 950;
const BETWEEN_MS = 650;
/** A note that is turning over is nearly down again by now, so the pen can start. */
const TURNING_MS = 850;

/** One real run against the Sarvam API, written by `npm run record`. */
export interface Recording {
  recordedAt: string;
  bookId: string;
  steps: { transcript: string; source: AnswerSource; turn: TurnResponse; ask: AskResponse }[];
}

/** Runs the reading and recall loop. All state goes through one reducer; React only subscribes. */
export class Reader {
  readonly pen: PenRunner;
  readonly nodes = new Map<string, HTMLElement>();
  readonly edges = new Map<string, SVGPathElement>();
  readonly pages = new Map<number, HTMLElement>();
  readonly motion = new MapMotion(this.nodes, this.edges);
  /** How loud the reader is, 0 to 1. The orb and the pen's light both follow it. */
  readonly volume = motionValue(0);
  private chapterEl: HTMLElement | null = null;
  private slip: { nodeId: string; el: HTMLElement } | null = null;
  private talkEl: HTMLElement | null = null;
  /** Ideas to ask about one at a time before anything else: from "ask me again tomorrow", or from last time. */
  private promised: string[] = [];
  private cut: Part[] | null = null;
  /** Questions already asked on this visit, so going on always ends. */
  private readonly met = new Set<string>();

  private state: ReaderState;
  private readonly listeners = new Set<() => void>();
  /** The state the screen still shows while the book sets off, and what waits until the page is there. */
  private behind: ReaderState | null = null;
  private drawn: (() => void)[] = [];
  /** Done once the page that was opened last lies still. */
  private lies: Promise<void> = Promise.resolve();
  private readonly voice = new VoicePlayer();
  private capture: VoiceCapture | null = null;
  private holdingAudio = false;
  private calls = new AbortController();
  /** The question put to an open note. It ends with the note. */
  private asking = new AbortController();
  /** Which reading aloud is the current one. An older one that wakes up sees that it is over. */
  private aloudRun = 0;
  private diveRun = 0;
  /** How close the page is. 1 is where it lies when nobody is diving. */
  private near = 1;
  /** The light the glow is on its way to. */
  private glows = 0;
  private movedAt = -Infinity;
  private gliding: { stop: () => void } | null = null;
  private slowTimer = 0;
  /** Where the reader was when they asked to skip or went to see a friend, so they can go back. */
  /** The book was opened at the line where the reader stopped. */
  cameBack = false;
  /** What is kept in this browser is looked at only once the page is there, so the first drawing is the same on the server. */
  private here = false;
  private leftAt: { part: string | null; y: number } | null = null;

  /** What happens to a note of the reader's own when it is stuck down or thrown away, for friends who can see it. */
  private shares: { share: (note: Sticky, fresh: boolean) => void; unshare: (id: string) => void } | null = null;
  shareWith = (friends: NonNullable<Reader["shares"]>) => {
    this.shares = friends;
    return () => {
      this.shares = null;
    };
  };

  /** cloth: the colour the book is bound in, for the book that flies between screens. */
  constructor(readonly book: BookGraph, steady = false, private readonly cloth = "") {
    this.state = initialState(book);
    this.voice.onTrace = (trace) => this.dispatch({ type: "trace", job: "spoke", trace });
    this.pen = new PenRunner(this.penHost(), this.voice, steady);
  }

  private get t(): Words {
    return this.state.words;
  }

  getState = () => this.state;

  /** What the screen shows. While a shut book sets off it stays two frames behind, so the press is answered before the page is drawn. */
  getShown = () => this.behind ?? this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  dispatch = (action: ReaderAction) => {
    if (action.type === "note") this.asking.abort();
    this.state = reduce(this.state, action);
    if (!this.behind) this.listeners.forEach((l) => l());
  };

  private show = () => {
    this.behind = null;
    this.listeners.forEach((l) => l());
    const { drawn } = this;
    this.drawn = [];
    // React draws it in this same frame, and then the page begins at its first line.
    void Promise.resolve().then(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      drawn.forEach((then) => then());
    });
  };

  /** Next keeps hidden routes mounted, so everything that makes noise or listens stops here. */
  mount = () => {
    this.calls = new AbortController();
    this.here = true;
    const story = isStory(this.book);
    void api.health().then(
      ({ live }) => this.setLive(live),
      () => this.setLive(false),
    );
    const kept = story ? null : readSession(this.book.id);
    const session = kept ? decodeState(kept, this.book) : null;
    if (session && session.turn > 0 && !this.state.session) this.dispatch({ type: "saved", session });
    const due = (story ? [] : dueToday(this.book.id)).filter((id) => nodeById(this.book, id));
    if (due.length > 0 && !this.state.session) this.dispatch({ type: "due", ids: due });
    const place = readPlace(this.book.id);
    if (place && findTopic(this.book, place)) this.dispatch({ type: "place", topicId: place });
    this.dispatch({ type: "stopped", stopped: lastTime(this.book, this.parts, readStop(this.book.id)) });
    this.dispatch({ type: "text-size", size: readTextSize() });
    this.hearAt(readSpeed());
    this.dispatch({ type: "known", known: story ? null : readKnown(this.book) });
    this.dispatch({ type: "belief", belief: readBelief(this.book.id) });
    const margins = readMargins(this.book, this.parts);
    this.dispatch({ type: "stickies", stickies: margins.notes });
    this.dispatch({ type: "guesses", guesses: margins.guesses });
    const asked = new URLSearchParams(location.search);
    const at = asked.get("at");
    if (at !== null || asked.has("start") || asked.has("on")) {
      const rest = new URLSearchParams([...asked].filter(([name]) => !["at", "start", "on"].includes(name)));
      history.replaceState(history.state, "", location.pathname + (rest.size > 0 ? `?${rest}` : ""));
    }
    // The line that answered a belief on Home, or "Start" on a chapter that was just added.
    const { belief } = this.state;
    if (at && nodeById(this.book, at)) this.openAt(at, belief?.kind === "against" && belief.line.nodeId === at ? "red" : "ink");
    else if (asked.has("on") && this.state.stopped) this.carryOn();
    else if (asked.has("start") || asked.has("on")) {
      const first = this.state.phase === "contents" ? this.upcoming() : null;
      if (first) this.read(first.topic.id);
    }
    return () => {
      this.calls.abort();
      this.capture?.cancel();
      this.capture = null;
      this.dropAudio();
      this.glow(0);
      this.motion.name(null);
      clearTimeout(this.slowTimer);
      this.stopAloud();
      this.stopDive(true);
      this.stopSkip();
      this.stick();
      this.pen.hush();
      if (this.state.busy !== "idle") this.dispatch({ type: "busy", busy: "idle" });
    };
  };

  // ---- Reading

  /** The chapter cut into sittings. Worked out once, because the book never changes. */
  get parts(): Part[] {
    this.cut ??= partsOf(this.book);
    return this.cut;
  }

  private get kept(): SessionState {
    return this.state.saved ?? this.state.session ?? newSession(this.book);
  }

  /** The part to read next, or null when every part has been said back, or read when it is a story. */
  upcoming = (): Part | null => {
    if (isStory(this.book)) return nextInStory(this.parts, this.here ? passedIn(this.book.id) : [], this.state.place);
    const { place, session, saved, phase } = this.state;
    const now = saved ?? session;
    const left = phase === "contents" ? this.parts.find((p) => p.topic.id === place) : undefined;
    if (left && !left.topic.nodeIds.some((id) => wasAsked(now, id))) return left;
    return nextPart(this.book, this.parts, now, phase === "contents" ? null : (now?.topicId ?? null));
  };

  /** Opens the book at one part. Null opens the whole chapter. */
  read = (topicId: string | null) => {
    this.voice.unlock();
    this.leave();
    const setsOff = !this.behind && isShut();
    if (setsOff) this.behind = this.state;
    else if (!this.behind) this.lies = turnOver();
    this.dispatch({ type: "open-book", part: topicId, bySitting: topicId !== null });
    if (topicId) keepPlace(this.book.id, topicId);
    if (setsOff) this.lies = openFrom(this.cloth, this.show);
    else if (!this.behind) window.scrollTo({ top: 0, behavior: "instant" });
  };

  /** Opens the book at a page, in the part that page belongs to. */
  readPage = (page: number) => {
    const part = this.parts.find((p) => p.blocks.some((b) => b.page === page));
    this.read(part?.topic.id ?? null);
    this.onceDrawn(() => this.glideTo(this.pages.get(page) ?? null, "start"));
  };

  /** The kept picture of one page of an own book, or null when none is stored. */
  pageFace = (page: number): Promise<Blob | null> =>
    this.book.sourceType === "sample" || this.book.sourceType === "text"
      ? Promise.resolve(null)
      : readPageFace(this.book.id, page);

  /** Goes to the first paragraph that has something the reader did not know, or that they would argue with. */
  readNew = () => {
    const { known } = this.state;
    if (!known) return;
    for (const part of this.parts) {
      const marks = markBlocks(this.book, part.blocks, known.marks);
      const block = part.blocks.find((b) => ["new", "against"].includes(marks.get(b.key)?.mark ?? ""));
      if (!block) continue;
      this.read(part.topic.id);
      return this.onceDrawn(() => this.glideTo(this.chapterEl?.querySelector(`[data-block="${block.key}"]`) ?? null));
    }
  };

  /** The reader says what they already know, and the chapter marks itself. */
  know = async (words: string) => {
    if (isStory(this.book)) return;
    const text = words.trim().slice(0, MAX_ANSWER);
    if (!text || this.state.busy !== "idle") return;
    if (!this.state.live) return this.say(this.t.noAnswers);
    const { signal } = this.calls;
    this.setBusy("weighing");
    try {
      const { marks, tricked, trace } = await api.know({ ref: refOf(this.book), text }, signal);
      if (signal.aborted) return;
      this.setBusy("idle");
      this.dispatch({ type: "trace", job: "marked", trace });
      if (tricked) return this.say(this.t.knowTricked);
      keepKnown(this.book.id, { text, marks });
      this.dispatch({ type: "known", known: { text, marks } });
    } catch (error) {
      if (!signal.aborted) this.fail(error);
    }
  };

  forgetKnown = () => {
    keepKnown(this.book.id, { text: "", marks: [] });
    this.dispatch({ type: "known", known: null });
  };

  /** What the reader thinks now, beside what they thought before the book. */
  thinkNow = (after: string) => {
    const { belief } = this.state;
    if (!belief) return;
    const next = { ...belief, after: after.trim() || undefined };
    keepBelief(next);
    this.dispatch({ type: "belief", belief: next });
  };

  /** The part after the open one, whether or not anything was said about it. */
  partAfter = (): Part | null => {
    const at = this.parts.findIndex((p) => p.topic.id === this.state.part);
    return at < 0 ? null : (this.parts[at + 1] ?? null);
  };

  /** From the end of a part of a story straight into the next one. */
  turnTo = (next: Part) => {
    const read = this.parts.find((p) => p.topic.id === this.state.part);
    if (read) passPart(this.book, this.parts, read);
    this.cameBack = false;
    this.read(next.topic.id);
  };

  /** Goes to the page where somebody in the story first came in, and remembers the way back. */
  meet = ({ at, person }: Met) => {
    const { phase, part, visiting, stopped } = this.state;
    const from = phase === "reading" ? (visiting ?? { part, y: window.scrollY }) : stopped && { part: stopped.part, y: null };
    this.keepStop();
    if (at) this.goTo(at);
    else this.readPage(person.page);
    this.dispatch({ type: "visiting", from });
  };

  comeBack = () => {
    const { visiting: from, part } = this.state;
    if (!from) return;
    this.dispatch({ type: "visiting", from: null });
    const { y } = from;
    if (y === null) return this.carryOn();
    if (from.part !== part) this.read(from.part);
    this.onceDrawn(() => window.scrollTo({ top: y, behavior: "instant" }));
  };

  /** React draws the page first, and the flight of the book lets go of the scroll. */
  private onceDrawn(then: () => void) {
    if (this.behind) return void this.drawn.push(() => this.onceDrawn(then));
    const { signal } = this.calls;
    requestAnimationFrame(() => requestAnimationFrame(() => !signal.aborted && then()));
  }

  /** size: 0, 1 or 2. */
  setTextSize = (size: number) => {
    keepTextSize(size);
    this.dispatch({ type: "text-size", size });
  };

  private hearAt(speed: number) {
    this.voice.setRate(speed);
    this.dispatch({ type: "speed", speed });
  }

  nextSpeed = () => {
    const speed = SPEEDS[(SPEEDS.indexOf(this.state.speed) + 1) % SPEEDS.length];
    keepSpeed(speed);
    this.hearAt(speed);
  };

  contents = () => {
    this.keepStop();
    this.leave();
    this.dispatch({ type: "stopped", stopped: lastTime(this.book, this.parts, readStop(this.book.id)) });
    void closeOver(this.cloth);
    this.met.clear();
    this.dispatch({ type: "contents" });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  /** Closes the book and asks one question. */
  ask = (topicId: string, bySitting = this.state.bySitting) => {
    this.voice.unlock();
    this.begin(openTopic(this.book, this.kept, topicId), { bySitting });
  };

  askEverything = () => {
    const session = this.kept;
    const topic = nextTopic(this.book, { ...session, topicId: null }) ?? topicsOf(this.book)[0];
    if (topic) this.ask(topic.id, false);
  };

  /** Asks about ideas one at a time. Each is a single question, so its topic starts on its last turn. */
  review = (ids: string[]) => {
    const [first, ...rest] = ids;
    const topic = first && topicOfNode(this.book, first);
    if (!topic) return;
    this.voice.unlock();
    const session = openTopic(this.book, this.kept, topic.id);
    this.begin(
      { ...session, topicTurns: MAX_TOPIC_TURNS - 1, currentAction: "interleaved_review", currentNodeId: first },
      { reviewing: first, bySitting: true },
    );
    this.promised = rest;
  };

  /** An idea promised for today is let go once it has been asked and answered, not before. */
  private answered() {
    if (this.state.reviewing) forgetTomorrow(this.book.id, this.state.reviewing);
  }

  /** The idea most worth one question from last time. */
  fromLastTime = (): string | null => {
    const { saved } = this.state;
    const met = this.book.nodes.filter((n) => levelOf(saved, n.id) > 0 || isDisputed(saved, n.id)).map((n) => n.id);
    if (!saved || met.length === 0) return null;
    return (weakest(this.book, saved, this.book.nodes.length).find((n) => met.includes(n.id))?.id ?? met[0]) || null;
  };

  /** What comes after a finished question: the next one, the next part, or the end. */
  onward = () => {
    if (this.promised.length > 0) return this.review(this.promised);
    if (this.state.bySitting) {
      const part = this.upcoming();
      return part && !this.met.has(part.topic.id) ? this.read(part.topic.id) : this.finish();
    }
    const topic = nextTopic(this.book, this.kept);
    return topic && !this.met.has(topic.id) ? this.ask(topic.id) : this.finish();
  };

  startOver = () => {
    dropSession(this.book.id);
    // The book's notes lie face up again. The reader's own stay where they are.
    this.keepGuesses([]);
    this.dispatch({ type: "saved", session: newSession(this.book) });
    const first = this.parts[0];
    if (first) this.read(first.topic.id);
  };

  /** Returns false when the pasted text is not a save state for this chapter. */
  resumeFrom = (encoded: string): boolean => {
    const session = decodeState(encoded.trim(), this.book);
    if (!session) return false;
    keepSession(this.book.id, encodeState(session));
    this.dispatch({ type: "saved", session });
    return true;
  };

  /** Opens the book at the page of one idea. */
  openAt = (nodeId: string, tone: "ink" | "red" = "ink") => {
    this.read((partOfNode(this.book, this.parts, nodeId)?.topic ?? topicOfNode(this.book, nodeId))?.id ?? null);
    const node = nodeById(this.book, nodeId);
    if (!node) return;
    // The book opens at the line, and the pen comes to it once the page lies still.
    this.onceDrawn(() => {
      const page = this.pages.get(node.pageNumber ?? this.book.pages[0]?.page);
      this.glideTo(page ? findRange(page, firstLineOf(node)) : null);
    });
    const { signal } = this.calls;
    void this.lies.then(() => !signal.aborted && this.state.phase === "reading" && this.showOnPage(nodeId, tone));
  };

  /** Bulbul reads the open part. The page follows, and only the words being said keep their full ink. */
  readAloud = async (from?: string) => {
    if (!this.state.live) return;
    this.stopAloud();
    this.stopDive(true);
    this.stopSkip();
    const run = this.aloudRun;
    this.voice.unlock();
    this.pen.hush();
    if (this.state.muted) this.toggleSound();
    this.dispatch({ type: "note", note: null });
    const breaths = breathsOf([...new Set(this.partNow())]);
    const at = from ? breaths.findIndex((b) => b.ids.includes(from)) : breaths.findIndex((b) => (this.placeOf(b)?.getBoundingClientRect().bottom ?? 0) > window.innerHeight * 0.16);
    this.movedAt = -Infinity;
    const lang = this.book.language;
    for (const [i, breath] of breaths.entries()) {
      if (i < at) continue;
      this.dispatch({ type: "aloud", aloud: "waiting" });
      this.followTo(breath);
      const reading = this.voice.read(breath.text, lang, () => run === this.aloudRun && this.state.aloud === "waiting" && this.dispatch({ type: "aloud", aloud: "reading" }));
      // The next two are fetched while this one is heard, so there is no gap between them.
      for (const next of breaths.slice(i + 1, i + 3)) void this.voice.prepare(next.text, lang);
      const how = await reading;
      if (run !== this.aloudRun) return;
      if (how === "ended") continue;
      this.stopAloud();
      if (how === "failed") this.say(this.t.noVoice);
      return;
    }
    this.stopAloud();
    // The part is over, so the next thing to do comes into view.
    this.glideTo(document.querySelector(".page-end"));
  };

  holdAloud = () => {
    const { aloud } = this.state;
    if (!aloud) return;
    const held = aloud !== "paused";
    this.voice.hold(held);
    this.dispatch({ type: "aloud", aloud: held ? "paused" : "reading" });
  };

  stopAloud = () => {
    this.aloudRun++;
    this.gliding?.stop();
    if (!this.state.aloud) return;
    this.voice.stop();
    this.voice.forgetComing();
    this.dispatch({ type: "aloud", aloud: null });
    this.focus(null);
  };

  /** Back to the first line of the open part. */
  fromTheTop = () => this.glideTo(document.querySelector(".chapter-text"), "start");

  // ---- The dive

  /** The ideas printed in the open part, in the order they are printed. */
  stopsHere = (): ConceptNode[] => {
    const open = this.state.part;
    const blocks = this.partNow();
    const place = (node: ConceptNode) => blocksOfNode(this.book, blocks, node)?.[0] ?? -1;
    return this.book.nodes
      .filter((n) => (open === null || partOfNode(this.book, this.parts, n.id)?.topic.id === open) && place(n) >= 0)
      .sort((a, b) => place(a) - place(b));
  };

  /** Opens a part and goes straight down into it. */
  diveInto = (topicId: string) => {
    this.read(topicId);
    const { signal } = this.calls;
    void pause(OPENING_MS, signal).then(() => {
      if (!signal.aborted) void this.dive();
    });
  };

  /** Goes from one key line of the part to the next. The voice says each in plain words while the pen marks where the author says it. */
  dive = async (from = 0) => {
    const nodes = this.stopsHere();
    if (nodes.length === 0) return;
    const stops = nodes.map((n) => n.id);
    this.stopAloud();
    this.stopSkip();
    this.pen.hush();
    this.voice.unlock();
    if (this.state.muted) this.toggleSound();
    this.dispatch({ type: "note", note: null });
    const run = ++this.diveRun;
    const { signal } = this.calls;
    const spoken = (n: ConceptNode) => langOfText(n.keyMechanism, this.book.language);
    for (let at = Math.max(0, Math.min(from, nodes.length - 1)); at < nodes.length; at++) {
      const node = nodes[at];
      this.dispatch({ type: "dive", dive: { stops, at, held: false, over: false } });
      for (const near of nodes.slice(at, at + 2)) void this.voice.prepare(near.keyMechanism, spoken(near));
      const root = this.pages.get(node.pageNumber ?? this.book.pages[0]?.page);
      const line = root ? findRange(root, firstLineOf(node)) : null;
      this.focus(line);
      this.camera(line, CLOSER);
      await pause(CAMERA_MS, signal);
      if (run !== this.diveRun) return;
      const began = performance.now();
      await this.pen.run([{ op: "say", text: node.keyMechanism }, this.underlining(node.id, "ink")], spoken(node));
      // A key that steers the dive is also a touch, so it is given time to do its own work first.
      await pause(this.pen.touchedSince(began) ? 40 : BETWEEN_MS, signal);
      if (run !== this.diveRun) return;
      if (this.pen.touchedSince(began)) return this.holdDive();
    }
    this.focus(null);
    this.camera(null, 1);
    this.dispatch({ type: "dive", dive: { stops, at: nodes.length - 1, held: false, over: true } });
  };

  /** The page stays where it is, so the reader can look around and then go on. */
  holdDive = () => {
    const { dive } = this.state;
    if (!dive || dive.held || dive.over) return;
    this.diveRun++;
    this.gliding?.stop();
    this.pen.hush();
    this.dispatch({ type: "dive", dive: { ...dive, held: true } });
  };

  steerDive = (step: number) => {
    const { dive } = this.state;
    if (dive) void this.dive(dive.over && step === 0 ? 0 : dive.at + step);
  };

  /** at once: the page is about to be put away, so it does not travel back first. */
  stopDive = (atOnce = false) => {
    if (!this.state.dive) return;
    this.diveRun++;
    this.pen.hush();
    this.voice.forgetComing();
    this.dispatch({ type: "dive", dive: null });
    if (!atOnce) return this.camera(null, 1);
    this.gliding?.stop();
    this.near = 1;
    const page = document.querySelector<HTMLElement>("[data-page]");
    if (page) page.style.transform = "";
  };

  // ---- Losing interest, and coming back

  /** The ideas whose lines are still below what the reader can see, and then those of the parts after. */
  private aheadOf(): { id: string; part: string | null }[] {
    const { part } = this.state;
    const below = this.stopsHere().filter((node) => {
      const root = this.pages.get(node.pageNumber ?? this.book.pages[0]?.page);
      const line = root && findRange(root, firstLineOf(node));
      return line && line.getBoundingClientRect().top > window.innerHeight * 0.66;
    });
    const at = this.parts.findIndex((p) => p.topic.id === part);
    const after = at < 0 ? [] : this.parts.slice(at + 1);
    const later = after.flatMap((p) => this.nodesIn(p).map((n) => ({ id: n.id, part: p.topic.id })));
    return [...below.map((n) => ({ id: n.id, part })), ...later];
  }

  private nodesIn(part: Part): ConceptNode[] {
    const place = (node: ConceptNode) => blocksOfNode(this.book, part.blocks, node)?.[0] ?? -1;
    return this.book.nodes.filter((n) => place(n) >= 0 && partOfNode(this.book, this.parts, n.id) === part).sort((a, b) => place(a) - place(b));
  }

  /** The reader is losing interest. The book says in a few plain sentences what comes next, and opens at the line after that. */
  skipAhead = async () => {
    const plan = planSkip(this.aheadOf(), this.state.part);
    this.stopAloud();
    this.stopDive(true);
    this.stopSkip();
    this.dispatch({ type: "note", note: null });
    // Nothing is left to skip to, so the end of the page is the honest answer.
    if (!plan) return this.glideTo(document.querySelector(".page-end"));
    this.voice.unlock();
    this.leftAt = { part: this.state.part, y: window.scrollY };
    const run = ++this.diveRun;
    const { signal } = this.calls;
    const told = nodesOf(this.book, plan.missed);
    for (const [at, node] of told.entries()) {
      this.dispatch({ type: "skip", skip: { ...plan, at, over: false } });
      const next = told[at + 1];
      if (next) void this.voice.prepare(next.keyMechanism, langOfText(next.keyMechanism, this.book.language));
      const began = performance.now();
      const first: PenCommand[] = at === 0 ? [{ op: "say", text: this.t.boredSay }] : [];
      await this.pen.run([...first, { op: "say", text: node.keyMechanism }], langOfText(node.keyMechanism, this.book.language));
      await pause(this.pen.touchedSince(began) ? 40 : BETWEEN_MS, signal);
      if (run !== this.diveRun) return;
      // A hand on the page means the reader has found something to look at.
      if (this.pen.touchedSince(began)) return this.stopSkip();
    }
    await this.landOn(plan);
  };

  /** Goes to the line without hearing the rest. */
  skipNow = () => {
    const { skip } = this.state;
    if (skip && !skip.over) void this.landOn(skip);
  };

  private async landOn({ missed, land }: { missed: string[]; land: string }) {
    const node = nodeById(this.book, land);
    if (!node) return this.stopSkip();
    const part = partOfNode(this.book, this.parts, land);
    if (part && this.state.part !== null && part.topic.id !== this.state.part) {
      this.read(part.topic.id);
      const { signal } = this.calls;
      await pause(OPENING_MS, signal);
      if (signal.aborted) return;
    }
    const run = ++this.diveRun;
    this.pen.hush();
    this.dispatch({ type: "skip", skip: { missed, land, at: missed.length, over: true } });
    const root = this.pages.get(node.pageNumber ?? this.book.pages[0]?.page);
    const line = root ? findRange(root, firstLineOf(node)) : null;
    this.camera(line, 1);
    await pause(CAMERA_MS, this.calls.signal);
    if (run === this.diveRun) void this.pen.run([this.underlining(land, "ink")], this.book.language);
  }

  stopSkip = () => {
    if (!this.state.skip) return;
    this.diveRun++;
    this.pen.hush();
    this.voice.forgetComing();
    this.dispatch({ type: "skip", skip: null });
  };

  /** Goes to the line a friend is at. True when there is a line of the reader's own to go back to. */
  visit = (at: string): boolean => {
    const { phase, part } = this.state;
    this.leftAt = phase === "reading" ? { part, y: window.scrollY } : null;
    this.goTo(at);
    return this.leftAt !== null;
  };

  /** Back to where the reader was before the skip or the visit. */
  goBack = () => {
    const from = this.leftAt;
    this.stopSkip();
    if (!from) return;
    if (from.part !== this.state.part) this.read(from.part);
    this.onceDrawn(() => window.scrollTo({ top: from.y, behavior: "instant" }));
  };

  /** Keeps the sentence near the top of the window. At the end of a part there is nothing to come back to. */
  keepStop = () => {
    const { phase, part, visiting } = this.state;
    // Somebody who only looks back has not moved their place.
    if (visiting || phase !== "reading" || !this.chapterEl || window.scrollY < 80) return;
    const end = document.querySelector(".page-end")?.getBoundingClientRect().top ?? Infinity;
    if (end < window.innerHeight * 0.8) {
      return this.keepNext();
    }
    const lines = [...this.chapterEl.querySelectorAll<HTMLElement>("[data-sentence]")];
    const sentence = lines.find((l) => l.getBoundingClientRect().top > window.innerHeight * 0.2)?.dataset.sentence;
    if (!sentence) return;
    keepStop(this.book.id, { part, sentence });
    const found = lineAt(this.parts, sentence);
    if (found) this.keepLine(quotable(found.near), false);
  };

  /** Home shows this line to somebody who comes back. */
  private keepLine({ text: line, page }: Near, next: boolean) {
    const { id, title, author, language } = this.book;
    keepLast({ bookId: id, title, author: author ?? "", lang: language, line, page, next });
  }

  /** A part was read to its end, so what waits is the first line of the next one. */
  private keepNext() {
    const next = this.partAfter();
    const stop = next && startOf(next);
    keepStop(this.book.id, stop);
    const found = stop && lineAt(this.parts, stop.sentence);
    if (found) this.keepLine(quotable(found.near), true);
    else forgetLast(this.book.id);
  }

  /** Opens the book at the sentence the reader stopped at. */
  carryOn = () => {
    const { stopped } = this.state;
    if (!stopped) return;
    this.cameBack = true;
    this.read(stopped.part);
    this.onceDrawn(() => {
      const line = this.chapterEl?.querySelector(`[data-sentence="${stopped.sentence}"]`);
      if (!line) return;
      this.glideTo(line);
      // The line is lit for a moment, and then the page is the reader's again.
      const { signal } = this.calls;
      const range = document.createRange();
      range.selectNodeContents(line);
      this.focus(range);
      void pause(FOUND_MS, signal).then(() => !signal.aborted && !this.state.aloud && !this.state.dive && !this.state.skip && this.focus(null));
    });
  };

  /** Reads out what a reader who comes back to a story is told. */
  hearRecap = (recap: string) => {
    this.voice.unlock();
    if (this.state.muted) this.toggleSound();
    void this.pen.run([{ op: "say", text: recap }], langOfText(recap, this.book.language));
  };

  hearLastTime = () => {
    const told = nodesOf(this.book, this.state.stopped?.before ?? []);
    if (told.length === 0) return;
    this.voice.unlock();
    if (this.state.muted) this.toggleSound();
    void this.pen.run(told.map((n): PenCommand => ({ op: "say", text: n.keyMechanism })), langOfText(told[0].keyMechanism, this.book.language));
  };

  // ---- Notes stuck to the page

  /** The reader has guessed. While the note turns over, the pen goes to the author's own line, if that is in sight. */
  guess = async (nodeId: string, said: boolean) => {
    this.keepGuesses([...this.state.guesses.filter((g) => g.nodeId !== nodeId), { nodeId, said }]);
    const { signal } = this.calls;
    await pause(TURNING_MS, signal);
    if (signal.aborted || this.state.dive || this.state.skip || this.state.aloud) return;
    const node = nodeById(this.book, nodeId);
    const root = this.pages.get(node?.pageNumber ?? this.book.pages[0]?.page);
    const line = root && findRange(root, firstLineOf(node))?.getBoundingClientRect();
    if (line && line.top > 80 && line.bottom < window.innerHeight - 8) this.showLineOf(nodeId);
  };

  /** Goes to the author's line and underlines it, without a word. */
  showLineOf = (nodeId: string) => void this.pen.run([this.underlining(nodeId, "red")], this.book.language);

  /** A blank note, beside the sentence that is open. from: the button it comes out of. */
  newSticky = (from: Pad["from"]) => {
    const { note, stickies } = this.state;
    const at = note && sentenceOfQuote(this.parts, note.paragraph, note.quote);
    if (!at) return;
    this.stopListening();
    this.stick();
    const tint = stickies[stickies.length - 1]?.tint ?? 0;
    this.dispatch({ type: "note", note: null });
    this.dispatch({ type: "pad", pad: { ...at, id: Date.now().toString(36), text: "", tint, fresh: true, from } });
  };

  changeSticky = (id: string) => {
    this.stick();
    const sticky = this.state.stickies.find((s) => s.id === id);
    if (sticky) this.dispatch({ type: "pad", pad: { ...sticky, fresh: false, from: null } });
  };

  write = (change: Partial<Pick<Pad, "text" | "tint">>) => {
    const { pad } = this.state;
    if (pad) this.dispatch({ type: "pad", pad: { ...pad, ...change, text: (change.text ?? pad.text).slice(0, MOST) } });
  };

  /** Presses the note down. One with nothing on it is not worth keeping. */
  stick = () => {
    const { pad, stickies } = this.state;
    if (!pad) return;
    if (this.state.busy === "listening") this.dropRecording();
    const { id, at, line, text, tint } = pad;
    const others = stickies.filter((s) => s.id !== id);
    const note = text.trim() ? { id, at, line, text: text.trim(), tint } : null;
    this.keepStickies(note ? [...others, note] : others);
    if (note) this.shares?.share(note, pad.fresh);
    else this.shares?.unshare(id);
    this.dispatch({ type: "pad", pad: null });
  };

  throwAway = (id: string) => {
    if (this.state.busy === "listening") this.dropRecording();
    this.dispatch({ type: "pad", pad: null });
    this.keepStickies(this.state.stickies.filter((s) => s.id !== id));
    putNote(id, null);
    this.shares?.unshare(id);
  };

  /** Opens the book at the sentence a note is stuck to. */
  openSticky = (id: string) => {
    const sticky = this.state.stickies.find((s) => s.id === id);
    if (sticky) this.goTo(sticky.at);
  };

  /** Goes to a sentence, in the part it is printed in. In the open part the page only glides there. */
  goTo = (at: string) => {
    const place = placeOfSticky(this.parts, { at });
    if (!place) return;
    this.stopAloud();
    this.stopDive(true);
    this.stopSkip();
    const { phase, part } = this.state;
    if (phase !== "reading" || (part !== null && part !== place.part)) this.read(place.part);
    // A long sentence is shown from its first line.
    this.onceDrawn(() => {
      const sentence = this.chapterEl?.querySelector(`[data-sentence="${at}"]`);
      if (!sentence) return;
      const first = document.createTreeWalker(sentence, NodeFilter.SHOW_TEXT).nextNode();
      if (!first) return;
      const line = document.createRange();
      line.setStart(first, 0);
      line.setEnd(first, 1);
      this.glideTo(line);
    });
  };

  private keepGuesses(guesses: ReaderState["guesses"]) {
    keepGuesses(this.book.id, guesses);
    this.dispatch({ type: "guesses", guesses });
  }

  private keepStickies(stickies: Sticky[]) {
    const sorted = checkStickies(this.parts, stickies);
    keepStickies(this.book.id, sorted);
    this.dispatch({ type: "stickies", stickies: sorted });
  }

  private dropRecording() {
    this.capture?.cancel();
    this.capture = null;
    this.dropAudio();
    this.glow(0);
    this.setBusy("idle");
  }

  /** Moves the page nearer or further, with the line, or whatever is being looked at, coming to rest a little above the middle. */
  private camera(line: Range | null, wanted: number) {
    this.gliding?.stop();
    const page = document.querySelector<HTMLElement>("[data-page]");
    if (!page) return;
    const box = page.getBoundingClientRect();
    const from = this.near;
    // It never grows past the edge of the window, so a phone only travels.
    const room = (window.innerWidth - 20 - box.left) / (box.width / from);
    const to = window.innerWidth > 1040 ? Math.max(1, Math.min(wanted, room)) : 1;
    const middle = window.innerHeight * 0.42;
    const seen = line?.getBoundingClientRect();
    const within = ((seen ? seen.top + Math.min(seen.height, window.innerHeight * 0.5) / 2 : middle) - box.top) / from;
    const start = window.scrollY;
    const end = Math.max(0, start + box.top + within * to - middle);
    const place = (p: number) => {
      this.near = from + (to - from) * p;
      page.style.transform = this.near === 1 ? "" : `scale(${this.near})`;
      window.scrollTo({ top: start + (end - start) * p, behavior: "instant" });
      this.pen.refresh();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return place(1);
    // It ends when it says it does, so it never pulls against the reader's own scroll afterwards.
    this.gliding = animate(0, 1, { duration: CAMERA_MS / 1_000, ease: [0.45, 0, 0.15, 1], onUpdate: place, onComplete: () => place(1) });
  }

  /** A wheel or a finger on the page means the reader is looking around. The voice carries on without the page. */
  lookedAround = () => {
    this.movedAt = performance.now();
    this.gliding?.stop();
  };

  private placeOf({ ids }: Breath): Range | null {
    const find = (id: string) => this.chapterEl?.querySelector(`[data-sentence="${id}"]`);
    const [first, last] = [find(ids[0]), find(ids[ids.length - 1])];
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, last.childNodes.length);
    return range;
  }

  private followTo(breath: Breath) {
    const range = this.placeOf(breath);
    this.focus(range);
    if (performance.now() - this.movedAt > LOOK_AROUND_MS) this.glideTo(range);
  }

  /** Brings a place a little above the middle of the window, or to the top when it is taller than that. */
  private glideTo(place: Range | Element | null, block: "middle" | "start" = "middle") {
    this.gliding?.stop();
    if (!place) return;
    let { top: at, height } = place.getBoundingClientRect();
    at += window.scrollY;
    // Where it rests on the page. While the book is being opened, its box on the screen is small and on its way, so words are found by the sentence they stand in.
    const words = place instanceof Range && isFlying() ? place.startContainer.parentElement?.closest("[data-sentence]") : null;
    const rests = words ?? place;
    if (rests instanceof HTMLElement) {
      [at, height] = [0, words ? 0 : rests.offsetHeight];
      for (let el: Element | null = rests; el instanceof HTMLElement; el = el.offsetParent) at += el.offsetTop;
    }
    const target = Math.max(0, at - (block === "start" ? 96 : Math.max(96, (window.innerHeight - height) * 0.4)));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return window.scrollTo({ top: target, behavior: "instant" });
    this.gliding = animate(window.scrollY, target, { ...springs.page, onUpdate: (y) => window.scrollTo({ top: y, behavior: "instant" }) });
  }

  askAboutPassage = async (question: string) => {
    const { note, lang, live } = this.state;
    if (!note) return;
    if (!live) return this.say(this.t.noAnswers);
    this.voice.unlock();
    this.setBusy("asking");
    this.dispatch({ type: "note-asking", question });
    const spoken = replyLang(lang, [question], this.book.language);
    this.asking.abort();
    const asking = (this.asking = new AbortController());
    const signal = AbortSignal.any([this.calls.signal, asking.signal]);
    try {
      const response = await api.explain(
        { ref: refWith(this.book, note.quote), quote: note.quote, question, lang: spoken },
        signal,
      );
      if (signal.aborted) return this.setBusy("idle");
      this.dispatch({ type: "note-answer", response });
      this.setBusy("idle");
      const related = nodeById(this.book, response.relatedNodeId);
      // The idea it rests on is shown where the book says it, when that page is open.
      const near = related && this.partNow().some((b) => b.page === related.pageNumber);
      const said = response.script.commands.filter((c) => c.op === "say");
      void this.pen.run([...said, ...(near ? [this.underlining(related.id, "ink")] : [])], spoken);
    } catch (error) {
      if (this.asking !== asking) return;
      this.dispatch({ type: "note-failed" });
      this.fail(error);
    }
  };

  showOnPage = (nodeId: string, tone: "ink" | "red" = "ink") => {
    const node = nodeById(this.book, nodeId);
    if (node) void this.pen.run([{ op: "underline", nodeId, quote: node.verbatimPassage, tone }], this.book.language);
  };

  translate = async (key: string, text: string, to: Lang) => {
    if (!this.state.live) return this.say(this.t.noTranslation);
    const from = langOfText(text, this.book.language);
    if (from === to) return this.dispatch({ type: "translation", key, value: { lang: to, text } });
    this.dispatch({ type: "translation", key, value: { lang: to, text: null } });
    const { signal } = this.calls;
    try {
      const parts = await Promise.all(
        chunksOf(text, TRANSLATE_CHARS).map((part) => api.translate({ text: part, from, to }, signal)),
      );
      this.dispatch({ type: "translation", key, value: { lang: to, text: parts.map((p) => p.text).join(" ") } });
      this.dispatch({ type: "trace", job: "translated", trace: parts.flatMap((p) => p.trace) });
    } catch (error) {
      this.dispatch({ type: "translation", key, value: null });
      this.fail(error);
    }
  };

  // ---- Recall

  send = async (text: string, source: AnswerSource) => {
    const { session, busy } = this.state;
    const transcript = text.trim().slice(0, MAX_ANSWER);
    if (!session || busy === "weighing" || busy === "asking") return;
    if (!transcript) return this.say(this.t.noWords, true);
    this.voice.unlock();
    this.pen.hush();
    const command = detectCommand(transcript);
    if (command) {
      this.dispatch({ type: "draft", text: "" });
      return this.carryOut(COMMAND_ACTS[command] ?? null, command);
    }
    const direct = source !== "example" ? resolveDirectAct(transcript, { book: this.book, topicId: session.topicId }) : null;
    if (direct?.handled && direct.act) {
      this.dispatch({ type: "draft", text: "" });
      return this.carryOut(direct.act);
    }
    const aboutId = session.currentNodeId;
    if (!this.state.live) return this.takeUnscored(transcript, source, aboutId);

    this.setBusy("weighing");
    const { signal } = this.calls;
    const scoreAbort = new AbortController();
    try {
      const asked = source !== "example" && !direct?.handled && transcript.split(/\s+/).length <= ACT_WORDS;
      const about = { currentNodeId: this.idea(), topicId: session.topicId };
      const wish = asked ? api.act({ ref: refOf(this.book), text: transcript, ...about }, signal).catch(() => null) : null;
      const scoreSignal = asked ? AbortSignal.any([signal, scoreAbort.signal]) : signal;
      const scoring = api.turn({ ref: refOf(this.book, session.topicId), session, transcript, source }, scoreSignal);
      // Both start together. A failed score only matters if the words turn out to be an answer.
      scoring.catch(() => {});
      const act = await wish;
      if (signal.aborted) return;
      if (act?.act) {
        scoreAbort.abort();
        this.dispatch({ type: "trace", job: "understood", trace: act.trace });
        this.dispatch({ type: "draft", text: "" });
        this.setBusy("idle");
        return await this.carryOut(act.act);
      }
      const scored = await scoring;
      if (signal.aborted) return;
      const response = this.closed(scored);
      const closing = response.session.currentAction === "complete";
      // A finished question lays the book's line beside every point, so nothing has to open for it.
      const moment = closing ? null : momentIn(response, transcript);
      if (closing) void openFrom(this.cloth);
      this.dispatch({ type: "turn", response, transcript, source, aboutId, moment });
      keepSession(this.book.id, encodeState(response.session));
      if (!response.cheatBlocked) this.answered();
      // The question on the page still stands after a trick, so there is nothing new to ask.
      if (response.cheatBlocked || closing) return this.setBusy("idle");
      const gained = !moment && response.levelChanges.some((c) => c.to > c.from && c.to >= EXPLAINED);
      await this.askNext(moment ? this.showDisagreement(moment.nodeId) : [], { gained });
    } catch (error) {
      if (signal.aborted) return;
      this.dispatch({ type: "draft", text: transcript });
      this.fail(error);
    }
  };

  command = async (command: Command) => {
    const { session } = this.state;
    if (!session) return;
    this.voice.unlock();
    if (command === "show_progress") return this.finish();
    if (command === "save_state") {
      const copied = await copyText(encodeState(session));
      return this.say(copied ? this.t.stateKept : this.t.stateBlocked);
    }
    const input = { transcript: command, source: "typed" as const, scored: [], cheat: 0, command, prismMs: null };
    const result = advance(this.book, session, input);
    if (result.session.currentAction === "complete") void openFrom(this.cloth);
    this.dispatch({ type: "session", session: result.session });
    keepSession(this.book.id, encodeState(result.session));
    if (command === "just_tell_me") {
      this.answered();
      this.pen.hush();
      if (result.session.currentAction === "complete") return;
      return this.askNext([]);
    }
    this.say(this.t.rigor[result.session.rigor]);
  };

  /** Does what the reader asked for, with the pen going to the real control or line so it can be seen. */
  carryOut = async (act: ReaderAct | null, command: Command | null = null) => {
    if (!act) return command ? this.command(command) : undefined;
    const press = (name: string) => this.pen.press(() => document.querySelector(`[data-act="${name}"]`));
    switch (act.op) {
      case "show_idea": {
        if (!nodeById(this.book, act.nodeId)) return;
        await press("book");
        return this.showLine(act.nodeId);
      }
      case "open_page": {
        const last = this.book.pages[this.book.pages.length - 1]?.page ?? 1;
        if (!this.book.pages.some((p) => p.page === act.page)) return this.say(this.t.noPage(last));
        await press("book");
        return this.dispatch({ type: "passage", nodeId: null, page: act.page });
      }
      case "open_topic":
        await press("book");
        return this.ask(act.topicId);
      case "what_comes_before": {
        if (!this.hasMap) return this.say(this.t.nothingBefore);
        const before = this.book.edges.filter((e) => e.to === act.nodeId).map((e) => e.from);
        if (before.length === 0) return this.say(this.t.nothingBefore);
        this.dispatch({ type: "passage", nodeId: null });
        this.dispatch({ type: "view", view: "map" });
        return void this.pen.run(
          before.flatMap((from): PenCommand[] => [{ op: "circle", nodeId: from }, { op: "trace", from, to: act.nodeId }]),
          this.book.language,
        );
      }
      case "read_in": {
        const node = nodeById(this.book, this.state.passageId);
        if (node) await press("read_in");
        return this.translate(node ? `idea-${node.id}` : "question", node?.verbatimPassage ?? this.state.lines.join(" "), act.lang);
      }
      case "just_tell_me":
        await press("just_tell_me");
        return this.command("just_tell_me");
      case "harder":
      case "easier": {
        const menu = document.querySelector<HTMLDetailsElement>("[data-dock] details");
        await press("more");
        if (menu) menu.open = true;
        await press(act.op);
        if (menu) menu.open = false;
        return this.command(act.op);
      }
      case "finish":
        await press("finish");
        return this.finish();
    }
  };

  /** Opens the book over the list, at the line that says this point. */
  showLine = (nodeId: string) => {
    this.dispatch({ type: "passage", nodeId });
    void this.pen.run([this.underlining(nodeId, "ink")], this.book.language);
  };

  shutPage = () => {
    // The line it was resting on is gone, so the light goes home.
    if (this.state.passageId !== null) this.pen.hush();
    this.dispatch({ type: "passage", nodeId: null });
  };

  /** Links between ideas are only drawn where a person checked them. */
  get hasMap(): boolean {
    return this.book.sourceType === "sample" && this.book.edges.length > 0;
  }

  /** Asks about one point the reader has not said yet, without giving it away. */
  nudge = (nodeId: string) => {
    const { session, busy } = this.state;
    if (!session || busy !== "idle") return;
    this.voice.unlock();
    this.pen.hush();
    this.dispatch({ type: "session", session: { ...session, currentAction: "probe_narrower", currentNodeId: nodeId } });
    void this.askNext([]);
  };

  /** The reader said yes, so from here the microphone opens when the question ends. */
  goHandsFree = () => {
    this.acquireAudio();
    this.voice.unlock();
    this.dispatch({ type: "hands-free", value: "on" });
    if (this.state.busy === "idle") void this.listen("answer");
  };

  stopHandsFree = () => {
    this.dropAudio();
    this.dispatch({ type: "hands-free", value: "declined" });
    if (this.state.busy === "listening") this.stopListening();
  };

  private acquireAudio() {
    if (this.holdingAudio) return;
    this.holdingAudio = true;
    holdAudio();
  }

  private dropAudio() {
    if (!this.holdingAudio) return;
    this.holdingAudio = false;
    releaseAudio();
  }

  finish = () => {
    this.leave();
    void closeOver(this.cloth);
    this.met.clear();
    this.dispatch({ type: "finish" });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  /** Back to the question that was open when the reader finished. */
  resume = () => {
    if (this.state.session?.currentAction === "complete") return this.onward();
    this.voice.unlock();
    this.motion.remember();
    this.dispatch({ type: "resume" });
    window.scrollTo({ top: 0, behavior: "instant" });
    if (this.state.lines.length === 0) void this.askNext([]);
  };

  setLang = (lang: SpeechLang) => this.dispatch({ type: "lang", lang });

  toggleSound = () => {
    const muted = !this.state.muted;
    this.voice.muted = muted;
    if (muted) this.voice.stop();
    this.dispatch({ type: "muted", muted });
  };

  // ---- Voice

  listen = async (purpose: "answer" | "note" | "know" | "think" | "sticky") => {
    if (this.capture) return;
    this.voice.unlock();
    this.pen.hush();
    // The book closes before the reader answers, or they would be reading instead of remembering.
    if (purpose === "answer") this.shutPage();
    this.setBusy("listening");
    this.dispatch({ type: "heard", text: "" });
    const pieces: string[] = [];
    let count = 0;
    let following = false;
    const surety = new Map<string, number>();
    const capture: VoiceCapture = new VoiceCapture(
      {
        onVolume: (level) => this.glow(level),
        onPiece: async (audio) => {
          const index = count++;
          try {
            const { transcript, trace } = await api.transcribe(audio, this.state.lang, this.calls.signal);
            pieces[index] = transcript;
            this.dispatch({ type: "trace", job: "heard", trace });
            const soFar = pieces.filter(Boolean).join(" ");
            if (this.capture !== capture) return;
            this.dispatch({ type: "heard", text: soFar });
            if (following || !transcript.trim()) return;
            following = true;
            const topicId = purpose === "answer" ? this.state.session?.topicId : null;
            const hint = await api.follow({ ref: refOf(this.book, topicId), window: soFar.slice(-FOLLOW_CHARS), topicId }, this.calls.signal);
            this.dispatch({ type: "trace", job: "followed", trace: hint.trace });
            if (this.capture !== capture) return;
            const fresh = this.hearPoints(hint.heard ?? [], surety);
            const at = fresh ?? (hint.probability >= FOLLOW_BAR ? hint.nodeId : null);
            if (!at) return;
            this.motion.name(at);
            void this.pen.drift(at);
          } catch {
            // Pieces are only a preview. The whole clip is what counts.
          } finally {
            following = false;
          }
        },
        onStop: (clips, reason) => void this.heardAll(clips, reason, pieces, purpose),
      },
      purpose === "answer",
    );
    this.capture = capture;
    try {
      await capture.start();
    } catch (error) {
      capture.cancel();
      if (this.capture !== capture) return;
      this.capture = null;
      this.setBusy("idle");
      this.say(this.t.mic[error instanceof MicError ? error.kind : "unsupported"]);
    }
  };

  stopListening = () => void this.capture?.stop("button");

  private async heardAll(clips: Blob[], reason: StopReason, pieces: string[], purpose: "answer" | "note" | "know" | "think" | "sticky") {
    this.capture = null;
    this.glow(0);
    this.motion.name(null);
    if (reason === "silent" || clips.length === 0) {
      this.setBusy("idle");
      if (this.state.handsFree === "on") {
        this.dropAudio();
        this.dispatch({ type: "hands-free", value: "offered" });
      }
      return this.say(this.t.silent, true);
    }
    this.setBusy("hearing");
    // Words belong to the question they were said for. Once the reader has left it, they go nowhere.
    const { signal } = this.calls;
    let text: string;
    try {
      const parts = await Promise.all(clips.map((c) => api.transcribe(c, this.state.lang, signal)));
      if (signal.aborted) return;
      this.dispatch({ type: "trace", job: "heard", trace: parts.flatMap((p) => p.trace) });
      // An empty result for the whole clip does not undo the pieces that were already on screen.
      text = parts.map((p) => p.transcript.trim()).join(" ").trim() || pieces.filter(Boolean).join(" ");
    } catch (error) {
      if (signal.aborted) return;
      // The pieces may miss the end, so the reader finishes the answer and sends it.
      if (purpose === "answer") this.dispatch({ type: "draft", text: pieces.filter(Boolean).join(" ") });
      return this.fail(error);
    }
    this.dispatch({ type: "heard", text });
    this.setBusy("idle");
    if (purpose === "answer") return this.send(text, "speech");
    if (text && purpose === "know") return this.know(text);
    if (text && purpose === "think") return this.thinkNow(text);
    if (text && purpose === "sticky") return this.write({ text: [this.state.pad?.text.trim(), text].filter(Boolean).join(" ") });
    if (text) return this.askAboutPassage(text);
    this.say(this.t.noWords, true);
  }

  // ---- Home recording

  /** Plays a recorded run at reading pace. Resolves when it ends or when signal stops it. */
  playRecording = async ({ steps }: Recording, signal: AbortSignal) => {
    const opening = newSession(this.book);
    signal.addEventListener("abort", () => this.pen.clear(), { once: true });
    this.dispatch({ type: "close-book", session: opening });
    const context = { graph: this.book, session: opening, action: opening.currentAction, nodeId: opening.currentNodeId };
    this.dispatch({ type: "script", script: authoredScript(context), trace: [] });
    for (const { transcript, source, turn, ask } of steps) {
      await pause(2_200, signal);
      if (signal.aborted) return;
      const aboutId = this.state.session?.currentNodeId ?? null;
      this.dispatch({ type: "turn", response: turn, transcript, source, aboutId });
      const strokes = turn.cheatBlocked ? [] : strokesFor(turn);
      if (strokes.length > 0) await this.pen.run(strokes, this.book.language);
      await pause(900, signal);
      if (signal.aborted) return;
      this.dispatch({ type: "script", script: ask.script, trace: ask.trace });
      await this.pen.run(ask.script.commands, this.book.language);
    }
  };

  placeChapter = (el: HTMLElement | null) => {
    this.chapterEl = el;
  };

  /** Where the light lives while the book is closed. */
  placeTalk = (el: HTMLElement | null) => {
    this.talkEl = el;
  };

  /** A ref callback for the opened lines, so the pen always finds the ones on screen. */
  placeSlip = (nodeId: string, el: HTMLElement | null) => {
    if (!el) return;
    this.slip = { nodeId, el };
    return () => {
      if (this.slip?.el === el) this.slip = null;
    };
  };

  // ---- Inside

  /** Everything that listens, speaks or waits belongs to the screen being left. */
  private leave() {
    this.stick();
    this.stopAloud();
    this.stopDive(true);
    this.stopSkip();
    this.capture?.cancel();
    this.capture = null;
    this.dropAudio();
    this.glow(0);
    this.restartCalls();
    this.pen.clear();
    this.motion.name(null);
    this.motion.remember();
  }

  private begin(session: SessionState, how: { reviewing?: string; bySitting: boolean }) {
    // Whatever led here, a story is never closed to ask about it.
    if (isStory(this.book)) return;
    this.promised = [];
    if (session.topicId) this.met.add(session.topicId);
    this.leave();
    void closeOver(this.cloth);
    this.dispatch({ type: "close-book", session, ...how });
    keepSession(this.book.id, encodeState(session));
    window.scrollTo({ top: 0, behavior: "instant" });
    void this.askNext([]);
  }

  /** The idea a request is most likely about: the one the book is open at, or else the one being asked. */
  private idea(): string | null {
    return this.state.passageId ?? this.state.session?.currentNodeId ?? null;
  }

  private underlining(nodeId: string, tone: "ink" | "red"): PenCommand {
    return { op: "underline", nodeId, quote: firstLineOf(nodeById(this.book, nodeId)), tone };
  }

  private showDisagreement(nodeId: string): PenCommand[] {
    return [this.underlining(nodeId, "red")];
  }

  askedToday = () => this.met.size;

  /** Points Prism has been sure of twice in a row. Returns the one that has just come up. */
  private hearPoints(heard: { nodeId: string; probability: number }[], surety: Map<string, number>): string | null {
    const known = this.state.provisional;
    for (const { nodeId, probability } of heard) surety.set(nodeId, probability >= HEARD_BAR ? (surety.get(nodeId) ?? 0) + 1 : 0);
    const fresh = heard.map((h) => h.nodeId).filter((id) => (surety.get(id) ?? 0) >= HEARD_TWICE && !known.includes(id));
    if (fresh.length === 0) return null;
    this.dispatch({ type: "provisional", ids: [...known, ...fresh] });
    return fresh[fresh.length - 1];
  }

  /** The blocks on the open page, for deciding what the pen can point at. */
  private partNow() {
    const { part } = this.state;
    return part ? (this.parts.find((p) => p.topic.id === part)?.blocks ?? []) : this.parts.flatMap((p) => p.blocks);
  }

  /** Once the reader has explained every point there is nothing left to ask, so the question ends there. */
  private closed(response: TurnResponse): TurnResponse {
    const { session, cheatBlocked } = response;
    const topic = findTopic(this.book, session.topicId);
    const all = topic?.nodeIds.every((id) => levelOf(session, id) >= EXPLAINED && !isDisputed(session, id));
    if (!all || cheatBlocked || this.state.reviewing) return response;
    return { ...response, session: { ...session, currentAction: "complete", currentNodeId: null } };
  }

  private takeUnscored(transcript: string, source: AnswerSource, aboutId: string | null) {
    void openFrom(this.cloth);
    this.dispatch({ type: "unscored", transcript, source, aboutId });
    this.answered();
  }

  /** Light answers a voice at once and lets go of it slowly. */
  private glow(level: number) {
    if (level === this.glows) return;
    this.glows = level;
    const rising = level > this.volume.get();
    animate(this.volume, level, { type: "spring", visualDuration: rising ? 0.06 : 0.38, bounce: 0 });
  }

  /** The pen ticks what just changed while the next question is being written. */
  private async askNext(strokes: PenCommand[], { gained = false } = {}) {
    const { session, lang } = this.state;
    if (!session) return;
    const { signal } = this.calls;
    this.setBusy("asking");
    const spoken = replyLang(lang, session.history.map((r) => r.transcript), this.book.language);
    if (strokes.length > 0) void this.pen.run(strokes, spoken);
    const onScreen = this.state.lines[this.state.lines.length - 1] ?? "";
    const { script: written, trace } = await this.writeScript(session, spoken, signal);
    const script = withoutRepeat(written, onScreen, { graph: this.book, session, action: session.currentAction, nodeId: session.currentNodeId });
    // A point that was just earned is seen before the book opens in front of it.
    if (gained && script.commands.some((c) => c.op === "open" || c.op === "underline")) await pause(GAIN_MS, signal);
    if (signal.aborted || this.state.session !== session) return;
    clearTimeout(this.slowTimer);
    // The disagreement is already on the page with its line drawn, so the script does not draw it a second time.
    const shown = this.state.said ? this.state.passageId : null;
    const repeats = (c: PenCommand) => c.op !== "say" && c.op !== "rest" && c.op !== "trace" && c.nodeId === shown;
    // Only points in the list can be pointed at, and not while the open book stands in front of them.
    const opens = this.state.said !== null || script.commands.some((c) => c.op === "open" || c.op === "underline");
    const inList = (id: string) => this.nodes.has(id);
    const drawable = (c: PenCommand) =>
      c.op === "circle" || c.op === "strike" || c.op === "tick" ? !opens && inList(c.nodeId) : c.op !== "trace";
    this.dispatch({ type: "script", script, trace });
    const asked = this.pen.follow(script.commands.filter((c) => !repeats(c) && drawable(c)), spoken);
    void asked.then(() => this.voice.whenQuiet()).then(() => this.answerHandsFree(session));
  }

  /** Opens the microphone after a question, only for a reader who asked for that. */
  private answerHandsFree(session: SessionState) {
    const { handsFree, busy, phase, draft } = this.state;
    const same = this.state.session === session && !this.calls.signal.aborted;
    if (handsFree === "on" && same && busy === "idle" && phase === "recall" && !draft && !document.hidden) void this.listen("answer");
  }

  private async writeScript(session: SessionState, lang: Lang, signal: AbortSignal): Promise<{ script: PenScript; trace: ProductTrace[] }> {
    // A topic brings its own first question, so the reader never waits for it.
    const opening = session.currentAction === "diagnostic" && Boolean(session.topicId);
    if (this.state.live && !opening) {
      try {
        return await api.ask({ ref: refOf(this.book, session.topicId), session, lang }, signal);
      } catch (error) {
        // The prepared question takes over, so a failed call never leaves the reader without one.
        if (error instanceof ApiError && error.code === "NO_KEY") this.setLive(false);
      }
    }
    const script = authoredScript({ graph: this.book, session, action: session.currentAction, nodeId: session.currentNodeId });
    return { script, trace: [] };
  }

  /** The pen's line first. Without one, the sentence the reader chose. */
  private focus(range: Range | null) {
    const chosen = range ? null : (this.chosenRange() ?? this.openRange());
    for (const root of document.querySelectorAll("[data-focus-root]")) {
      const lit = range ?? chosen;
      recede(root, lit && root.contains(lit.startContainer) ? lit : null);
    }
  }

  /** Call after the chosen sentence has been drawn. */
  focusOnChoice = () => this.focus(null);

  /** The line the open book was opened for. It stays in full ink when the pen has left. */
  private openRange(): Range | null {
    const node = this.slip && nodeById(this.book, this.slip.nodeId);
    return this.slip && node ? findRange(this.slip.el, node.verbatimPassage) : null;
  }

  private chosenRange(): Range | null {
    const chosen = this.chapterEl?.querySelectorAll('[data-chosen="true"]') ?? [];
    if (chosen.length === 0) return null;
    const range = document.createRange();
    range.setStart(chosen[0], 0);
    range.setEndAfter(chosen[chosen.length - 1]);
    return range;
  }

  private setLive(live: boolean) {
    this.voice.live = live;
    this.dispatch({ type: "health", live });
  }

  private setBusy(busy: ReaderState["busy"]) {
    clearTimeout(this.slowTimer);
    this.dispatch({ type: "busy", busy });
    if (busy !== "idle" && busy !== "listening") {
      this.slowTimer = window.setTimeout(() => this.dispatch({ type: "slow" }), SLOW_MS);
    }
  }

  private say(text: string, tryAgain = false) {
    this.dispatch({ type: "notice", text, tryAgain });
  }

  private fail(error: unknown) {
    this.setBusy("idle");
    if (error instanceof ApiError && error.code === "CANCELLED") return;
    if (error instanceof ApiError && error.code === "NO_KEY") this.setLive(false);
    this.say(troubleWords(error, this.t));
  }

  private restartCalls() {
    this.calls.abort();
    this.calls = new AbortController();
  }

  private penHost(): PenHost {
    return {
      voice: this.volume,
      nodeEl: (id) => this.nodes.get(id) ?? null,
      edgeEl: (from, to) => this.edges.get(`${from}>${to}`) ?? null,
      homeEl: () => (this.state.phase === "recall" && this.talkEl ? this.talkEl : document.querySelector(".wordmark-i i")),
      passageText: (nodeId) => firstLineOf(nodeById(this.book, nodeId)),
      passageEl: (nodeId) => {
        if (this.state.phase !== "reading") return this.slip?.nodeId === nodeId ? this.slip.el : null;
        const page = nodeById(this.book, nodeId)?.pageNumber;
        return this.pages.get(page ?? this.book.pages[0]?.page) ?? null;
      },
      reveal: (place: PenPlace) => {
        const { phase, passageId } = this.state;
        if (phase === "recall" && place.kind === "passage" && passageId !== place.nodeId) {
          this.dispatch({ type: "passage", nodeId: place.nodeId });
        }
      },
      focus: (range) => this.focus(range),
      stamp: () => ({ turn: this.state.session?.turn ?? 0, nodeId: this.state.session?.currentNodeId ?? null }),
      log: (entry) => this.dispatch({ type: "pen-log", entry }),
    };
  }
}

/** Requests the app knows by heart, without asking the server. */
const COMMAND_ACTS: Partial<Record<Command, ReaderAct>> = {
  just_tell_me: { op: "just_tell_me" }, harder: { op: "harder" }, easier: { op: "easier" }, show_progress: { op: "finish" },
};

/** The clearest place where the answer and the page disagree, with the reader's own words for it. */
function momentIn({ scored, session, cheatBlocked }: TurnResponse, transcript: string): { nodeId: string; said: string } | null {
  if (cheatBlocked) return null;
  const against = scored.filter(disagrees).sort((a, b) => b.contradicted - a.contradicted);
  // The next question is about the current point, so the book opens at that one when it is among them.
  const worst = against.find((s) => s.nodeId === session.currentNodeId) ?? against[0];
  return worst ? { nodeId: worst.nodeId, said: worst.evidence ?? session.beliefs[worst.nodeId]?.misconceptionSpan ?? transcript } : null;
}

/** Up to three strokes for what one answer changed. A tick is only for an idea the reader explained. */
function strokesFor({ levelChanges, scored }: TurnResponse): PenCommand[] {
  const disputed = scored.filter(disagrees).map((s) => s.nodeId);
  const fallen = levelChanges.filter((c) => c.to < c.from).map((c) => c.nodeId);
  const strikes = [...new Set([...disputed, ...fallen])];
  const ticks = levelChanges.filter((c) => c.to > c.from && c.to >= EXPLAINED).map((c) => c.nodeId);
  return [
    ...strikes.map((nodeId): PenCommand => ({ op: "strike", nodeId })),
    ...ticks.map((nodeId): PenCommand => ({ op: "tick", nodeId })),
  ].slice(0, 3);
}

/** The passage, or only its first sentence when it is long: one line to look at, not a paragraph. */
export function firstLineOf(node: ConceptNode | null): string {
  if (!node) return "";
  if (node.verbatimPassage.length <= LINE_CHARS) return node.verbatimPassage;
  return sentencesOf(node.verbatimPassage)[0].trim();
}

/** Cuts at sentence ends where it can, because the translator takes 1,000 characters at most. */
function chunksOf(text: string, size: number): string[] {
  const chunks = [""];
  for (const sentence of sentencesOf(text)) {
    if (chunks[chunks.length - 1].length + sentence.length > size && chunks[chunks.length - 1]) chunks.push("");
    chunks[chunks.length - 1] += sentence.slice(0, size);
  }
  return chunks.map((c) => c.trim()).filter(Boolean);
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
