import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { BookGraph, SessionState } from "@/lib/types";

const mockedBook: BookGraph = {
  id: "habit_sample",
  title: "Habit",
  chapter: "Chapter 1",
  sourceType: "sample",
  mapAuthor: "test",
  language: "en-IN",
  pages: [{ page: 1, text: "Habit reduces the conscious attention needed for a repeated action." }],
  nodes: [
    {
      id: "attention",
      title: "Diminished Attention",
      summary: "Habit reduces conscious attention.",
      keyMechanism: "Repetition shifts control away from conscious effort.",
      commonMisconception: "Habit demands more effort over time.",
      verbatimPassage: "Habit reduces the conscious attention needed for a repeated action.",
      pageNumber: 1,
      grounded: true,
      depth: 0,
      questions: {
        open: "How does repetition change conscious attention?",
        narrower: "Does attention go up or down?",
        devil: "What breaks an automatic habit?",
        fresh: "Why does a practiced route feel effortless?",
      },
    },
  ],
  edges: [],
  droppedUngroundedCount: 0,
};

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, connection: vi.fn(async () => undefined) };
});

vi.mock("@/lib/server/resolveBook", () => ({
  resolveBook: vi.fn(() => mockedBook),
  listSampleIds: vi.fn(() => ["habit_sample"]),
  isSampleAuthoredQuestion: vi.fn((text: string) =>
    text.trim() === "How does repetition change conscious attention?",
  ),
}));

vi.mock("@/lib/verify/quotes", () => ({
  splitSentences: (t: string) => [t],
  isVerbatim: (span: string, t: string) => t.includes(span),
}));

vi.mock("@/lib/verify/antiCheat", () => ({
  CHEAT_THRESHOLD: 0.65,
  applyTitleEcho: (_t: string, _node: unknown, s: unknown) => s,
}));

vi.mock("@/lib/verify/grounding", () => ({
  groundGraph: (raw: { nodes: BookGraph["nodes"]; edges: BookGraph["edges"] }) => ({
    nodes: raw.nodes,
    edges: raw.edges,
    dropped: [],
  }),
}));

vi.mock("@/lib/graph/candidates", () => ({
  pickCandidates: vi.fn((graph: BookGraph) => graph.nodes.map((n) => n.id)),
}));

vi.mock("@/lib/socratic/engine", () => ({
  newSession: (graph: BookGraph): SessionState => ({
    bookId: graph.id,
    turn: 0,
    rigor: "normal",
    beliefs: {},
    currentAction: "diagnostic",
    currentNodeId: graph.nodes[0]?.id ?? null,
    turnsSinceReview: 0,
    history: [],
  }),
  detectCommand: vi.fn((text: string) => (text.trim().toLowerCase() === "harder" ? "harder" : null)),
  advance: vi.fn((_graph: BookGraph, session: SessionState, input: { command: string | null }) => ({
    session: { ...session, turn: session.turn + 1, rigor: input.command === "harder" ? "harder" : session.rigor },
    cheatBlocked: false,
    levelChanges: [],
    unlocked: [],
    next: { action: "next_bottleneck", nodeId: "attention", bottleneck: null },
  })),
}));

vi.mock("@/lib/pen/script", () => ({
  authoredScript: vi.fn(() => ({
    commands: [
      { op: "circle", nodeId: "attention" },
      { op: "say", text: "How does repetition change conscious attention?" },
    ],
    rejected: [],
    author: "authored",
  })),
  gateScript: vi.fn(() => ({
    commands: [{ op: "say", text: "How does repetition change conscious attention?" }],
    rejected: [],
    author: "planner",
  })),
}));

import { GET as healthGet } from "@/app/api/health/route";
import { POST as askPost } from "@/app/api/ask/route";
import { POST as turnPost } from "@/app/api/turn/route";
import { POST as explainPost } from "@/app/api/explain/route";
import { POST as speakPost } from "@/app/api/speak/route";
import { POST as translatePost } from "@/app/api/translate/route";
import { POST as compilePost } from "@/app/api/compile/route";
import { GET as ingestStatusGet } from "@/app/api/ingest/status/route";
import { clearSpeechCache } from "@/lib/sarvam/bulbul";
import { resetRateLimits } from "@/lib/server/rateLimit";

const ORIGINAL_KEY = process.env.SARVAM_API_KEY;

function makeSession(): SessionState {
  return {
    bookId: "habit_sample",
    turn: 0,
    rigor: "normal",
    beliefs: {},
    currentAction: "next_bottleneck",
    currentNodeId: "attention",
    turnsSinceReview: 0,
    history: [],
  };
}

function postJson(url: string, body: unknown, ip = "10.0.0.1"): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

describe("API routes", () => {
  beforeEach(() => {
    delete process.env.SARVAM_API_KEY;
    resetRateLimits();
    clearSpeechCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (ORIGINAL_KEY === undefined) {
      delete process.env.SARVAM_API_KEY;
    } else {
      process.env.SARVAM_API_KEY = ORIGINAL_KEY;
    }
  });

  it("GET /api/health reflects whether SARVAM_API_KEY is present", async () => {
    const off = await (await healthGet()).json();
    expect(off).toEqual({ live: false });

    process.env.SARVAM_API_KEY = "sk-live-test";
    const on = await (await healthGet()).json();
    expect(on).toEqual({ live: true });
  });

  it("POST /api/ask falls back to authoredScript with empty trace when no key is set", async () => {
    const mockFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", mockFetch);

    const res = await askPost(
      postJson("http://localhost/api/ask", {
        ref: { bookId: "habit_sample" },
        session: makeSession(),
        lang: "en-IN",
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.script.author).toBe("authored");
    expect(data.trace).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("POST /api/turn skips Prism on a pure command and returns 503 NO_KEY otherwise", async () => {
    const mockFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", mockFetch);

    const cmdRes = await turnPost(
      postJson("http://localhost/api/turn", {
        ref: { bookId: "habit_sample" },
        session: makeSession(),
        transcript: "harder",
        source: "speech",
      }),
    );
    expect(cmdRes.status).toBe(200);
    const cmdData = await cmdRes.json();
    expect(cmdData.command).toBe("harder");
    expect(cmdData.trace).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();

    const liveRes = await turnPost(
      postJson("http://localhost/api/turn", {
        ref: { bookId: "habit_sample" },
        session: makeSession(),
        transcript: "Repetition lowers attention because control moves out of awareness.",
        source: "speech",
      }),
    );
    expect(liveRes.status).toBe(503);
    const liveData = await liveRes.json();
    expect(liveData.error.code).toBe("NO_KEY");
  });

  it("POST /api/explain works without a key using authored fallback and empty trace", async () => {
    const res = await explainPost(
      postJson("http://localhost/api/explain", {
        ref: { bookId: "habit_sample" },
        quote: "Habit reduces the conscious attention",
        question: "What does this mean?",
        lang: "en-IN",
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.script.author).toBe("authored");
    expect(data.relatedNodeId).toBe("attention");
    expect(data.wantsQuiz).toBe(false);
    expect(data.trace).toEqual([]);
  });

  it("POST /api/speak validates length and caches only sample-book authored questions", async () => {
    process.env.SARVAM_API_KEY = "sk-live-test";
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async () => {
      return new Response(JSON.stringify({ request_id: "r1", audios: ["UklGRg=="] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const tooLong = await speakPost(
      postJson("http://localhost/api/speak", { text: "a".repeat(2501), lang: "en-IN" }),
    );
    expect(tooLong.status).toBe(400);

    const first = await speakPost(
      postJson("http://localhost/api/speak", {
        text: "How does repetition change conscious attention?",
        lang: "en-IN",
      }),
    );
    expect(first.status).toBe(200);
    const second = await (
      await speakPost(
        postJson("http://localhost/api/speak", {
          text: "How does repetition change conscious attention?",
          lang: "en-IN",
        }),
      )
    ).json();
    expect(second.trace).toEqual([]);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    await speakPost(postJson("http://localhost/api/speak", { text: "Dynamic question?", lang: "en-IN" }));
    await speakPost(postJson("http://localhost/api/speak", { text: "Dynamic question?", lang: "en-IN" }));
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it("POST /api/translate short-circuits same-language calls and /api/compile / /api/ingest/status validate input", async () => {
    const tr = await (
      await translatePost(
        postJson("http://localhost/api/translate", { text: "Hello", from: "en-IN", to: "en-IN" }),
      )
    ).json();
    expect(tr).toEqual({ text: "Hello", trace: [] });

    const tooManyPages = Array.from({ length: 21 }, (_, i) => ({ page: i + 1, text: "page" }));
    const comp = await compilePost(
      postJson("http://localhost/api/compile", {
        title: "Too long",
        pages: tooManyPages,
        language: "en-IN",
        sourceType: "pdf",
      }),
    );
    expect(comp.status).toBe(400);

    const badStatus = await ingestStatusGet(
      new NextRequest("http://localhost/api/ingest/status?jobId=..%2Fsecret"),
    );
    expect(badStatus.status).toBe(400);
  });
});
