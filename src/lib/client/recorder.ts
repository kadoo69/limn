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

let sharedContext: AudioContext | null = null;
let sharedUsers = 0;

/** Creates or resumes one shared AudioContext inside a user gesture so Safari allows mic metering later. */
export function unlockAudio(): void {
  if (typeof AudioContext === "undefined") return;
  if (!sharedContext || sharedContext.state === "closed") sharedContext = new AudioContext();
  if (sharedContext.state === "suspended") void sharedContext.resume().catch(() => {});
}

/** Keeps the shared AudioContext open for the lifetime of a scene or hands-free session. */
export function holdAudio(): void {
  sharedUsers += 1;
  unlockAudio();
}

/** Releases one hold on the shared AudioContext and closes it once nothing needs it. */
export function releaseAudio(): void {
  sharedUsers = Math.max(0, sharedUsers - 1);
  if (sharedUsers === 0 && sharedContext && sharedContext.state !== "closed") {
    const closing = sharedContext;
    sharedContext = null;
    void closing.close().catch(() => {});
  }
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
  private finished: Promise<Blob> | null = null;
  private errored = false;

  constructor(stream: MediaStream, private readonly type: string | undefined, onError?: () => void) {
    this.recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.onerror = () => {
      this.errored = true;
      onError?.();
    };
    this.recorder.start();
  }

  get age() {
    return performance.now() - this.startedAt;
  }

  finish(): Promise<Blob> {
    if (this.finished) return this.finished;
    this.finished = new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(this.chunks, { type: this.recorder.mimeType || this.type || "audio/mp4" }));
      };
      if (this.errored || this.recorder.state === "inactive") return done();
      this.recorder.onstop = done;
      this.recorder.onerror = () => {
        this.errored = true;
        done();
      };
      try {
        this.recorder.stop();
      } catch {
        done();
      }
    });
    return this.finished;
  }
}

export class VoiceCapture {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private holdingAudio = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private piece: Take | null = null;
  private clip: Take | null = null;
  private clips: Promise<Blob>[] = [];
  private type: string | undefined;
  private ended = false;
  private cancelled = false;
  private readonly onTrackEnded = () => {
    if (!this.ended) void this.stop("limit");
  };

  /** endQuietMs: how long a silence ends the answer. Someone acting a line needs far less than someone thinking. */
  constructor(private readonly events: CaptureEvents, private readonly withPieces: boolean, private readonly endQuietMs = END_QUIET_MS) {}

  /** Must be called from a press: Safari only opens the microphone and the audio context there. */
  async start(): Promise<void> {
    if (this.ended) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
    holdAudio();
    this.holdingAudio = true;
    this.context = sharedContext;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      this.release();
      const name = error instanceof DOMException ? error.name : "";
      throw new MicError(name === "NotFoundError" || name === "OverconstrainedError" ? "missing" : "refused");
    }
    if (this.ended) return this.release();
    try {
      for (const track of this.stream.getTracks()) track.addEventListener?.("ended", this.onTrackEnded);
      this.type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      this.clip = new Take(this.stream, this.type, () => void this.stop("limit"));
      if (this.withPieces) this.piece = this.startPiece(this.stream);
      if (this.context) this.listen(this.stream, this.context);
    } catch (error) {
      // Any setup failure after getUserMedia must stop tracks and recorders right away.
      this.cancel();
      throw error;
    }
  }

  private startPiece(stream: MediaStream): Take {
    const take = new Take(stream, this.type, () => {
      if (this.piece === take) this.piece = null;
    });
    return take;
  }

  private clearTimer() {
    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private listen(stream: MediaStream, context: AudioContext) {
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    this.source = source;
    this.analyser = analyser;
    const samples = new Float32Array(analyser.fftSize);
    const startedAt = performance.now();
    let floor = 0.01;
    let quietSince = startedAt;
    let heard = false;

    this.timer = setInterval(() => {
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
        try {
          this.piece = this.startPiece(stream);
        } catch {
          this.piece = null;
          void finished.finish();
          return void this.stop("limit");
        }
        void finished.finish().then((audio) => {
          if (finished.heard && !this.ended) this.events.onPiece(audio);
        });
      }
      if (this.clip && (this.clip.age >= CLIP_MAX_MS || (this.clip.age >= CLIP_SOFT_MS && quiet >= CUT_QUIET_MS))) {
        const finished = this.clip;
        this.clips.push(finished.finish());
        try {
          this.clip = new Take(stream, this.type, () => void this.stop("limit"));
        } catch {
          this.clip = null;
          return void this.stop("limit");
        }
      }
    }, TICK_MS);
  }

  async stop(reason: StopReason = "button"): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.clearTimer();
    const clip = this.clip;
    const piece = this.piece;
    this.clip = null;
    this.piece = null;
    if (clip) this.clips.push(clip.finish());
    void piece?.finish();
    try {
      const clips = await Promise.all(this.clips);
      if (this.cancelled) return;
      this.release();
      this.events.onStop(clips.filter((c) => c.size > 0), reason);
    } finally {
      this.release();
    }
  }

  cancel() {
    this.ended = true;
    this.cancelled = true;
    this.clearTimer();
    const clip = this.clip;
    const piece = this.piece;
    this.clip = null;
    this.piece = null;
    void clip?.finish();
    void piece?.finish();
    this.release();
  }

  private release() {
    this.stream?.getTracks().forEach((track) => {
      track.removeEventListener?.("ended", this.onTrackEnded);
      track.stop();
    });
    this.source?.disconnect();
    this.analyser?.disconnect();
    this.source = null;
    this.analyser = null;
    if (this.holdingAudio) {
      this.holdingAudio = false;
      releaseAudio();
    }
    this.stream = null;
    this.context = null;
  }
}
