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
  private rate = 1;
  onTrace: (trace: ProductTrace[]) => void = () => {};
  private held = false;
  private loaded = false;
  private audio: HTMLAudioElement | null = null;
  private clips = new Map<string, Promise<string | null>>();
  /** Lines recorded beforehand, by their address. */
  private recordings = new Map<string, Promise<string | null>>();
  private recordingUrls = new Set<string>();
  private recordingEpoch = 0;
  /** Clips asked for and not here yet. */
  private coming = new Map<string, AbortController>();
  private finish: (() => void) | null = null;
  private failed: (() => void) | null = null;
  private speaking: Promise<void> = Promise.resolve();

  unlock() {
    if (this.audio) return;
    const audio = new Audio(SILENCE);
    this.audio = audio;
    audio.play().catch((error: unknown) => {
      // Refused without a press, so the next press tries again. Being cut short by the first clip is not a refusal.
      if (this.audio === audio && (error as DOMException)?.name === "NotAllowedError") this.audio = null;
    });
  }

  /** How fast it is heard. The clip stays the same, so a change is heard at once, and the voice keeps its pitch. */
  setRate(rate: number) {
    this.rate = rate;
    if (this.audio) this.audio.playbackRate = rate;
  }

  private load(audio: HTMLAudioElement, source: string) {
    // A new source goes back to the default rate, so that is set as well.
    audio.defaultPlaybackRate = this.rate;
    audio.src = source;
    audio.playbackRate = this.rate;
  }

  /** Resolves when nothing is being said. The microphone waits for this in hands-free. */
  whenQuiet(): Promise<void> {
    return this.speaking;
  }

  /** With a recording there is nothing to ask Bulbul for. If the file does not come, the line is spoken live. */
  prepare(text: string, preferred: Lang, voice?: string, recording?: string): Promise<string | null> {
    if (recording && !this.muted) return this.fetched(recording).then((clip) => clip ?? this.prepare(text, preferred, voice));
    if (!this.live || this.muted) return Promise.resolve(null);
    const lang = langOfText(text, preferred);
    const key = `${lang}|${voice ?? ""}|${text}`;
    const known = this.clips.get(key);
    if (known) return known;
    const stopper = new AbortController();
    this.coming.set(key, stopper);
    const clip = api.speak({ text, lang, voice }, stopper.signal).then(
      (r) => {
        this.arrived(key, stopper);
        this.onTrace(r.trace);
        return `data:${r.mime};base64,${r.audioBase64}`;
      },
      () => {
        this.arrived(key, stopper);
        if (this.clips.get(key) === clip) this.clips.delete(key);
        return null;
      },
    );
    this.clips.set(key, clip);
    if (this.clips.size > 24) this.clips.delete(this.clips.keys().next().value as string);
    return clip;
  }

  private fetched(src: string): Promise<string | null> {
    const known = this.recordings.get(src);
    if (known) return known;
    const epoch = this.recordingEpoch;
    const clip = fetch(src)
      .then(async (r) => {
        if (!r.ok) return null;
        const blob = await r.blob();
        if (epoch !== this.recordingEpoch) return null;
        const url = URL.createObjectURL(blob);
        this.recordingUrls.add(url);
        return url;
      })
      .catch(() => null)
      .then((url) => {
        if (!url && this.recordings.get(src) === clip) this.recordings.delete(src);
        return url;
      });
    this.recordings.set(src, clip);
    return clip;
  }

  private arrived(key: string, stopper: AbortController) {
    if (this.coming.get(key) === stopper) this.coming.delete(key);
  }

  /** Nobody will hear the clips still on their way, so Bulbul need not make them. */
  forgetComing() {
    for (const [key, stopper] of this.coming) {
      this.clips.delete(key);
      stopper.abort();
    }
    this.coming.clear();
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
      this.load(audio, source);
      try {
        await audio.play();
        begin();
      } catch {
        if (!over) readSilently();
      }
    });
    return { started, done };
  }

  /** Plays one passage of the book to its end. Without a clip it says so, and never pretends to be reading. */
  read(text: string, preferred: Lang, onStart: () => void, voice?: string, recording?: string): Promise<"ended" | "stopped" | "failed"> {
    this.stop();
    if (!this.audio || (!this.live && !recording) || this.muted) return Promise.resolve("failed");
    const reading = new Promise<"ended" | "stopped" | "failed">((resolve) => {
      let over = false;
      const end = (how: "ended" | "stopped" | "failed") => {
        if (over) return;
        over = true;
        // Another clip may already have taken over.
        if (this.finish === stopped) {
          this.finish = this.failed = null;
          this.loaded = false;
        }
        resolve(how);
      };
      const stopped = () => end("stopped");
      this.finish = stopped;
      this.failed = () => end("failed");
      void this.prepare(text, preferred, voice, recording).then(async (source) => {
        if (over) return;
        const audio = this.audio;
        if (!source || !audio || this.muted) return end("failed");
        audio.onended = () => end("ended");
        audio.onerror = () => end("failed");
        this.load(audio, source);
        this.loaded = true;
        onStart();
        if (this.held) return;
        await audio.play().catch(() => {
          // A pause while it was starting is not a failure.
          if (!this.held) end("failed");
        });
      });
    });
    this.speaking = reading.then(() => {});
    return reading;
  }

  /** Stops where it is and keeps the place. */
  hold(held: boolean) {
    this.held = held;
    if (!this.audio || !this.finish) return;
    if (held) this.audio.pause();
    else if (this.loaded) this.audio.play().catch(() => !this.held && this.failed?.());
  }

  stop() {
    this.held = false;
    this.loaded = false;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
    }
    this.finish?.();
    this.finish = this.failed = null;
  }

  /** Releases object URLs created for pre-recorded clips when a scene leaves the screen. */
  dispose() {
    this.stop();
    this.forgetComing();
    this.recordingEpoch += 1;
    this.recordings.clear();
    for (const url of this.recordingUrls) URL.revokeObjectURL(url);
    this.recordingUrls.clear();
  }
}
