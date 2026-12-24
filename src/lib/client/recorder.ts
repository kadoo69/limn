const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const TICK_MS = 50;
const PIECE_MIN_MS = 3_500;
const PIECE_MAX_MS = 6_000;
const CLIP_SOFT_MS = 20_000;
const CLIP_MAX_MS = 27_000;
const TALK_MAX_MS = 120_000;
const CUT_QUIET_MS = 160;
const END_QUIET_MS = 3_000;
const NO_SPEECH_MS = 10_000;

export type StopReason = "pause" | "button" | "limit" | "silent";

export interface CaptureEvents {
  onVolume(level: number): void;
  /** A short piece, sent while the reader is still talking. */
  onPiece(audio: Blob): void;
  /** The whole answer as one clip, or several when it ran past 27 seconds. */
  onStop(clips: Blob[], reason: StopReason): void;
}

export class MicError extends Error {
  constructor(readonly kind: "refused" | "missing" | "unsupported") {
    super(kind);
  }
}

/** One recorder run. Each run is a complete file, because later chunks of a stream have no header. */
class Take {
  heard = false;
  private readonly startedAt = performance.now();
  private readonly chunks: Blob[] = [];
  private readonly recorder: MediaRecorder;

  constructor(stream: MediaStream, type: string | undefined) {
    this.recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start();
  }

  get age() {
    return performance.now() - this.startedAt;
  }

  finish(): Promise<Blob> {
    return new Promise((resolve) => {
      const done = () => resolve(new Blob(this.chunks, { type: this.recorder.mimeType || "audio/webm" }));
      if (this.recorder.state === "inactive") return done();
      this.recorder.onstop = done;
      this.recorder.stop();
    });
  }
}

export class VoiceCapture {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private timer = 0;
  private piece: Take | null = null;
  private clip: Take | null = null;
  private clips: Promise<Blob>[] = [];
  private type: string | undefined;
  private ended = false;

  /** endQuietMs: how long a silence ends the answer. Someone acting a line needs far less than someone thinking. */
  constructor(private readonly events: CaptureEvents, private readonly withPieces: boolean, private readonly endQuietMs = END_QUIET_MS) {}

  /** Must be called from a press: Safari only opens the microphone and the audio context there. */
  async start(): Promise<void> {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
    this.context = new AudioContext();
    void this.context.resume();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      void this.context.close();
      const name = error instanceof DOMException ? error.name : "";
      throw new MicError(name === "NotFoundError" || name === "OverconstrainedError" ? "missing" : "refused");
    }
    if (this.ended) return this.release();
    this.type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    this.clip = new Take(this.stream, this.type);
    if (this.withPieces) this.piece = new Take(this.stream, this.type);
    this.listen(this.stream, this.context);
  }

  private listen(stream: MediaStream, context: AudioContext) {
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const startedAt = performance.now();
    let floor = 0.01;
    let quietSince = startedAt;
    let heard = false;

    this.timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);
      // The room's own noise: falls fast, rises slowly, so speech does not raise it.
      floor = rms < floor ? floor * 0.8 + rms * 0.2 : Math.min(0.03, floor * 1.002);
      const now = performance.now();
      this.events.onVolume(Math.min(1, rms * 9));
      if (rms > Math.max(0.012, floor * 2.6)) {
        quietSince = now;
        heard = true;
        if (this.piece) this.piece.heard = true;
      }
      const quiet = now - quietSince;
      const talked = now - startedAt;

      if (heard && quiet >= this.endQuietMs) return void this.stop("pause");
      if (!heard && talked >= NO_SPEECH_MS) return void this.stop("silent");
      if (talked >= TALK_MAX_MS) return void this.stop("limit");

      if (this.piece && (this.piece.age >= PIECE_MAX_MS || (this.piece.age >= PIECE_MIN_MS && quiet >= CUT_QUIET_MS))) {
        const finished = this.piece;
        this.piece = new Take(stream, this.type);
        void finished.finish().then((audio) => {
          if (finished.heard && !this.ended) this.events.onPiece(audio);
        });
      }
      if (this.clip && (this.clip.age >= CLIP_MAX_MS || (this.clip.age >= CLIP_SOFT_MS && quiet >= CUT_QUIET_MS))) {
        const finished = this.clip;
        this.clip = new Take(stream, this.type);
        this.clips.push(finished.finish());
      }
    }, TICK_MS);
  }

  async stop(reason: StopReason = "button"): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    if (this.clip) this.clips.push(this.clip.finish());
    void this.piece?.finish();
    const clips = await Promise.all(this.clips);
    this.release();
    this.events.onStop(clips.filter((c) => c.size > 0), reason);
  }

  cancel() {
    this.ended = true;
    clearInterval(this.timer);
    void this.clip?.finish();
    void this.piece?.finish();
    this.release();
  }

  private release() {
    this.stream?.getTracks().forEach((track) => track.stop());
    if (this.context && this.context.state !== "closed") void this.context.close();
    this.stream = null;
    this.context = null;
  }
}
