import { animate, motionValue } from "motion";
import { api, explainError } from "@/lib/client/api";
import { MicError, VoiceCapture, type StopReason } from "@/lib/client/recorder";
import { advance, newSession } from "@/lib/socratic/engine";
import type { BookGraph, ConceptNode, MasteryLevel, ProductTrace, SessionState, SpeechLang } from "@/lib/types";
import { EXAMPLE } from "./passage";

/** Prism gives this much weight to an explanation that has the what but not the why. */
const PARTLY = 0.2;

export type Verdict = "clear" | "partly" | "named" | "missed" | "differs";
export interface Mark { node: ConceptNode; verdict: Verdict; level: MasteryLevel; words: string | null }

export interface TryState {
  phase: "reading" | "recalling" | "weighing" | "shown";
  /** Who wrote the answer on show. "unscored" is a real answer on a copy without a key. */
  mode: "live" | "example" | "unscored";
  live: boolean | null;
  session: SessionState;
  question: string;
  draft: string;
  listening: boolean;
  /** Points Prism thinks have been explained so far. A preview in the pen's light; it marks nothing. */
  heard: string[];
  /** The point the reader seems to be on right now. */
  current: string | null;
  /** The marks are in and shown beside the shut book, just before it opens. */
  settled: boolean;
  /** Every call to Sarvam behind this answer, with the time it took. */
  calls: ProductTrace[];
  /** True once an answer has been marked. Choices wait until then. */
  tried: boolean;
  notice: string | null;
  said: string;
  marks: Mark[];
  focus: string | null;
  lang: SpeechLang;
}

export const MAX_WORDS = 1_200;
const FOLLOW_BAR = 0.5;
const HEARD_BAR = 0.6;
/** Long enough to see the points turn to ink before the book opens. */
const SETTLE_MS = 1_100;
const FOLLOW_PAUSE_MS = 650;
const FOLLOW_CALLS = 12;
const EXAMPLE_WORD_MS = 85;

const MIC_WORDS: Record<MicError["kind"], string> = {
  refused: "The microphone is blocked. Allow it from the address bar, or type instead.",
  missing: "No microphone was found. Type instead.",
  unsupported: "This browser cannot record sound. Type instead.",
};

/** One mark for each idea, read off the session. Nothing here decides a level. */
export function marksOf(book: BookGraph, session: SessionState): Mark[] {
  return book.nodes.map((node) => {
    const belief = session.beliefs[node.id];
    const scores = [...session.history].reverse().flatMap((t) => t.scored.filter((s) => s.nodeId === node.id));
    const latest = scores.find((s) => s.evidence)?.evidence;
    const level = belief?.level ?? 0;
    if (belief?.status === "misconception") return { node, level, verdict: "differs", words: belief.misconceptionSpan ?? latest ?? null };
    if (level >= 2) return { node, level, verdict: "clear", words: belief.evidenceSpan ?? latest ?? null };
    if (level === 1) {
      const partly = scores.some((s) => s.explained >= PARTLY && !s.capped);
      return { node, level, verdict: partly ? "partly" : "named", words: latest ?? null };
    }
    return { node, level, verdict: "missed", words: null };
  });
}

/** The line to open the book at: a disagreement first, then a gap, then an idea that was only named. */
function whereToLook(marks: Mark[]): string | null {
  for (const verdict of ["differs", "missed", "named", "partly"] as const) {
    const mark = marks.find((m) => m.verdict === verdict);
    if (mark) return mark.node.id;
  }
  return null;
}

function fresh(book: BookGraph): Pick<TryState, "session" | "question" | "marks"> {
  const topic = book.topics?.[0];
  const session: SessionState = { ...newSession(book), topicId: topic?.id ?? null, topicTurns: 0 };
  return { session, question: topic?.question ?? "What do you remember?", marks: marksOf(book, session) };
}
const WAITING = { draft: "", listening: false, heard: [], current: null, settled: false, notice: null, focus: null, said: "", calls: [] };

/** Home's short session: one page, one closed book, real scoring. */
export class Tryout {
  /** How loud the reader is, 0 to 1. */
  readonly volume = motionValue(0);
  private state: TryState;
  private readonly listeners = new Set<() => void>();
  private calls = new AbortController();
  private capture: VoiceCapture | null = null;
  private followTimer = 0;
  private follows = 0;
  private lastFollowed = "";

  constructor(readonly book: BookGraph) {
    this.state = {
      phase: "reading", mode: "live", live: null, lang: "en-IN", tried: false, ...fresh(book), ...WAITING,
    };
  }

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private set(patch: Partial<TryState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  mount = () => {
    this.calls = new AbortController();
    void api.health().then(({ live }) => this.set({ live }), () => this.set({ live: false }));
    return () => {
      this.halt();
      if (this.state.phase === "weighing") this.set({ phase: "recalling" });
      if (this.state.listening) this.set({ listening: false });
    };
  };

  /** Shut the book. With an idea, the question is about that one and the marks already earned are kept. */
  close = (aboutId: string | null = null) => {
    this.halt();
    const node = this.book.nodes.find((n) => n.id === aboutId);
    if (node && this.state.mode === "live") {
      const session: SessionState = { ...this.state.session, currentAction: "next_bottleneck", currentNodeId: node.id };
      return this.set({ ...WAITING, phase: "recalling", session, question: node.questions.open });
    }
    this.set({ ...WAITING, ...fresh(this.book), phase: "recalling", mode: this.state.live === false ? "unscored" : "live" });
  };

  /** Back to the open page. */
  open = () => {
    this.halt();
    this.set({ ...WAITING, ...fresh(this.book), phase: "reading", mode: "live" });
  };

  look = (nodeId: string) => this.set({ focus: nodeId });
  setLang = (lang: SpeechLang) => this.set({ lang });

  type = (text: string) => {
    this.set({ draft: text.slice(0, MAX_WORDS), notice: null });
    clearTimeout(this.followTimer);
    this.followTimer = window.setTimeout(() => void this.follow(this.state.draft), FOLLOW_PAUSE_MS);
  };

  send = async (source: "typed" | "speech" = "typed") => {
    const { draft, session, phase, live, listening } = this.state;
    const transcript = draft.trim();
    if (phase !== "recalling" || listening) return;
    if (!transcript) return this.set({ notice: "Say or type anything you remember, even half of it." });
    clearTimeout(this.followTimer);
    if (!live) {
      return this.set({ phase: "shown", mode: "unscored", said: transcript, focus: null });
    }
    this.set({ phase: "weighing", notice: null });
    try {
      const turn = await api.turn({ ref: { book: this.book }, session, transcript, source }, this.calls.signal);
      this.note(turn.trace);
      if (turn.cheatBlocked) {
        return this.set({ phase: "recalling", session: turn.session, notice: "That asks for marks. Say what the page said and it can count." });
      }
      if (turn.command) return this.set({ phase: "recalling", session: turn.session, notice: "Say what you remember first. The page opens as soon as you do." });
      await this.show(turn.session, transcript, "live");
    } catch (error) {
      if (this.calls.signal.aborted) return;
      this.set({ phase: "recalling", notice: explainError(error) });
    }
  };

  listen = async () => {
    if (this.capture || this.state.phase !== "recalling") return;
    const before = this.state.draft.trim();
    const pieces: string[] = [];
    let count = 0;
    const withBefore = (text: string) => [before, text].filter(Boolean).join(" ");
    const capture: VoiceCapture = new VoiceCapture(
      {
        onVolume: (level) => this.glow(level),
        onPiece: async (audio) => {
          const index = count++;
          try {
            const { transcript, trace } = await api.transcribe(audio, this.state.lang, this.calls.signal);
            this.note(trace);
            pieces[index] = transcript;
            if (this.capture !== capture) return;
            const soFar = withBefore(pieces.filter(Boolean).join(" "));
            this.set({ draft: soFar });
            void this.follow(soFar);
          } catch {
            // Pieces are only a preview. The whole clip is what counts.
          }
        },
        onStop: (clips, reason) => void this.heard(clips, reason, pieces, withBefore),
      },
      true,
    );
    this.capture = capture;
    this.set({ listening: true, notice: null });
    try {
      await capture.start();
    } catch (error) {
      if (this.capture !== capture) return;
      this.capture = null;
      this.set({ listening: false, notice: MIC_WORDS[error instanceof MicError ? error.kind : "unsupported"] });
    }
  };

  stopListening = () => void this.capture?.stop("button");

  private async heard(clips: Blob[], reason: StopReason, pieces: string[], withBefore: (text: string) => string) {
    this.capture = null;
    this.glow(0);
    if (reason === "silent" || clips.length === 0) {
      return this.set({ listening: false, notice: "Nothing was heard for ten seconds. Check the microphone, or type instead." });
    }
    this.set({ listening: false, phase: "weighing" });
    let text: string;
    try {
      const parts = await Promise.all(clips.map((c) => api.transcribe(c, this.state.lang, this.calls.signal)));
      this.note(parts.flatMap((p) => p.trace));
      text = parts.map((p) => p.transcript.trim()).join(" ").trim();
    } catch (error) {
      if (this.calls.signal.aborted) return;
      text = pieces.filter(Boolean).join(" ");
      if (!text) return this.set({ phase: "recalling", notice: explainError(error) });
    }
    this.set({ phase: "recalling", draft: withBefore(text).slice(0, MAX_WORDS) });
    await this.send("speech");
  }

  /** What Prism makes of the answer so far. It writes a point in lightly and changes no mark. */
  private async follow(words: string) {
    // The whole answer so far, because a point may take several sentences to explain.
    const window = words.trim().slice(-MAX_WORDS);
    if (!this.state.live || this.state.mode !== "live" || this.follows >= FOLLOW_CALLS) return;
    if (window.split(/\s+/).length < 4 || window === this.lastFollowed) return;
    this.follows++;
    this.lastFollowed = window;
    try {
      const { topicId } = this.state.session;
      const { nodeId, probability, heard = [], trace } = await api.follow({ ref: { book: this.book }, window, topicId }, this.calls.signal);
      if (this.state.phase !== "recalling") return;
      this.note(trace);
      this.set({
        current: nodeId && probability >= FOLLOW_BAR ? nodeId : this.state.current,
        heard: [...new Set([...this.state.heard, ...heard.filter((p) => p.probability >= HEARD_BAR).map((p) => p.nodeId)])],
      });
    } catch {
      // A missed hint costs the reader nothing.
    }
  }

  private note(trace: ProductTrace[]) {
    this.set({ calls: [...this.state.calls, ...trace] });
  }

  private async show(session: SessionState, said: string, mode: TryState["mode"]) {
    const { signal } = this.calls;
    const marks = marksOf(this.book, session);
    this.set({ session, said, marks, mode, heard: [], current: null, settled: true });
    await pause(SETTLE_MS, signal);
    if (!signal.aborted) this.set({ ...WAITING, calls: this.state.calls, phase: "shown", said, focus: whereToLook(marks), tried: true });
  }

  /** Plays the drawn example at reading pace. Any press that changes the page stops it. */
  playExample = async () => {
    this.halt();
    const { signal } = this.calls;
    const words = EXAMPLE.answer.split(" ");
    const second = EXAMPLE.answer.slice(0, EXAMPLE.answer.indexOf("And if")).trim().split(" ").length;
    this.set({ ...WAITING, ...fresh(this.book), phase: "recalling", mode: "example" });
    await pause(1_900, signal);
    for (let i = 1; i <= words.length; i++) {
      if (signal.aborted) return;
      this.set({ draft: words.slice(0, i).join(" ") });
      if (i === 4) this.set({ current: "strong-start" });
      if (i === second) this.set({ heard: ["strong-start"] });
      if (i === second + 6) this.set({ current: "no-exception" });
      await pause(EXAMPLE_WORD_MS, signal);
    }
    await pause(500, signal);
    if (signal.aborted) return;
    this.set({ phase: "weighing" });
    await pause(1_000, signal);
    if (signal.aborted) return;
    const input = { transcript: EXAMPLE.answer, source: "example" as const, scored: EXAMPLE.scored, cheat: 0, command: null, prismMs: null };
    await this.show(advance(this.book, this.state.session, input).session, EXAMPLE.answer, "example");
  };

  /** Light answers a voice at once and lets go of it slowly. */
  private glow(level: number) {
    const rising = level > this.volume.get();
    animate(this.volume, level, { type: "spring", visualDuration: rising ? 0.06 : 0.38, bounce: 0 });
  }

  private halt() {
    this.calls.abort();
    this.calls = new AbortController();
    this.capture?.cancel();
    this.capture = null;
    clearTimeout(this.followTimer);
    this.follows = 0;
    this.lastFollowed = "";
    this.glow(0);
    if (this.state.listening) this.set({ listening: false });
  }
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}
