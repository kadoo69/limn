import type {
  ActRequest, ActResponse, AnswerBackRequest, AnswerBackResponse, AskRequest, AskResponse, BookGraph, BookRef, CompileRequest, CompileResponse, ExplainRequest, ExplainResponse,
  FollowRequest, FollowResponse, FurnishRequest, FurnishResponse, HealthResponse, IngestStartResponse, IngestStatusResponse, KnowRequest, KnowResponse, Lang, NoteRequest, NoteResponse, SpeakRequest,
  SpeakResponse, SpeechLang, TranscribeResponse, TranslateRequest, TranslateResponse, TurnRequest, TurnResponse, WordsRequest, WordsResponse,
} from "@/lib/types";
import { findPassage } from "@/lib/verify/grounding";
import { splitSentences } from "@/lib/verify/quotes";
import { aroundPassages } from "./chapter";

export class ApiError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message);
  }
}

/** Plain words for every failure the reader can meet. */
export function explainError(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong on this page. Try that again.";
  if (error.code === "NO_KEY") return "Live scoring is off because this copy has no Sarvam key.";
  // The server words these two better than a guess from here would.
  if ((error.code === "BAD_KEY" || error.code === "NETWORK_ERROR") && error.message) return error.message;
  if (error.status === 402 || /CREDIT|QUOTA/.test(error.code)) {
    return "The Sarvam credit for this demo has run out. Reading, the map and the prepared questions still work.";
  }
  if (error.status === 429) return "That was a lot of requests in a short time. Wait a minute, then try again.";
  if (error.code === "INVALID_MODEL_OUTPUT") return "Sarvam's answer came back in a form Limn could not use. Send your words again.";
  if (error.code === "TIMEOUT") return "Sarvam took too long to answer. Your words are kept, so you can send them again.";
  if (error.code === "OFFLINE") return "The connection dropped. Your words are kept, so you can send them again.";
  if (error.status >= 400 && error.status < 500 && error.message) return error.message;
  return "Sarvam did not answer. Your words are kept, so you can send them again.";
}

async function readError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    return new ApiError(body.error?.code ?? "HTTP", response.status, body.error?.message ?? "");
  } catch {
    return new ApiError("HTTP", response.status, "");
  }
}

async function call<T>(path: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel);
  if (signal?.aborted) cancel();
  try {
    const response = await fetch(path, { ...init, signal: controller.signal });
    if (!response.ok) throw await readError(response);
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (signal?.aborted) throw new ApiError("CANCELLED", 0, "");
    throw new ApiError(timedOut ? "TIMEOUT" : "OFFLINE", 0, "");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

function post<T>(path: string, body: unknown, timeoutMs = 30_000, signal?: AbortSignal): Promise<T> {
  const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  return call<T>(path, init, timeoutMs, signal);
}

const trimmed = new WeakMap<BookGraph, Map<string, BookGraph>>();

/**
 * Samples go by name. An added chapter goes with only the text its ideas stand on, and only one topic's ideas when
 * a topic is open, so a long chapter answers as fast as a short one.
 */
export function refOf(book: BookGraph, topicId?: string | null): BookRef {
  if (book.sourceType === "sample") return { bookId: book.id };
  const known = trimmed.get(book) ?? new Map<string, BookGraph>();
  trimmed.set(book, known);
  const short = known.get(topicId ?? "") ?? aroundPassages(book, topicId);
  known.set(topicId ?? "", short);
  return { book: short };
}

/** The same, with the whole of every page the picked words stand on, because they may be far from every idea. */
export function refWith(book: BookGraph, quote: string): BookRef {
  if (book.sourceType === "sample") return { bookId: book.id };
  const picked = new Set(splitSentences(quote).map((line) => findPassage(line, book.pages)?.page));
  const short = aroundPassages(book);
  return { book: { ...short, pages: short.pages.map((p) => (picked.has(p.page) ? { page: p.page, text: book.pages.find((whole) => whole.page === p.page)?.text ?? p.text } : p)) } };
}

export const api = {
  health: () => call<HealthResponse>("/api/health", {}, 8_000),
  turn: (body: TurnRequest, signal?: AbortSignal) => post<TurnResponse>("/api/turn", body, 30_000, signal),
  ask: (body: AskRequest, signal?: AbortSignal) => post<AskResponse>("/api/ask", body, 25_000, signal),
  follow: (body: FollowRequest, signal?: AbortSignal) => post<FollowResponse>("/api/follow", body, 6_000, signal),
  /** A hint like follow: when it is slow or fails, the words are taken as an answer. */
  act: (body: ActRequest, signal?: AbortSignal) => post<ActResponse>("/api/act", body, 4_000, signal),
  explain: (body: ExplainRequest, signal?: AbortSignal) => post<ExplainResponse>("/api/explain", body, 30_000, signal),
  speak: (body: SpeakRequest, signal?: AbortSignal) => post<SpeakResponse>("/api/speak", body, 15_000, signal),
  /** Something the reader believes. One book on the shelf answers. */
  answer: (body: AnswerBackRequest, signal?: AbortSignal) => post<AnswerBackResponse>("/api/answer", body, 20_000, signal),
  /** What the reader already knows. The whole chapter is marked for them. */
  know: (body: KnowRequest, signal?: AbortSignal) => post<KnowResponse>("/api/know", body, 30_000, signal),
  translate: (body: TranslateRequest, signal?: AbortSignal) => post<TranslateResponse>("/api/translate", body, 25_000, signal),
  /** A friend's note beside a line of a book, turned into the reader's language. */
  note: (body: NoteRequest, signal?: AbortSignal) => post<NoteResponse>("/api/note", body, 25_000, signal),
  compile: (body: CompileRequest, signal?: AbortSignal) => post<CompileResponse>("/api/compile", body, 180_000, signal),
  /** Objects and stairs for the palace of an added chapter. Nobody waits for it. */
  furnish: (body: FurnishRequest, signal?: AbortSignal) => post<FurnishResponse>("/api/furnish", body, 130_000, signal),
  /** Hard words for one part of an added chapter. Nobody waits for it. */
  words: (body: WordsRequest, signal?: AbortSignal) => post<WordsResponse>("/api/words", body, 45_000, signal),

  transcribe(audio: Blob, lang: SpeechLang, signal?: AbortSignal): Promise<TranscribeResponse> {
    const form = new FormData();
    const extension = audio.type.includes("mp4") ? "mp4" : audio.type.includes("ogg") ? "ogg" : "webm";
    form.append("file", audio, `answer.${extension}`);
    form.append("lang", lang);
    return call<TranscribeResponse>("/api/transcribe", { method: "POST", body: form }, 30_000, signal);
  },

  ingestStatus: (jobId: string, signal?: AbortSignal) =>
    call<IngestStatusResponse>(`/api/ingest/status?jobId=${encodeURIComponent(jobId)}`, {}, 20_000, signal),

  /** fetch cannot report upload progress, so this one call uses XMLHttpRequest. */
  ingestStart(file: File, language: Lang, onProgress: (share: number) => void, signal: AbortSignal): Promise<IngestStartResponse> {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file, file.name);
      form.append("language", language);
      request.open("POST", "/api/ingest/start");
      request.timeout = 90_000;
      request.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
      request.onload = () => {
        let body: IngestStartResponse & { error?: { code?: string; message?: string } };
        try {
          body = JSON.parse(request.responseText);
        } catch {
          return reject(new ApiError("HTTP", request.status, ""));
        }
        if (request.status >= 200 && request.status < 300) resolve(body);
        else reject(new ApiError(body.error?.code ?? "HTTP", request.status, body.error?.message ?? ""));
      };
      request.onerror = () => reject(new ApiError("OFFLINE", 0, ""));
      request.ontimeout = () => reject(new ApiError("TIMEOUT", 0, ""));
      request.onabort = () => reject(new ApiError("CANCELLED", 0, ""));
      signal.addEventListener("abort", () => request.abort(), { once: true });
      request.send(form);
    });
  },
};
