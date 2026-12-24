import { animate, motionValue } from "motion";
import { api, ApiError, explainError } from "@/lib/client/api";
import { MicError, VoiceCapture, type StopReason } from "@/lib/client/recorder";
import { wordsFor } from "@/lib/client/words";
import type { BookLine, SpeechLang } from "@/lib/types";

export const MAX_BELIEF = 280;
/** A belief put on the page for the reader is written out, one word after the next. */
export const WORD_MS = 45;
const DRY_MS = 220;

export interface Reply { kind: "against" | "with"; line: BookLine }

export interface AskState {
  phase: "writing" | "listening" | "hearing" | "sent" | "answered" | "silent";
  text: string;
  /** True when the words were not typed, so they are written out as the reader watches. */
  penned: boolean;
  notice: string | null;
  /** Null until this copy has said whether it has a Sarvam key. */
  live: boolean | null;
  lang: SpeechLang;
  replies: Reply[];
  at: number;
  /** Lines the reader said missed the point. */
  passed: number[];
}

/** What the page does with the reader's words. */
export interface Page { sink(): Promise<void>; surface(): Promise<void>; release(): void }

const EMPTY: AskState = { phase: "writing", text: "", penned: false, notice: null, live: null, lang: "en-IN", replies: [], at: 0, passed: [] };
const { mic, noWords, silent } = wordsFor("en-IN");
const NO_KEY = "The books cannot answer here, because this copy of Limn has no Sarvam key. You can still read every one of them.";
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One thing said to the shelf, and what came back. */
export class Asking {
  /** How loud the reader is, 0 to 1. */
  readonly volume = motionValue(0);
  private state = EMPTY;
  private readonly listeners = new Set<() => void>();
  private calls = new AbortController();
  private capture: VoiceCapture | null = null;
  private page: Page | null = null;

  getState = () => this.state;
  getServerState = () => EMPTY;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private set(patch: Partial<AskState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((tell) => tell());
  }

  mount = (page: Page) => {
    this.page = page;
    void api.health().then(({ live }) => this.set({ live }), () => {});
    return () => {
      this.halt();
      this.page = null;
      if (this.state.phase !== "answered") this.set({ phase: "writing" });
    };
  };

  type = (text: string) => this.set({ text, penned: false, notice: null });
  setLang = (lang: SpeechLang) => this.set({ lang });

  /** Sends what is on the page. A belief picked or spoken is written out first, while the shelf is already being asked. */
  send = async (given?: string) => {
    const text = (given ?? this.state.text).trim().slice(0, MAX_BELIEF);
    if (!text || this.state.phase === "sent" || this.state.phase === "listening") return;
    if (this.state.live === false) return this.set({ phase: "writing", text, penned: given !== undefined, notice: NO_KEY });
    this.halt();
    const { signal } = this.calls;
    this.set({ phase: "sent", text, penned: given !== undefined, notice: null, replies: [], at: 0, passed: [] });
    const asked = api.answer({ text }, signal).then((answer) => ({ answer, error: null }), (error: unknown) => ({ answer: null, error }));
    if (given !== undefined) await pause(text.split(/\s+/).length * WORD_MS + DRY_MS);
    if (signal.aborted) return;
    await this.page?.sink();
    const { answer, error } = await asked;
    if (signal.aborted) return;
    if (!answer) {
      await this.page?.surface();
      const off = error instanceof ApiError && error.code === "NO_KEY";
      return this.set({ phase: "writing", notice: off ? NO_KEY : explainError(error), ...(off ? { live: false } : {}) });
    }
    if (answer.kind === "silent" || !answer.line) {
      this.page?.release();
      return this.set({ phase: "silent" });
    }
    this.set({ phase: "answered", replies: [{ kind: answer.kind, line: answer.line }, ...answer.others] });
  };

  show = (at: number) => this.set({ at });

  /** The next book that also speaks to it, or back to the reader's own words. */
  missed = () => {
    const passed = [...this.state.passed, this.state.at];
    const next = this.state.replies.findIndex((_, i) => !passed.includes(i));
    if (next >= 0) this.set({ passed, at: next });
    else this.set({ phase: "writing", penned: false, notice: "No other book on this shelf speaks to that. Try saying it another way." });
  };

  /** Keeps the words when the reader wants to change them, and clears the page when they want to say something new. */
  again = (keep: boolean) => this.set({ phase: "writing", penned: false, notice: null, ...(keep ? {} : { text: "" }) });

  listen = async () => {
    if (this.capture || this.state.phase === "sent") return;
    const capture: VoiceCapture = new VoiceCapture(
      { onVolume: (level) => this.glow(level), onPiece: () => {}, onStop: (clips, reason) => void this.heard(clips, reason) },
      false,
    );
    this.capture = capture;
    this.set({ phase: "listening", notice: null });
    try {
      await capture.start();
    } catch (error) {
      if (this.capture !== capture) return;
      this.capture = null;
      this.set({ phase: "writing", notice: mic[error instanceof MicError ? error.kind : "unsupported"] });
    }
  };
  stopListening = () => void this.capture?.stop();

  private async heard(clips: Blob[], reason: StopReason) {
    this.capture = null;
    this.glow(0);
    if (reason === "silent" || clips.length === 0) return this.set({ phase: "writing", notice: silent });
    this.set({ phase: "hearing" });
    const { signal } = this.calls;
    try {
      const said = await Promise.all(clips.map((clip) => api.transcribe(clip, this.state.lang, signal)));
      if (signal.aborted) return;
      const text = said.map((s) => s.transcript.trim()).filter(Boolean).join(" ");
      this.set({ phase: "writing" });
      if (!text) return this.set({ notice: noWords });
      await this.send(text);
    } catch (error) {
      if (!signal.aborted) this.set({ phase: "writing", notice: explainError(error) });
    }
  }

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
    this.volume.jump(0);
  }
}
