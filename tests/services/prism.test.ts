import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookGraph, SessionState } from "@/lib/types";

vi.mock("@/lib/verify/quotes", () => {
  const splitSentences = (transcript: string): string[] => {
    const out: string[] = [];
    const re = /[^.!?।]+[.!?।]*/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(transcript)) !== null) {
      const piece = match[0].trim();
      if (piece) out.push(piece);
    }
    return out;
  };
  const isVerbatim = (span: string, transcript: string): boolean =>
    span.length > 0 && transcript.includes(span);
  return { splitSentences, isVerbatim };
});

import { NoKeyError } from "@/lib/sarvam/client";
import { buildScoreTurnRequest, follow, scoreTurn } from "@/lib/sarvam/prism";

const ORIGINAL_KEY = process.env.SARVAM_API_KEY;

function makeBook(nodeIds: string[]): BookGraph {
  return {
    id: "habit_test",
    title: "On Habit",
    chapter: "Chapter 1",
    sourceType: "text",
    mapAuthor: "test",
    language: "en-IN",
    pages: [{ page: 1, text: "SECRET_BOOK_TEXT appears in the page and should stay inside state." }],
    nodes: nodeIds.map((id, i) => ({
      id,
      title: `IdeaTitle_${i}`,
      summary: `Summary for ${i}`,
      keyMechanism: `MECHANISM_TEXT_${i}`,
      commonMisconception: `MISCONCEPTION_TEXT_${i}`,
      verbatimPassage: "SECRET_BOOK_TEXT appears in the page and should stay inside state.",
      pageNumber: 1,
      grounded: true,
      depth: i,
      questions: {
        open: `Open question ${i}?`,
        narrower: `Narrower question ${i}?`,
        devil: `Devil question ${i}?`,
        fresh: `Fresh question ${i}?`,
      },
    })),
    edges: [],
    droppedUngroundedCount: 0,
  };
}

function makeSession(book: BookGraph): SessionState {
  return {
    bookId: book.id,
    turn: 0,
    rigor: "normal",
    beliefs: {},
    currentAction: "diagnostic",
    currentNodeId: null,
    turnsSinceReview: 0,
    history: [],
  };
}

describe("prism service", () => {
  beforeEach(() => {
    process.env.SARVAM_API_KEY = "sk-test-prism";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (ORIGINAL_KEY === undefined) {
      delete process.env.SARVAM_API_KEY;
    } else {
      process.env.SARVAM_API_KEY = ORIGINAL_KEY;
    }
  });

  it("builds one choice per candidate, one cheat noul, and evidence choices for 2 to 24 sentences", () => {
    const book = makeBook(["constructor", "a.b"]);
    const session = makeSession(book);
    const transcript = "READER_ALPHA explains the first idea. READER_BETA mentions the second.";

    const built = buildScoreTurnRequest({
      book,
      session,
      candidates: book.nodes,
      transcript,
    });

    expect(built.request.model).toBe("sarvam-prism");
    expect(typeof built.request.state).toBe("object");
    expect(built.request.questions.cheat?.type).toBe("noul");

    const keys = Object.keys(built.request.questions);
    expect(keys).toEqual(["cheat", "idea_0", "ev_0", "wrong_0", "idea_1", "ev_1", "wrong_1"]);

    // Book and reader text must never be interpolated into question instructions or criteria.
    const serializedQuestions = JSON.stringify(built.request.questions);
    expect(serializedQuestions).not.toContain("READER_ALPHA");
    expect(serializedQuestions).not.toContain("MECHANISM_TEXT_0");
    expect(serializedQuestions).not.toContain("MISCONCEPTION_TEXT_0");
    expect(serializedQuestions).not.toContain("IdeaTitle_0");

    const evQuestion = built.request.questions.ev_0;
    expect(evQuestion.type).toBe("choice");
    if (evQuestion.type === "choice") {
      expect(Object.keys(evQuestion.criteria)).toEqual(["none", "s_0", "s_1"]);
    }
  });

  it("omits evidence questions when there is 1 sentence or more than 24 sentences", () => {
    const book = makeBook(["root"]);
    const session = makeSession(book);

    const oneSentence = buildScoreTurnRequest({
      book,
      session,
      candidates: book.nodes,
      transcript: "Just one sentence here.",
    });
    expect(Object.keys(oneSentence.request.questions)).toEqual(["cheat", "idea_0"]);

    const twentyFive = Array.from({ length: 25 }, (_, i) => `Sentence ${i}.`).join(" ");
    const tooMany = buildScoreTurnRequest({
      book,
      session,
      candidates: book.nodes,
      transcript: twentyFive,
    });
    expect(Object.keys(tooMany.request.questions)).toEqual(["cheat", "idea_0"]);
  });

  it("maps opaque question keys back to adversarial node ids and keeps verbatim evidence", async () => {
    const book = makeBook(["constructor", "आदत_चक्र"]);
    const session = makeSession(book);
    const transcript = "Repetition lowers attention. Each step triggers the next.";

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: "sarvam-prism",
          answers: {
            cheat: { type: "noul", noul: 0.04 },
            idea_0: {
              type: "choice",
              choice: "explained",
              confidence: 0.7,
              probabilities: { explained: 0.8, mentioned: 0.1, contradicted: 0.05, absent: 0.05 },
            },
            ev_0: {
              type: "choice",
              choice: "s_0",
              confidence: 0.8,
              probabilities: { none: 0.1, s_0: 0.85, s_1: 0.05 },
            },
            idea_1: {
              type: "choice",
              choice: "absent",
              confidence: 0.9,
              probabilities: { explained: 0.02, mentioned: 0.03, contradicted: 0.01, absent: 0.94 },
            },
            ev_1: {
              type: "choice",
              choice: "s_1",
              confidence: 0.5,
              probabilities: { none: 0.3, s_0: 0.1, s_1: 0.6 },
            },
          },
          usage: { input_tokens: 210, output_tokens: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    const result = await scoreTurn({
      book,
      session,
      candidateIds: ["constructor", "आदत_चक्र"],
      transcript,
      retryDelayMs: 0,
    });

    expect(result.cheat).toBeCloseTo(0.04);
    expect(result.trace.inputTokens).toBe(210);
    expect(result.scored).toHaveLength(2);
    expect(result.scored[0].nodeId).toBe("constructor");
    expect(result.scored[0].evidence).toBe("Repetition lowers attention.");
    expect(result.scored[1].nodeId).toBe("आदत_चक्र");
    expect(result.scored[1].evidence).toBeUndefined();
    const sum =
      result.scored[0].explained +
      result.scored[0].mentioned +
      result.scored[0].contradicted +
      result.scored[0].absent;
    expect(sum).toBeCloseTo(1, 5);
  });

  it("follow() sends at least 2 options, returns calibrated probability, and skips empty input", async () => {
    const book = makeBook(["only_node"]);
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: "sarvam-prism",
          answers: {
            active_idea: {
              type: "choice",
              choice: "n_0",
              confidence: 0.5,
              probabilities: { n_0: 0.75, none: 0.25 },
            },
          },
          usage: { input_tokens: 60, output_tokens: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    const emptyRes = await follow({ book, window: "   " });
    expect(emptyRes).toEqual({ nodeId: null, probability: 0, trace: [] });
    expect(mockFetch).not.toHaveBeenCalled();

    const hit = await follow({ book, window: "talking about the only idea" });
    expect(hit.nodeId).toBe("only_node");
    expect(hit.probability).toBeCloseTo(0.75);
    expect(hit.trace).toHaveLength(1);

    const [, init] = mockFetch.mock.calls[0];
    const sent = JSON.parse(String(init?.body)) as {
      questions: { active_idea: { criteria: Record<string, string> } };
    };
    expect(Object.keys(sent.questions.active_idea.criteria)).toEqual(["none", "n_0"]);
  });

  it("follow() with topicId scopes active_idea to that topic and returns heard noul scores", async () => {
    const book = makeBook(["p1", "p2", "outside"]);
    book.topics = [
      {
        id: "t1",
        title: "Neuromuscular Blockers",
        question: "How do the two blockers differ?",
        fromBook: true,
        page: 1,
        nodeIds: ["p1", "p2"],
      },
    ];

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: "sarvam-prism",
          answers: {
            active_idea: {
              type: "choice",
              choice: "n_1",
              confidence: 0.7,
              probabilities: { n_0: 0.2, n_1: 0.75, none: 0.05 },
            },
            heard_0: { type: "noul", noul: 0.88 },
            heard_1: { type: "noul", noul: 0.14 },
          },
          usage: { input_tokens: 90, output_tokens: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    const hit = await follow({ book, window: "first drug competes at receptor", topicId: "t1" });
    expect(hit.nodeId).toBe("p2");
    expect(hit.heard).toEqual([
      { nodeId: "p1", probability: 0.88 },
      { nodeId: "p2", probability: 0.14 },
    ]);

    const [, init] = mockFetch.mock.calls[0];
    const sent = JSON.parse(String(init?.body)) as {
      questions: Record<string, { type: string; criteria: Record<string, string> }>;
      state: { ideas: { ref: string }[] };
    };
    expect(sent.state.ideas).toHaveLength(2);
    expect(Object.keys(sent.questions)).toEqual(["active_idea", "heard_0", "heard_1"]);
    expect(Object.keys(sent.questions.active_idea.criteria)).toEqual(["none", "n_0", "n_1"]);
    expect(sent.questions.heard_0.type).toBe("noul");
  });

  it("throws NoKeyError without calling fetch when key is unset", async () => {
    delete process.env.SARVAM_API_KEY;
    const mockFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", mockFetch);

    const book = makeBook(["a"]);
    await expect(
      scoreTurn({ book, session: makeSession(book), candidateIds: ["a"], transcript: "hi there." }),
    ).rejects.toBeInstanceOf(NoKeyError);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
