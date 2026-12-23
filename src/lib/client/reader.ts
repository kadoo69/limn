import { animate, motionValue } from "motion";
import { decodeState, encodeState } from "@/lib/export/markdown";
import { selectBottleneck } from "@/lib/graph/bottleneck";
import { authoredScript } from "@/lib/pen/script";
import { advance, detectCommand, newSession } from "@/lib/socratic/engine";
import type {
  AskResponse, BookGraph, Command, Lang, PenCommand, PenScript, ProductTrace, SessionState, SpeechLang, TurnResponse,
} from "@/lib/types";
import { api, ApiError, explainError, refOf } from "./api";
import { sentencesOf } from "./chapter";
import { nodeById, penLang } from "./levels";
import { MapMotion } from "./mapMotion";
import { PenRunner, type PenHost, type PenPlace } from "./penRunner";
import { initialState, reduce, type AnswerSource, type ReaderAction, type ReaderState } from "./readerState";
import { liftInk } from "./inkDust";
import { MicError, VoiceCapture, type StopReason } from "./recorder";
import { dropSession, keepSession, readSession } from "./storage";
import { VoicePlayer } from "./voicePlayer";

const SLOW_MS = 6_000;
/** The longest the first question waits for the lifting words. */
const LIFT_MS = 450;
const FOLLOW_BAR = 0.5;
const FOLLOW_CHARS = 400;
const TRANSLATE_CHARS = 900;
const CONTRADICTED = 0.72;
export const MAX_ANSWER = 2_000;

/** One real run against the Sarvam API, written by `npm run record`. */
export interface Recording {
  recordedAt: string;
  bookId: string;
  steps: { transcript: string; source: AnswerSource; turn: TurnResponse; ask: AskResponse }[];
}

const MIC_WORDS: Record<MicError["kind"], string> = {
  refused: "The microphone is blocked. Allow it from the address bar, or type your answer instead.",
  missing: "No microphone was found. Type your answer instead.",
  unsupported: "This browser cannot record sound. Type your answer instead.",
};

const RIGOR_WORDS: Record<SessionState["rigor"], string> = {
  harder: "Ideas now need a fuller explanation to take ink.",
  normal: "Back to the usual amount of detail.",
  easier: "Ideas now take ink with a shorter explanation.",
};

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

  private state: ReaderState;
  private readonly listeners = new Set<() => void>();
  private readonly voice = new VoicePlayer();
  private capture: VoiceCapture | null = null;
  private calls = new AbortController();
  private slowTimer = 0;
  private asked: string[] = [];

  constructor(readonly book: BookGraph, steady = false) {
    this.state = initialState(book);
    this.voice.onTrace = (trace) => this.dispatch({ type: "trace", trace });
    this.pen = new PenRunner(this.penHost(), this.voice, steady);
  }

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  dispatch = (action: ReaderAction) => {
    this.state = reduce(this.state, action);
    this.listeners.forEach((l) => l());
  };

  /** Next keeps hidden routes mounted, so everything that makes noise or listens stops here. */
  mount = () => {
    this.calls = new AbortController();
    void api.health().then(
      ({ live }) => this.setLive(live),
      () => this.setLive(false),
    );
    const kept = readSession(this.book.id);
    const session = kept ? decodeState(kept, this.book) : null;
    if (session && session.turn > 0 && !this.state.session) this.dispatch({ type: "saved", session });
    return () => {
      this.calls.abort();
      this.capture?.cancel();
      this.capture = null;
      this.glow(0);
      clearTimeout(this.slowTimer);
      this.pen.hush();
      if (this.state.busy !== "idle") this.dispatch({ type: "busy", busy: "idle" });
    };
  };

  // ---- Reading

  closeBook = (aboutId: string | null = null) => {
    this.voice.unlock();
    let session = this.state.saved ?? this.state.session ?? newSession(this.book);
    if (aboutId) session = { ...session, currentAction: "next_bottleneck", currentNodeId: aboutId };
    this.begin(session);
  };

  startOver = () => {
    this.voice.unlock();
    dropSession(this.book.id);
    this.begin(newSession(this.book));
  };

  /** Returns false when the pasted text is not a save state for this chapter. */
  resumeFrom = (encoded: string): boolean => {
    const session = decodeState(encoded.trim(), this.book);
    if (!session) return false;
    this.voice.unlock();
    this.begin(session);
    return true;
  };

  openBook = () => {
    this.capture?.cancel();
    this.capture = null;
    this.restartCalls();
    this.pen.clear();
    this.motion.remember();
    this.dispatch({ type: "open-book" });
  };

  askAboutPassage = async (question: string) => {
    const { note, lang, live } = this.state;
    if (!note) return;
    if (!live) return this.say("Live answers are off. The chapter, the map and the prepared questions still work.");
    this.voice.unlock();
    this.setBusy("asking");
    this.dispatch({ type: "note-asking", question });
    try {
      const response = await api.explain(
        { ref: refOf(this.book), quote: note.quote, question, lang: penLang(lang) },
        this.calls.signal,
      );
      this.dispatch({ type: "note-answer", response });
      this.setBusy("idle");
      const related = nodeById(this.book, response.relatedNodeId);
      const pointed = response.script.commands.some((c) => c.op === "circle" || c.op === "trace");
      const extra: PenCommand[] = related && !pointed ? [{ op: "circle", nodeId: related.id }] : [];
      void this.pen.run([...response.script.commands, ...extra], penLang(lang));
    } catch (error) {
      this.dispatch({ type: "note-failed" });
      this.fail(error);
    }
  };

  showOnPage = (nodeId: string) => {
    const node = nodeById(this.book, nodeId);
    if (node) void this.pen.run([{ op: "underline", nodeId, quote: node.verbatimPassage, tone: "ink" }], this.book.language);
  };

  translate = async (key: string, text: string, to: Lang) => {
    if (!this.state.live) return this.say("Translation needs a Sarvam key, and this copy has none.");
    this.dispatch({ type: "translation", key, value: { lang: to, text: null } });
    try {
      const parts = await Promise.all(
        chunksOf(text, TRANSLATE_CHARS).map((part) => api.translate({ text: part, from: this.book.language, to })),
      );
      this.dispatch({ type: "translation", key, value: { lang: to, text: parts.map((p) => p.text).join(" ") } });
      this.dispatch({ type: "trace", trace: parts.flatMap((p) => p.trace) });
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
    if (!transcript) return this.say("No words came through. Try again, or type your answer.");
    this.voice.unlock();
    this.pen.hush();
    const command = detectCommand(transcript);
    if (command) {
      this.dispatch({ type: "draft", text: "" });
      return this.command(command);
    }
    const aboutId = session.currentNodeId;
    if (!this.state.live) return this.takeUnscored(transcript, source, aboutId);

    this.setBusy("weighing");
    try {
      const response = await api.turn({ ref: refOf(this.book), session, transcript, source }, this.calls.signal);
      this.dispatch({ type: "turn", response, transcript, source, aboutId });
      keepSession(this.book.id, encodeState(response.session));
      // The question on the page still stands after a trick, so there is nothing new to ask.
      if (response.cheatBlocked) return this.setBusy("idle");
      await this.askNext(strokesFor(response));
    } catch (error) {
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
      return this.say(
        copied
          ? "Your save state is copied. Paste it on this chapter another day to carry on."
          : "Copying was blocked. You can copy your save state from the receipt.",
      );
    }
    const input = { transcript: command, source: "typed" as const, scored: [], cheat: 0, command, prismMs: null };
    const result = advance(this.book, session, input);
    this.dispatch({ type: "session", session: result.session });
    keepSession(this.book.id, encodeState(result.session));
    if (command === "just_tell_me") {
      this.pen.hush();
      return this.askNext([]);
    }
    this.say(RIGOR_WORDS[result.session.rigor]);
  };

  /** Without a key nothing is scored, so the reader moves on when they are ready. */
  nextPreparedQuestion = () => {
    const { session } = this.state;
    if (!session) return;
    const next = selectBottleneck(this.book, session.beliefs, { exclude: this.asked });
    if (!next) return this.finish();
    this.asked.push(next.nodeId);
    const moved: SessionState = { ...session, turn: session.turn + 1, currentAction: "next_bottleneck", currentNodeId: next.nodeId };
    this.dispatch({ type: "session", session: moved });
    void this.askNext([]);
  };

  finish = () => {
    this.capture?.cancel();
    this.capture = null;
    this.restartCalls();
    this.pen.clear();
    this.dispatch({ type: "finish" });
  };

  /** Back to the question that was open when the reader finished. */
  resume = () => {
    this.voice.unlock();
    this.dispatch({ type: "resume" });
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

  listen = async (purpose: "answer" | "note") => {
    if (this.capture) return;
    this.voice.unlock();
    this.pen.hush();
    this.setBusy("listening");
    this.dispatch({ type: "heard", text: "" });
    const pieces: string[] = [];
    let count = 0;
    let following = false;
    const capture: VoiceCapture = new VoiceCapture(
      {
        onVolume: (level) => this.glow(level),
        onPiece: async (audio) => {
          const index = count++;
          try {
            const { transcript, trace } = await api.transcribe(audio, this.state.lang, this.calls.signal);
            pieces[index] = transcript;
            this.dispatch({ type: "trace", trace });
            const soFar = pieces.filter(Boolean).join(" ");
            if (this.capture !== capture) return;
            this.dispatch({ type: "heard", text: soFar });
            if (following || !transcript.trim()) return;
            following = true;
            const hint = await api.follow({ ref: refOf(this.book), window: soFar.slice(-FOLLOW_CHARS) }, this.calls.signal);
            if (hint.nodeId && hint.probability >= FOLLOW_BAR && this.capture === capture) void this.pen.drift(hint.nodeId);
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
      if (this.capture === capture) this.capture = null;
      this.setBusy("idle");
      this.say(MIC_WORDS[error instanceof MicError ? error.kind : "unsupported"]);
    }
  };

  stopListening = () => void this.capture?.stop("button");

  private async heardAll(clips: Blob[], reason: StopReason, pieces: string[], purpose: "answer" | "note") {
    this.capture = null;
    this.glow(0);
    if (reason === "silent" || clips.length === 0) {
      this.setBusy("idle");
      return this.say("Nothing was heard for ten seconds. Check the microphone, or type your answer.");
    }
    this.setBusy("hearing");
    let text: string;
    try {
      const parts = await Promise.all(clips.map((c) => api.transcribe(c, this.state.lang, this.calls.signal)));
      this.dispatch({ type: "trace", trace: parts.flatMap((p) => p.trace) });
      text = parts.map((p) => p.transcript.trim()).join(" ").trim();
    } catch (error) {
      text = pieces.filter(Boolean).join(" ");
      if (!text) return this.fail(error);
    }
    this.dispatch({ type: "heard", text });
    this.setBusy("idle");
    if (purpose === "answer") return this.send(text, "speech");
    if (text) return this.askAboutPassage(text);
    this.say("No words came through. Try again, or type your question.");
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

  /** A ref callback for the opened lines, so the pen always finds the ones on screen. */
  placeSlip = (nodeId: string, el: HTMLElement | null) => {
    if (!el) return;
    this.slip = { nodeId, el };
    return () => {
      if (this.slip?.el === el) this.slip = null;
    };
  };

  // ---- Inside

  private begin(session: SessionState) {
    this.asked = session.currentNodeId ? [session.currentNodeId] : [];
    this.pen.clear();
    this.restartCalls();
    const lifted = this.chapterEl && this.state.phase === "reading" ? liftInk(this.chapterEl) : Promise.resolve();
    this.motion.remember();
    this.dispatch({ type: "close-book", session });
    window.scrollTo({ top: 0, behavior: "instant" });
    void this.askNext([], lifted);
  }

  private takeUnscored(transcript: string, source: AnswerSource, aboutId: string | null) {
    this.dispatch({ type: "unscored", transcript, source, aboutId });
    const node = nodeById(this.book, aboutId);
    if (!node) return;
    this.dispatch({ type: "passage", nodeId: node.id });
    void this.pen.run([{ op: "underline", nodeId: node.id, quote: node.verbatimPassage, tone: "ink" }], this.book.language);
  }

  /** Light answers a voice at once and lets go of it slowly. */
  private glow(level: number) {
    const rising = level > this.volume.get();
    animate(this.volume, level, { type: "spring", visualDuration: rising ? 0.06 : 0.38, bounce: 0 });
  }

  /** The pen ticks what just changed while the next question is being written. */
  private async askNext(strokes: PenCommand[], after: Promise<void> = Promise.resolve()) {
    const { session, lang } = this.state;
    if (!session) return;
    const { signal } = this.calls;
    this.setBusy("asking");
    if (strokes.length > 0) void this.pen.run(strokes, penLang(lang));
    const lifted = Promise.race([after, pause(LIFT_MS, signal)]);
    const { script, trace } = await this.writeScript(session, penLang(lang), signal);
    await lifted;
    if (signal.aborted || this.state.session !== session) return;
    clearTimeout(this.slowTimer);
    this.dispatch({ type: "script", script, trace });
    this.pen.follow(script.commands, penLang(lang));
  }

  private async writeScript(session: SessionState, lang: Lang, signal: AbortSignal): Promise<{ script: PenScript; trace: ProductTrace[] }> {
    if (this.state.live) {
      try {
        return await api.ask({ ref: refOf(this.book), session, lang }, signal);
      } catch (error) {
        // The prepared question takes over, so a failed call never leaves the reader without one.
        if (error instanceof ApiError && error.code === "NO_KEY") this.setLive(false);
      }
    }
    const script = authoredScript({ graph: this.book, session, action: session.currentAction, nodeId: session.currentNodeId });
    return { script, trace: [] };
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

  private say(text: string) {
    this.dispatch({ type: "notice", text });
  }

  private fail(error: unknown) {
    this.setBusy("idle");
    if (error instanceof ApiError && error.code === "CANCELLED") return;
    if (error instanceof ApiError && error.code === "NO_KEY") this.setLive(false);
    this.say(explainError(error));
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
      passageEl: (nodeId) => {
        if (this.state.phase !== "reading") return this.slip?.nodeId === nodeId ? this.slip.el : null;
        const page = nodeById(this.book, nodeId)?.pageNumber;
        return this.pages.get(page ?? this.book.pages[0]?.page) ?? null;
      },
      reveal: (place: PenPlace) => {
        const { phase, view, passageId } = this.state;
        if (phase === "reading") {
          const wanted = place.kind === "map" ? "map" : "page";
          if (view !== wanted) this.dispatch({ type: "view", view: wanted });
        } else if (place.kind === "passage" && passageId !== place.nodeId) {
          this.dispatch({ type: "passage", nodeId: place.nodeId });
        }
      },
      focus: (el) => {
        for (const lit of document.querySelectorAll("[data-lit]")) lit.removeAttribute("data-lit");
        const block = el?.closest("[data-block]");
        block?.setAttribute("data-lit", "");
        this.chapterEl?.toggleAttribute("data-softened", Boolean(block));
      },
      stamp: () => ({ turn: this.state.session?.turn ?? 0, nodeId: this.state.session?.currentNodeId ?? null }),
      log: (entry) => this.dispatch({ type: "pen-log", entry }),
    };
  }
}

/** Up to three strokes for what one answer changed: ticks for new ink, a red line where the page disagrees. */
function strokesFor({ levelChanges, scored }: TurnResponse): PenCommand[] {
  const disputed = scored.filter((s) => s.contradicted >= CONTRADICTED).map((s) => s.nodeId);
  const fallen = levelChanges.filter((c) => c.to < c.from).map((c) => c.nodeId);
  const strikes = [...new Set([...disputed, ...fallen])];
  const ticks = levelChanges.filter((c) => c.to > c.from).map((c) => c.nodeId);
  return [
    ...strikes.map((nodeId): PenCommand => ({ op: "strike", nodeId })),
    ...ticks.map((nodeId): PenCommand => ({ op: "tick", nodeId })),
  ].slice(0, 3);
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
