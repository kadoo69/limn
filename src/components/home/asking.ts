import { animate, motionValue } from "motion";
import { api, ApiError, explainError } from "@/lib/client/api";
import { MicError, VoiceCapture, type StopReason } from "@/lib/client/recorder";
import { readBook, readShelf } from "@/lib/client/storage";
import { wordsFor } from "@/lib/client/words";
import type { BookLine, OwnLine, SpeechLang } from "@/lib/types";

export const MAX_BELIEF = 280;
const MAX_OWN_LINES = 24;
const MAX_OWN_PASSAGE = 300;
const OWN_ID_RE = /^(?:own|shared)-[a-z0-9][a-z0-9_-]{0,70}$/;
const HTML_RE = /<\/?[a-z][\w:-]*(?:[\s/][^>]*)?>|<!--|<\s*script\b/i;

function clipPassage(raw: string): string {
  const flat = raw.replace(/\s+/g, " ").trim();
  if (flat.length <= MAX_OWN_PASSAGE) return flat;
  const cut = flat.lastIndexOf(" ", MAX_OWN_PASSAGE);
  return flat.slice(0, cut > 160 ? cut : MAX_OWN_PASSAGE).trim();
}

/** Picks up to 24 short lines across the reader's own books so they can answer on Home too. */
function ownLinesForHome(): OwnLine[] {
  const books = readShelf().flatMap(({ id }) => {
    if (!OWN_ID_RE.test(id)) return [];
    const book = readBook(id);
    return book && book.kind !== "story" && book.nodes.length > 0 ? [book] : [];
  });
  if (books.length === 0) return [];
  const out: OwnLine[] = [];
  const maxNodes = Math.max(...books.map((b) => b.nodes.length));
  for (let i = 0; i < maxNodes && out.length < MAX_OWN_LINES; i += 1) {
    for (const book of books) {
      if (out.length >= MAX_OWN_LINES) break;
      const node = book.nodes[i];
      if (!node) continue;
      const title = book.title.trim().slice(0, 200);
      const passage = clipPassage(node.verbatimPassage);
      if (!title || passage.length < 10 || HTML_RE.test(title) || HTML_RE.test(passage) || HTML_RE.test(node.id)) continue;
      out.push({ id: book.id, node: node.id.slice(0, 120), title, passage });
    }
  }
  return out;
}

/** Fills in page, language and full passage from this browser when an answer came from one of the reader's own books. */
function fillOwnLine(line: BookLine): BookLine {
  if (!OWN_ID_RE.test(line.bookId)) return line;
  const book = readBook(line.bookId);
  if (!book) return line;
  const node = book.nodes.find((n) => n.id === line.nodeId);
  return {
    ...line,
    title: book.title,
    author: book.author ?? "",
    year: book.year ?? "",
    language: book.language,
    idea: node?.title ?? line.idea,
    page: node?.pageNumber ?? book.pages[0]?.page ?? line.page,
    passage: node?.verbatimPassage ?? line.passage,
  };
}

export interface Reply { kind: "against" | "with"; line: BookLine }

export interface AskState {
  phase: "writing" | "listening" | "hearing" | "sent";
  /** What is in the field now. */
  text: string;
  /** What was last sent to the shelf, and what came back. Empty while the page still shows its own example. */
  said: string;
  replies: Reply[];
  at: number;
  /** Lines the reader said missed the point. */
  passed: number[];
  /** No book speaks to it. */
  silent: boolean;
  notice: string | null;
  /** Null until this copy has said whether it has a Sarvam key. */
  live: boolean | null;
  lang: SpeechLang;
}

const EMPTY: AskState = { phase: "writing", text: "", said: "", replies: [], at: 0, passed: [], silent: false, notice: null, live: null, lang: "en-IN" };
const { mic, noWords, silent } = wordsFor("en-IN");
const NO_KEY = "The books cannot answer here, because this copy of Limn has no Sarvam key. You can still read every one of them.";

/** One thing said to the shelf, and what came back. */
export class Asking {
  /** How loud the reader is, 0 to 1. */
  readonly volume = motionValue(0);
  private state = EMPTY;
  private readonly listeners = new Set<() => void>();
  private calls = new AbortController();
  private capture: VoiceCapture | null = null;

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

  mount = () => {
    void api.health().then(({ live }) => this.set({ live }), () => {});
    return () => {
      const waited = this.state.phase === "sent";
      this.halt();
      this.set({ phase: "writing", ...(waited ? { said: "" } : {}) });
    };
  };

  type = (text: string) => this.set({ text, notice: null });
  setLang = (lang: SpeechLang) => this.set({ lang });

  /** Sends what is in the field, or a belief that was pressed or spoken. The page shows it as said at once, while the shelf is being asked. */
  send = async (given?: string) => {
    const text = (given ?? this.state.text).trim().slice(0, MAX_BELIEF);
    if (!text || this.state.phase === "sent" || this.state.phase === "listening") return;
    if (this.state.live === false) return this.set({ phase: "writing", text, notice: NO_KEY });
    this.halt();
    const { signal } = this.calls;
    const before = this.state;
    this.set({ phase: "sent", text: "", said: text, notice: null, replies: [], at: 0, passed: [], silent: false });
    try {
      const own = ownLinesForHome();
      const { kind, line, others } = await api.answer({ text, ...(own.length > 0 ? { own } : {}) }, signal);
      if (signal.aborted) return;
      if (kind === "silent" || !line) this.set({ phase: "writing", silent: true });
      else this.set({ phase: "writing", replies: [{ kind, line: fillOwnLine(line) }, ...others.map((o) => ({ ...o, line: fillOwnLine(o.line) }))] });
    } catch (error) {
      if (signal.aborted) return;
      const off = error instanceof ApiError && error.code === "NO_KEY";
      // Their words go back into the field, and the page to what it showed before.
      const { said, replies, at, passed, silent } = before;
      this.set({ phase: "writing", text, said, replies, at, passed, silent, notice: off ? NO_KEY : explainError(error), ...(off ? { live: false } : {}) });
    }
  };

  show = (at: number) => this.set({ at });

  /** The next book that also speaks to it, or back to the reader's own words. */
  missed = () => {
    const passed = [...this.state.passed, this.state.at];
    const next = this.state.replies.findIndex((_, i) => !passed.includes(i));
    if (next >= 0) this.set({ passed, at: next });
    else this.set({ text: this.state.said, notice: "No other book on this shelf speaks to that. Try saying it another way." });
  };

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