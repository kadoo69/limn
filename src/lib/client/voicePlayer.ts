import type { Lang, ProductTrace } from "@/lib/types";
import { api } from "./api";
import { langOfText } from "./levels";

const SILENCE = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
const SECONDS_PER_WORD = 0.35;
/** Past this the words are shown at reading pace instead of holding the reader up. */
const CLIP_WAIT_MS = 3_500;

export interface Spoken { started: Promise<void>; done: Promise<void> }

function readingMs(text: string): number {
  return Math.max(1_200, text.split(/\s+/).length * SECONDS_PER_WORD * 1_000);
}

/** Plays Bulbul clips through one audio element, which Safari requires to be unlocked by a press. */
export class VoicePlayer {
  live = false;
  muted = false;
  onTrace: (trace: ProductTrace[]) => void = () => {};
  private audio: HTMLAudioElement | null = null;
  private clips = new Map<string, Promise<string | null>>();
  private finish: (() => void) | null = null;
  private speaking: Promise<void> = Promise.resolve();

  unlock() {
    if (this.audio) return;
    const audio = new Audio(SILENCE);
    this.audio = audio;
    audio.play().catch(() => {
      // Refused without a press. The next press tries again.
      if (this.audio === audio && audio.src === SILENCE) this.audio = null;
    });
  }

  /** Resolves when nothing is being said. The microphone waits for this in hands-free. */
  whenQuiet(): Promise<void> {
    return this.speaking;
  }

  prepare(text: string, preferred: Lang): Promise<string | null> {
    if (!this.live || this.muted) return Promise.resolve(null);
    const known = this.clips.get(text);
    if (known) return known;
    const clip = api.speak({ text, lang: langOfText(text, preferred) }).then(
      (r) => {
        this.onTrace(r.trace);
        return `data:${r.mime};base64,${r.audioBase64}`;
      },
      () => {
        this.clips.delete(text);
        return null;
      },
    );
    this.clips.set(text, clip);
    if (this.clips.size > 24) this.clips.delete(this.clips.keys().next().value as string);
    return clip;
  }

  say(text: string, preferred: Lang): Spoken {
    this.stop();
    let begin = () => {};
    let end = () => {};
    const started = new Promise<void>((resolve) => (begin = resolve));
    const done = new Promise<void>((resolve) => (end = resolve));
    this.speaking = done;
    let over = false;
    const finish = () => {
      over = true;
      begin();
      end();
    };
    this.finish = finish;
    const readSilently = () => {
      begin();
      setTimeout(finish, readingMs(text));
    };

    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), CLIP_WAIT_MS));
    void Promise.race([this.prepare(text, preferred), late]).then(async (source) => {
      if (over) return;
      const audio = this.audio;
      if (!source || !audio || this.muted) return readSilently();
      audio.onended = finish;
      audio.onerror = finish;
      audio.src = source;
      try {
        await audio.play();
        begin();
      } catch {
        if (!over) readSilently();
      }
    });
    return { started, done };
  }

  stop() {
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
    }
    this.finish?.();
    this.finish = null;
  }
}
