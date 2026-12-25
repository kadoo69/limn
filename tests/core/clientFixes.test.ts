import { afterEach, describe, expect, it, vi } from "vitest";
import type { Work } from "@/lib/client/addChapter";
import type { BookGraph, Topic } from "@/lib/types";
import { createSampleGraph } from "./fixture";

vi.mock("motion", () => ({
  animate: () => ({ stop: () => {}, finished: Promise.resolve() }),
  motionValue: (initial: number) => {
    let value = initial;
    return {
      get: () => value,
      set: (next: number) => { value = next; },
      jump: (next: number) => { value = next; },
      stop: () => {},
      getVelocity: () => 0,
    };
  },
  styleEffect: () => () => {},
  transformValue: (fn: () => number) => ({ get: fn }),
}));

type FakePdfDoc = {
  numPages: number;
  getMetadata: () => Promise<{ info: { Title?: string } }>;
  getPage: (n: number) => Promise<{
    getViewport: () => { width: number; height: number };
    getTextContent: () => Promise<{ items: { str: string }[] }>;
    render: () => { promise: Promise<void> };
    cleanup: () => void;
  }>;
  getOutline: () => Promise<{ title: string; dest: unknown; items: unknown[] }[]>;
  getDestination: (dest: string) => Promise<unknown>;
  getPageIndex: (ref: { num: number; gen: number }) => Promise<number>;
};

let nextPdfDoc: FakePdfDoc | null = null;

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: { workerPort: null as unknown },
  VerbosityLevel: { ERRORS: 0 },
  getDocument: () => ({
    promise: Promise.resolve(nextPdfDoc),
    destroy: () => Promise.resolve(),
  }),
}));

function fakeIdb() {
  const rows = new Map<string, { id: string; at: number; value: unknown }>();
  const bound = (lower: string, upper: string) => ({ lower, upper });
  const matches = (key: string, query: unknown): boolean => {
    if (query === undefined) return true;
    if (typeof query === "string") return key === query;
    if (typeof query === "object" && query !== null && "lower" in query && "upper" in query) {
      const range = query as { lower: string; upper: string };
      return key >= range.lower && key <= range.upper;
    }
    return false;
  };
  const indexedDB = {
    open: () => {
      const req: { result?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void; onerror?: () => void } = {};
      queueMicrotask(() => {
        req.result = {
          close: () => {},
          createObjectStore: () => {},
          transaction: () => {
            const tx: {
              oncomplete?: () => void;
              onerror?: () => void;
              onabort?: () => void;
              objectStore: () => Record<string, unknown>;
            } = {
              objectStore: () => ({
                put: (item: { id: string; at: number; value: unknown }) => {
                  rows.set(item.id, item);
                  return {};
                },
                delete: (query: unknown) => {
                  for (const key of [...rows.keys()]) if (matches(key, query)) rows.delete(key);
                  return {};
                },
                get: (key: string) => ({ result: rows.get(key) }),
                openCursor: () => ({ result: null }),
                getAll: (query?: unknown) => {
                  const res = [...rows.entries()].filter(([k]) => matches(k, query)).map(([, v]) => v);
                  const getReq: { result: unknown; onsuccess?: () => void } = { result: res };
                  queueMicrotask(() => getReq.onsuccess?.());
                  return getReq;
                },
              }),
            };
            queueMicrotask(() => queueMicrotask(() => tx.oncomplete?.()));
            return tx;
          },
        };
        req.onsuccess?.();
      });
      return req;
    },
  };
  return { rows, indexedDB, IDBKeyRange: { bound } };
}

function twoTopicUploadedBook(): BookGraph {
  const base = createSampleGraph();
  const topics: Topic[] = [
    {
      id: "t_mechanism",
      title: "How habit reshapes nerve pathways",
      question: "How do repeated impulses reshape nervous pathways?",
      fromBook: true,
      page: 1,
      nodeIds: ["n_plasticity", "n_pathways"],
    },
    {
      id: "t_effects",
      title: "Effects of habit on effort and society",
      question: "What does habit change for fatigue, attention, and society?",
      fromBook: false,
      page: 2,
      nodeIds: ["n_automaticity", "n_attention", "n_flywheel"],
    },
  ];
  return { ...base, id: "own-test", sourceType: "text", topics };
}

afterEach(() => {
  nextPdfDoc = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("client fixes", () => {
  it("releases mic tracks on recorder failure, handles onerror, and drops cancelled stops", async () => {
    const { VoiceCapture } = await import("@/lib/client/recorder");

    const makeTrack = () => ({ stop: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const makeCtx = () => {
      const ctx = {
        state: "running",
        resume: vi.fn(async () => {}),
        close: vi.fn(async () => {
          ctx.state = "closed";
        }),
        createAnalyser: () => ({ fftSize: 1024, getFloatTimeDomainData: () => {}, disconnect: () => {} }),
        createMediaStreamSource: () => ({ connect: () => {}, disconnect: () => {} }),
      };
      return ctx;
    };

    // 1. Setup error after getUserMedia stops the track and closes the AudioContext.
    const t1 = makeTrack();
    const ctx1 = makeCtx();
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [t1] })) } });
    vi.stubGlobal("AudioContext", class { constructor() { return ctx1; } });
    class FailingRecorder {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        throw new Error("codec failed");
      }
      stop() {}
    }
    vi.stubGlobal("MediaRecorder", FailingRecorder);

    const onStopFail = vi.fn();
    const failing = new VoiceCapture({ onVolume: () => {}, onPiece: () => {}, onStop: onStopFail }, false);
    await expect(failing.start()).rejects.toThrow("codec failed");
    expect(t1.stop).toHaveBeenCalledTimes(1);
    expect(ctx1.close).toHaveBeenCalledTimes(1);

    // 2. cancel() during an async stop() suppresses onStop and releases tracks.
    const t2 = makeTrack();
    const ctx2 = makeCtx();
    const instances: DeferredRecorder[] = [];
    class DeferredRecorder {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        instances.push(this);
      }
      start() {
        this.state = "recording";
      }
      stop() {
        this.ondataavailable?.({ data: new Blob(["voice"], { type: "audio/webm" }) });
      }
    }
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [t2] })) } });
    vi.stubGlobal("AudioContext", class { constructor() { return ctx2; } });
    vi.stubGlobal("MediaRecorder", DeferredRecorder);

    const onStopCancelled = vi.fn();
    const cancelled = new VoiceCapture({ onVolume: () => {}, onPiece: () => {}, onStop: onStopCancelled }, false);
    await cancelled.start();
    const stopping = cancelled.stop("button");
    cancelled.cancel();
    expect(t2.stop).toHaveBeenCalledTimes(1);
    instances[0]?.onstop?.();
    await stopping;
    expect(onStopCancelled).not.toHaveBeenCalled();

    // 3. onerror during stop() settles cleanly instead of hanging and releases tracks.
    const t3 = makeTrack();
    const ctx3 = makeCtx();
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [t3] })) } });
    vi.stubGlobal("AudioContext", class { constructor() { return ctx3; } });
    const onStopErr = vi.fn();
    const errored = new VoiceCapture({ onVolume: () => {}, onPiece: () => {}, onStop: onStopErr }, false);
    await errored.start();
    const stoppingErr = errored.stop("button");
    instances[1]?.onerror?.();
    await stoppingErr;
    expect(t3.stop).toHaveBeenCalledTimes(1);
    expect(onStopErr).toHaveBeenCalledTimes(1);
  });

  it("rejects cutPages when the worker crashes and keeps shared face(1) queued across PageStrip skip()", async () => {
    // 1. Worker error rejects cutPages instead of falling back onto the terminated worker.
    class CrashingWorker extends EventTarget {
      terminated = false;
      postMessage() {
        if (this.terminated) return;
        queueMicrotask(() => this.dispatchEvent(new Event("error")));
      }
      terminate() {
        this.terminated = true;
      }
    }
    vi.stubGlobal("Worker", CrashingWorker);

    const { cutPages } = await import("@/lib/client/pdf/cut");
    const photo = vi.fn(async () => new Blob(["p"], { type: "image/jpeg" }));
    const stubBook = {
      pages: 2, title: "T", language: null, contents: [], shape: 1.4,
      face: async () => new Blob(), skip: () => {}, photo, close: () => {},
    };
    await expect(
      cutPages(new File([new Uint8Array([1, 2])], "bad.pdf"), stubBook, [{ at: 1, number: 1 }], new AbortController().signal),
    ).rejects.toThrow("The cutting stopped");
    expect(photo).not.toHaveBeenCalled();

    // 2. Skipping a page with another subscriber keeps its queued face() job alive.
    const resolvers = new Map<number, () => void>();
    const rendered: number[] = [];
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(["face"], { type: "image/jpeg" })),
      }),
    });
    nextPdfDoc = {
      numPages: 6,
      getMetadata: async () => ({ info: { Title: "Book" } }),
      getOutline: async () => [],
      getDestination: async () => null,
      getPageIndex: async () => 0,
      getPage: async (n) => ({
        getViewport: () => ({ width: 200, height: 300 }),
        getTextContent: async () => ({ items: [] }),
        render: () => {
          rendered.push(n);
          return { promise: new Promise<void>((resolve) => { resolvers.set(n, resolve); }) };
        },
        cleanup: () => {},
      }),
    };

    const { openPdf } = await import("@/lib/client/pdf/open");
    const opened = await openPdf(new File([new Uint8Array([1])], "book.pdf"));
    const p2 = opened.face(2);
    const p3 = opened.face(3);
    const cover = opened.face(1); // SceneTop subscriber
    expect(opened.face(1)).toBe(cover); // PageStrip subscriber
    opened.skip(1); // PageStrip unmounts while SceneTop still waits
    opened.face(4);
    opened.skip(4); // Sole subscriber unmounts

    await vi.waitFor(() => expect(resolvers.has(2) && resolvers.has(3)).toBe(true));
    resolvers.get(2)?.();
    resolvers.get(3)?.();
    await Promise.all([p2, p3]);
    await vi.waitFor(() => expect(resolvers.has(1)).toBe(true));
    resolvers.get(1)?.();
    expect((await cover).size).toBeGreaterThan(0);
    expect(rendered).not.toContain(4);
  });

  it("revokes recording URLs, avoids stale hold(false) replay, and caps photo object URLs at MAX_PAGES", async () => {
    const { VoicePlayer } = await import("@/lib/client/voicePlayer");

    const audios: FakeAudio[] = [];
    class FakeAudio {
      src: string;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = vi.fn(async () => {});
      pause = vi.fn();
      constructor(src = "") {
        this.src = src;
        audios.push(this);
      }
    }
    vi.stubGlobal("Audio", FakeAudio);

    let urlSeq = 0;
    const created: string[] = [];
    const revoked: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      const next = `blob:test-${++urlSeq}`;
      created.push(next);
      return next;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => {
      revoked.push(url);
    });

    let recordingCalls = 0;
    const speakResolvers: ((res: Response) => void)[] = [];
    let speakCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith(".mp3")) {
        recordingCalls += 1;
        if (recordingCalls === 1) return new Response(null, { status: 500 });
        return new Response(new Blob(["mp3"]), { status: 200 });
      }
      speakCalls += 1;
      if (speakCalls === 1) {
        return new Response(JSON.stringify({ audioBase64: "QQ==", mime: "audio/wav", trace: [] }), { status: 200 });
      }
      return new Promise<Response>((resolve) => {
        speakResolvers.push(resolve);
      });
    }));

    const player = new VoicePlayer();
    player.unlock();
    // Failed recording fetch is not cached; second try succeeds and dispose() revokes its blob URL.
    expect(await player.prepare("Line", "en-IN", undefined, "/voices/s/01.mp3")).toBeNull();
    const recUrl = await player.prepare("Line", "en-IN", undefined, "/voices/s/01.mp3");
    expect(recUrl).toBe("blob:test-1");
    player.dispose();
    expect(revoked).toEqual(["blob:test-1"]);

    // Resume while next sentence is still fetching must not replay the previous sentence.
    player.live = true;
    const first = player.read("First sentence.", "en-IN", () => {});
    await vi.waitFor(() => expect(audios[0]?.play).toHaveBeenCalledTimes(2)); // unlock + first clip
    audios[0]?.onended?.();
    await first;

    const second = player.read("Second sentence.", "en-IN", () => {});
    player.hold(true);
    player.hold(false);
    expect(audios[0]?.play).toHaveBeenCalledTimes(2);
    speakResolvers[0]?.(new Response(JSON.stringify({ audioBase64: "Qg==", mime: "audio/wav", trace: [] }), { status: 200 }));
    await vi.waitFor(() => expect(audios[0]?.play).toHaveBeenCalledTimes(3));
    audios[0]?.onended?.();
    await second;

    // Dropping >60 photos never creates or leaks excess object URLs.
    vi.stubGlobal("createImageBitmap", async () => ({ width: 100, height: 100, close: () => {} }));
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: () => {} }),
        toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(["img"], { type: "image/jpeg" })),
      }),
    });
    const { desk } = await import("@/lib/client/addChapter");
    desk.clear();
    const beforeUrls = created.length;
    const files = Array.from({ length: 63 }, (_, i) => new File(["x"], `p${i + 1}.jpg`, { type: "image/jpeg" }));
    await desk.open(files);
    expect(created.length - beforeUrls).toBe(60);
    expect(desk.getState().problem).toContain("60");
    desk.clear();
  });

  it("handles direct commands locally, aborts turn when act matches, and trims turn/ask to the active topic", async () => {
    vi.stubGlobal("window", {
      scrollTo: () => {},
      matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
      setTimeout,
      clearTimeout,
    });
    vi.stubGlobal("document", {
      querySelector: () => null,
      querySelectorAll: () => [],
      documentElement: { setAttribute: () => {}, removeAttribute: () => {} },
    });
    class FakeAudio {
      src: string;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = vi.fn(async () => {});
      pause = vi.fn();
      constructor(src = "") {
        this.src = src;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);

    const calls: { url: string; body: Record<string, unknown>; signal?: AbortSignal | null }[] = [];
    let actReply: Record<string, unknown> = { act: null, probability: 0, trace: [] };
    let holdTurn = false;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};
      calls.push({ url, body, signal: init?.signal });
      if (url === "/api/act") {
        return Promise.resolve(new Response(JSON.stringify(actReply), { status: 200 }));
      }
      if (url === "/api/translate") {
        return Promise.resolve(new Response(JSON.stringify({ text: "अनुवाद", trace: [] }), { status: 200 }));
      }
      if (url === "/api/turn") {
        if (holdTurn) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
          });
        }
        const session = body.session as Record<string, unknown>;
        return Promise.resolve(new Response(JSON.stringify({
          session: { ...session, turn: 1, topicTurns: 1, currentAction: "next_bottleneck", currentNodeId: "n_pathways" },
          scored: [], cheatBlocked: false, command: null, levelChanges: [], unlocked: [],
          next: { action: "next_bottleneck", nodeId: "n_pathways", bottleneck: null }, trace: [],
        }), { status: 200 }));
      }
      if (url === "/api/ask") {
        return Promise.resolve(new Response(JSON.stringify({
          script: { commands: [{ op: "say", text: "What happens next?" }], rejected: [], author: "planner" },
          trace: [],
        }), { status: 200 }));
      }
      return Promise.resolve(new Response("{}", { status: 200 }));
    }));

    const { Reader } = await import("@/lib/client/reader");
    const book = twoTopicUploadedBook();
    const reader = new Reader(book);
    reader.dispatch({ type: "health", live: true });
    reader.ask("t_mechanism");
    await vi.waitFor(() => expect(reader.getState().busy).toBe("idle"));

    // 1. Direct command runs locally without touching the network.
    await reader.send("open page 2", "typed");
    expect(calls).toHaveLength(0);
    expect(reader.getState().openPage).toBe(2);

    const refNodes = (call: { body: Record<string, unknown> } | undefined) =>
      (call?.body.ref as { book: BookGraph } | undefined)?.book.nodes;

    // 2. When /api/act matches, speculative /api/turn is aborted; /api/act keeps full book while /api/turn is topic-scoped.
    actReply = { act: { op: "read_in", lang: "hi-IN" }, probability: 0.95, trace: [] };
    holdTurn = true;
    await reader.send("read this in Hindi", "typed");
    const actCall = calls.find((c) => c.url === "/api/act");
    const abortedTurn = calls.find((c) => c.url === "/api/turn");
    expect(refNodes(actCall)).toHaveLength(5);
    expect(refNodes(abortedTurn)?.map((n) => n.id)).toEqual(["n_plasticity", "n_pathways"]);
    expect(abortedTurn?.signal?.aborted).toBe(true);

    // 3. Real answers send topic-scoped refs to both /api/turn and /api/ask.
    calls.length = 0;
    actReply = { act: null, probability: 0, trace: [] };
    holdTurn = false;
    await reader.send("Tissue yields slowly to repeated signals", "typed");
    const turnCall = calls.find((c) => c.url === "/api/turn");
    const askCall = calls.find((c) => c.url === "/api/ask");
    expect(refNodes(turnCall)?.map((n) => n.id)).toEqual(["n_plasticity", "n_pathways"]);
    expect(refNodes(askCall)?.map((n) => n.id)).toEqual(["n_plasticity", "n_pathways"]);
    reader.pen.clear();
  });

  it("resolves PDF headings concurrently and keeps both separate-part drafts and legacy inline drafts readable", async () => {
    // 1. Outline destinations resolve concurrently while keeping order.
    class StubWorker {}
    vi.stubGlobal("Worker", StubWorker);
    let inFlight = 0;
    let maxInFlight = 0;
    const rawOutline = Array.from({ length: 12 }, (_, i) => ({
      title: `Chapter ${i + 1}`,
      dest: `d-${i}`,
      items: [],
    }));
    nextPdfDoc = {
      numPages: 24,
      getMetadata: async () => ({ info: { Title: "Textbook" } }),
      getOutline: async () => rawOutline,
      getDestination: async (dest) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 0));
        inFlight -= 1;
        const idx = Number(dest.slice(2));
        return [idx * 2, { name: "XYZ" }, 0, 300];
      },
      getPageIndex: async () => 0,
      getPage: async () => ({
        getViewport: () => ({ width: 200, height: 300 }),
        getTextContent: async () => ({ items: [{ str: "English text ".repeat(10) }] }),
        render: () => ({ promise: Promise.resolve() }),
        cleanup: () => {},
      }),
    };
    const { openPdf } = await import("@/lib/client/pdf/open");
    const opened = await openPdf(new File([new Uint8Array([1])], "textbook.pdf"));
    expect(maxInFlight).toBeGreaterThan(1);
    expect(opened.contents.map((c) => c.title)).toEqual(rawOutline.map((h) => h.title));

    // 2. Old drafts with inline part.file remain readable, and new drafts store part blobs separately and drop them cleanly.
    const idb = fakeIdb();
    const sessionMap = new Map<string, string>();
    vi.stubGlobal("indexedDB", idb.indexedDB);
    vi.stubGlobal("IDBKeyRange", idb.IDBKeyRange);
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => sessionMap.get(k) ?? null,
      setItem: (k: string, v: string) => { sessionMap.set(k, v); },
      removeItem: (k: string) => { sessionMap.delete(k); },
    });

    const { keepDraft, keepDraftParts, readDraftParts, dropDraftPart } = await import("@/lib/client/storage");
    const { desk } = await import("@/lib/client/addChapter");
    desk.clear();

    const makeWork = (parts: Work["parts"]): Work => ({
      title: "Draft", language: "en-IN", sourceType: "pdf", note: null, numbers: [1, 2],
      read: {}, parts, phase: "trouble", mapping: null, readMs: 0, mapMs: 0,
      trace: [], trouble: { heading: "Stopped", words: "Try again", fix: "pages" }, book: null, cover: [],
    });

    // Legacy inline draft (no :part: entries) still resumes with its unread Blob intact.
    sessionMap.set("deepread:adding", "old-1");
    idb.rows.set("old-1", {
      id: "old-1",
      at: Date.now(),
      value: makeWork([
        { id: "p-wait", at: [1], file: new Blob(["pdf-part"], { type: "application/pdf" }), state: "waiting", jobId: null, done: 0, why: null },
        { id: "p-read", at: [2], file: new Blob(["done-part"], { type: "application/pdf" }), state: "read", jobId: "j1", done: 1, why: null },
      ]),
    });
    await desk.resume();
    expect(desk.getState().work?.parts[0]?.file.size).toBe(8);
    expect(desk.getState().work?.parts[1]?.file.size).toBe(0);
    expect((await readDraftParts("old-1")).get("p-wait")?.size).toBe(8);
    desk.clear();
    await readDraftParts("old-1");
    expect(idb.rows.size).toBe(0);

    // New draft stores part blobs under :part: keys once and drops them when read or cleared.
    const bigBlob = new Blob(["new-part-bytes"], { type: "application/pdf" });
    await keepDraftParts("new-1", [{ id: "p1", file: bigBlob }]);
    await keepDraft("new-1", makeWork([
      { id: "p1", at: [1], file: new Blob(), state: "waiting", jobId: null, done: 0, why: null },
    ]));
    expect((idb.rows.get("new-1")?.value as Work).parts[0]?.file.size).toBe(0);
    expect(idb.rows.has("new-1:part:p1")).toBe(true);
    await desk.resume();
    expect(desk.getState().work?.parts[0]?.file.size).toBe(bigBlob.size);
    await dropDraftPart("new-1", "p1");
    expect(idb.rows.has("new-1:part:p1")).toBe(false);
    desk.clear();
    await readDraftParts("new-1");
    expect(idb.rows.size).toBe(0);
  });
});
