import type { Scene } from "@/lib/types";
import { api } from "../api";
import { holdAudio, MicError, releaseAudio, VoiceCapture } from "../recorder";
import { VoicePlayer } from "../voicePlayer";
import { envelopeOf, FRAME_MS } from "./envelope";

const END_QUIET_MS = 1_100;
/** The breath between two people talking. */
const BREATH_MS = 260;
const WORD_MS = 340;
const HEAR_WAIT_MS = 2_500;

export type MicTrouble = "refused" | "missing" | "unsupported" | "silent";

export interface PlayView {
  index: number;
  /** voice: someone else is speaking. yours: the stage waits for the reader. */
  turn: "voice" | "yours";
  listening: boolean;
  mic: MicTrouble | null;
  /** The voices did not come through, so other people's lines pass at reading pace. */
  voicesOut: boolean;
  /** The reader stopped early, and the same line is open again. */
  again: boolean;
  paused: boolean;
  muted: boolean;
  /** Whose voice the last line had: the one recorded for this scene, or Bulbul where the recording did not come. */
  voice: "recorded" | "bulbul" | null;
}

export interface PlayEvents {
  onChange(view: PlayView): void;
  /** Called as a line begins. Resolves when the stage is ready for it to be spoken. */
  onLine(index: number): Promise<void>;
  /** How loud whoever is speaking is now, 0 to 1. */
  onLevel(level: number): void;
  /** How much of the line the reader's voice has covered, 0 to 1. Judged by time, never by words. */
  onSpoken(share: number): void;
  onEnd(): void;
}

const words = (text: string) => text.split(/\s+/).length;
export const readingMs = (text: string) => Math.max(1_500, words(text) * 420);

/** Did they say about half of it? Loose on purpose: it only decides whether to keep listening once more. */
function mostlySaid(heard: string, line: string): boolean {
  const plain = (s: string) => s.toLowerCase().normalize("NFC").match(/[\p{L}\p{M}]+/gu) ?? [];
  return plain(heard).length >= plain(line).length * 0.5;
}

/** Runs a scene line by line: Bulbul for the others, the microphone or a tap for the reader. */
export class Play {
  private view: PlayView = { index: 0, turn: "voice", listening: false, mic: null, voicesOut: false, again: false, paused: false, muted: false, voice: null };
  private readonly player = new VoicePlayer();
  private mine: ReadonlySet<string> = new Set();
  /** Every line gets a new number. Anything that wakes up under an old one stops there. */
  private run = 0;
  private capture: VoiceCapture | null = null;
  private holdingAudio = false;
  private pump = 0;
  private wake: (() => void) | null = null;
  /** The line is done and the next one is on its way. A second tap must not start that breath again. */
  private passing = false;

  constructor(private readonly scene: Scene, private readonly events: PlayEvents) {}

  /** Must be called from a press: it unlocks sound, and asks for the microphone once. */
  async begin(mine: ReadonlySet<string>, opened: Promise<void>) {
    this.mine = mine;
    this.acquireAudio();
    this.player.unlock();
    const run = ++this.run;
    this.halt();
    this.set({ index: 0, turn: "voice", listening: false, again: false, paused: false });
    const live = api.health().then((h) => h.live, () => false);
    const asked = this.view.mic === null || this.view.mic === "silent" ? askForMic() : Promise.resolve(this.view.mic);
    this.player.live = await live;
    void this.prepare(0);
    const [mic] = await Promise.all([asked, opened]);
    if (run !== this.run) return;
    this.set({ mic });
    void this.go(0);
  }

  recast(mine: ReadonlySet<string>) {
    this.mine = mine;
    this.acquireAudio();
    this.set({ paused: false });
    void this.go(this.view.index);
  }

  back() {
    this.set({ paused: false });
    void this.go(Math.max(0, this.view.index - 1));
  }

  pause(paused: boolean) {
    if (paused === this.view.paused) return;
    this.set({ paused });
    if (this.view.turn === "yours") {
      if (paused) this.halt();
      else void this.go(this.view.index);
    } else this.player.hold(paused);
  }

  mute(muted: boolean) {
    this.player.muted = muted;
    this.set({ muted });
    if (this.view.turn === "voice" && !this.view.paused) void this.go(this.view.index);
  }

  /** The tap that always works: the line counts as said. */
  said() {
    if (this.view.turn !== "yours" || this.view.paused || this.passing) return;
    void this.next(this.run);
  }

  /** For anyone who cannot or would rather not talk: the character's own voice says the line. */
  sayForMe() {
    if (this.view.turn !== "yours" || this.view.paused || this.passing) return;
    const run = ++this.run;
    this.halt();
    this.set({ turn: "voice", again: false });
    void this.speak(run);
  }

  listenAgain() {
    this.acquireAudio();
    this.set({ mic: null });
    void this.go(this.view.index);
  }

  stop() {
    this.run++;
    this.halt();
    this.dropAudio();
    this.player.dispose();
  }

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

  private set(change: Partial<PlayView>) {
    this.view = { ...this.view, ...change };
    this.events.onChange(this.view);
  }

  private halt() {
    clearInterval(this.pump);
    this.capture?.cancel();
    this.capture = null;
    this.player.stop();
    this.wake?.();
    this.wake = null;
    this.events.onLevel(0);
    if (this.view.listening) this.set({ listening: false });
  }

  private voiceOf(who: string): string {
    return this.scene.cast.find((role) => role.id === who)?.voice ?? this.scene.narrator.voice;
  }

  /** Fetches the next two lines that will be spoken, so there is no gap before them. */
  private prepare(from: number) {
    const ahead = this.scene.lines.slice(from).filter((line) => !this.mine.has(line.who)).slice(0, 3);
    return Promise.all(ahead.map((line) => this.player.prepare(line.text, this.scene.language, this.voiceOf(line.who), line.clip?.src)));
  }

  private async go(index: number) {
    const run = ++this.run;
    this.halt();
    this.passing = false;
    const line = this.scene.lines[index];
    const yours = this.mine.has(line.who);
    this.set({ index, turn: yours ? "yours" : "voice", again: false });
    this.events.onSpoken(0);
    void this.prepare(index);
    await this.events.onLine(index);
    if (run !== this.run) return;
    if (yours) void this.listen(run);
    else void this.speak(run);
  }

  private async next(run: number) {
    if (run !== this.run) return;
    this.run++;
    this.passing = true;
    const mine = this.run;
    if (this.view.turn === "yours") this.events.onSpoken(1);
    this.halt();
    await this.rest(BREATH_MS);
    if (mine !== this.run) return;
    if (this.view.index + 1 < this.scene.lines.length) void this.go(this.view.index + 1);
    else {
      this.dropAudio();
      this.events.onEnd();
    }
  }

  private async speak(run: number) {
    const line = this.scene.lines[this.view.index];
    const voice = this.voiceOf(line.who);
    const source = await this.player.prepare(line.text, this.scene.language, voice, line.clip?.src);
    if (run !== this.run) return;
    const shape = !source ? [] : source.startsWith("blob:") ? [...(line.clip?.levels ?? "")].map((digit) => Number(digit) / 9) : envelopeOf(source);
    const how = await this.player.read(line.text, this.scene.language, () => {
      // read() lets go of a pause, so one pressed while the clip was on its way is put back here.
      if (this.view.paused) this.player.hold(true);
      this.set({ voice: source?.startsWith("blob:") ? "recorded" : "bulbul" });
      let at = 0;
      clearInterval(this.pump);
      this.pump = window.setInterval(() => {
        this.events.onLevel(this.view.paused ? 0 : (shape[at] ?? 0));
        if (!this.view.paused) at++;
      }, FRAME_MS);
    }, voice, line.clip?.src);
    clearInterval(this.pump);
    if (run !== this.run) return;
    this.events.onLevel(0);
    if (how === "failed") {
      this.set({ voice: null });
      if (!this.view.muted) this.set({ voicesOut: true });
      await this.rest(readingMs(line.text));
    } else if (this.view.voicesOut) this.set({ voicesOut: false });
    void this.next(run);
  }

  private async listen(run: number, again = false) {
    if (this.view.mic !== null) return;
    const line = this.scene.lines[this.view.index].text;
    const whole = words(line) * WORD_MS;
    let [voiced, last] = [0, performance.now()];
    const capture = new VoiceCapture({
      onVolume: (level) => {
        const now = performance.now();
        if (level > 0.11) voiced += now - last;
        last = now;
        this.events.onLevel(Math.min(1, level * 1.5));
        this.events.onSpoken(Math.min(0.96, voiced / whole));
      },
      onPiece: () => {},
      onStop: (clips, reason) => {
        if (run !== this.run) return;
        this.capture = null;
        this.events.onLevel(0);
        if (reason === "silent") return this.set({ listening: false, mic: "silent" });
        void this.heard(run, clips, line, voiced < whole * 0.4 && !again);
      },
    }, false, END_QUIET_MS);
    this.capture = capture;
    try {
      await capture.start();
      if (run === this.run) this.set({ listening: true });
    } catch (error) {
      capture.cancel();
      if (this.capture === capture) this.capture = null;
      if (run === this.run) this.set({ listening: false, mic: error instanceof MicError ? error.kind : "missing" });
    }
  }

  /**
   * A breath in the middle of a line can look like its end. Only then is Saaras asked what was said, and if it was
   * just the start of the line the microphone opens once more. The second time always carries on.
   */
  private async heard(run: number, clips: Blob[], line: string, short: boolean) {
    this.set({ listening: false });
    if (short && clips.length > 0) {
      const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), HEAR_WAIT_MS));
      const said = await Promise.race([api.transcribe(clips[0], this.scene.language).then((r) => r.transcript, () => null), late]);
      if (run !== this.run) return;
      if (said !== null && !mostlySaid(said, line)) {
        this.set({ again: true });
        return void this.listen(run, true);
      }
    }
    void this.next(run);
  }

  /** Waits, holding still while the scene is paused. */
  private rest(ms: number): Promise<void> {
    return new Promise((resolve) => {
      let left = ms;
      const tick = window.setInterval(() => {
        if (!this.view.paused) left -= 50;
        if (left <= 0) done();
      }, 50);
      const done = () => {
        clearInterval(tick);
        resolve();
      };
      this.wake = done;
    });
  }
}

/** Asked once, on the press that begins the scene, so the question does not land in the middle of the story. */
async function askForMic(): Promise<MicTrouble | null> {
  if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return null;
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    return name === "NotFoundError" || name === "OverconstrainedError" ? "missing" : "refused";
  }
}
