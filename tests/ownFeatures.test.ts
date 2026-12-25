import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SECRET_HEADER, type SharedBook } from "@/lib/citadel/types";
import { tryKnown } from "@/lib/client/tryKnown";
import { resetRateLimits } from "@/lib/server/rateLimit";
import type { BookGraph } from "@/lib/types";
import { checkHardWords } from "@/lib/words";

const mockChat = vi.fn();
const mockDecisions = vi.fn();

vi.mock("@/lib/sarvam/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sarvam/client")>();
  return {
    ...actual,
    callSarvam: vi.fn(async (opts: { product: string; model: string }, fn: (client: unknown) => Promise<unknown>) => {
      const data = await fn({
        chat: { completionsV2: mockChat },
        decisions: { create: mockDecisions },
      });
      return { data, trace: { product: opts.product, model: opts.model, ms: 5 } };
    }),
  };
});

import { POST as postAnswer } from "@/app/api/answer/route";
import { POST as makeCitadelRoute } from "@/app/api/citadel/route";
import { GET as getCitadel } from "@/app/api/citadel/[id]/route";
import { GET as getSharedBook } from "@/app/api/citadel/[id]/book/route";
import { GET as getInvite, POST as joinCitadelRoute } from "@/app/api/citadel/[id]/join/route";
import { POST as leaveCitadelRoute } from "@/app/api/citadel/[id]/leave/route";
import { POST as postWords } from "@/app/api/words/route";

const PAGE_TEXT =
  "Who made them serfs of the soil? Its Augean stables were never cleansed, and men are occupied with factitious cares in Spain and England before God.";
const PASSAGE = "Its Augean stables were never cleansed, and men are occupied with factitious cares";
const SECRET_A = "a".repeat(64);
const SECRET_B = "b".repeat(64);
const STRANGER_SECRET = "f".repeat(64);

function makeOwnBook(): SharedBook {
  return {
    title: "Where I Lived",
    chapter: "Economy",
    language: "en-IN",
    pages: [{ page: 1, text: PAGE_TEXT, blocks: [{ kind: "text", range: [0, PAGE_TEXT.length] }] }],
    topics: [{ id: "t1", title: "Burden", question: "Why do men carry burdens?", fromBook: false, page: 1, nodeIds: ["n1"] }],
    nodes: [{
      id: "n1",
      title: "Factitious cares",
      summary: "People busy themselves with artificial worries.",
      keyMechanism: "Artificial cares crowd out better work.",
      commonMisconception: "Busyness always means useful work.",
      verbatimPassage: PASSAGE,
      pageNumber: 1,
      grounded: true,
      depth: 0,
      questions: {
        open: "What fills most days?",
        narrower: "Why do artificial cares get in the way?",
        devil: "Can busyness ever help?",
        fresh: "What would a simpler day look like?",
      },
    }],
  };
}

function jsonRequest(url: string, body?: unknown, headers?: Record<string, string>, method = "POST"): Request {
  return new Request(url, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(headers ?? {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

let tempDir = "";
const prevDir = process.env.LIMN_CITADEL_DIR;

beforeEach(() => {
  tempDir = mkdtempSync(path.join(tmpdir(), "limn-own-"));
  process.env.LIMN_CITADEL_DIR = tempDir;
  resetRateLimits();
  mockChat.mockReset();
  mockDecisions.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  if (prevDir === undefined) delete process.env.LIMN_CITADEL_DIR;
  else process.env.LIMN_CITADEL_DIR = prevDir;
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

describe("shared own books", () => {
  it("gives a stranger without the key nothing, and hands the book to a member", async () => {
    const madeRes = await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: makeOwnBook() }));
    expect(madeRes.status).toBe(201);
    const { id, bookId } = (await madeRes.json()) as { id: string; bookId: string };
    expect(bookId).toMatch(/^shared-[0-9a-f]{16}$/);

    const joinRes = await joinCitadelRoute(
      jsonRequest(`http://localhost/api/citadel/${id}/join`, { bookId, name: "Asha", rooms: {}, lamps: {} }, { [SECRET_HEADER]: SECRET_A }),
      { params: Promise.resolve({ id }) },
    );
    expect(joinRes.status).toBe(200);

    const noKeyRes = await getSharedBook(new Request(`http://localhost/api/citadel/${id}/book`), { params: Promise.resolve({ id }) });
    expect(noKeyRes.status).toBe(401);
    expect(await noKeyRes.text()).not.toContain("Augean");

    const wrongKeyRes = await getSharedBook(
      new Request(`http://localhost/api/citadel/${id}/book`, { headers: { [SECRET_HEADER]: STRANGER_SECRET } }),
      { params: Promise.resolve({ id }) },
    );
    expect(wrongKeyRes.status).toBe(403);
    expect(await wrongKeyRes.text()).not.toContain("Augean");

    const okRes = await getSharedBook(
      new Request(`http://localhost/api/citadel/${id}/book`, { headers: { [SECRET_HEADER]: SECRET_A } }),
      { params: Promise.resolve({ id }) },
    );
    expect(okRes.status).toBe(200);
    const fetched = (await okRes.json()) as BookGraph;
    expect(fetched.id).toBe(bookId);
    expect(fetched.pages[0]?.text).toBe(PAGE_TEXT);
    expect(fetched.sourceNote).toBeUndefined();
  });

  it("enforces the 400 KB size limit on shared books", async () => {
    const big = makeOwnBook();
    big.pages = [{ page: 1, text: `${PAGE_TEXT} ${"a".repeat(410_500)}` }];
    const res = await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: big }));
    expect(res.status).toBe(413);
  });

  it("keeps a book that speaks about HTML, and rejects ungrounded passages and extra fields", async () => {
    const htmlBook = makeOwnBook();
    htmlBook.pages = [{ page: 1, text: `${PAGE_TEXT} <script>alert(1)</script>` }];
    expect((await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: htmlBook }))).status).toBe(201);

    const fakePassage = makeOwnBook();
    fakePassage.nodes[0].verbatimPassage = "This sentence does not appear anywhere on the page at all.";
    expect((await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: fakePassage }))).status).toBe(400);

    const withFile = { ...makeOwnBook(), sourceNote: "private.pdf" };
    expect((await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: withFile }))).status).toBe(400);
  });

  it("deletes the shared book when the last person leaves", async () => {
    const madeRes = await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: makeOwnBook() }));
    const { id, bookId } = (await madeRes.json()) as { id: string; bookId: string };
    const bookFile = path.join(tempDir, `${id}.book.json`);
    const citadelFile = path.join(tempDir, `${id}.json`);

    await joinCitadelRoute(
      jsonRequest(`http://localhost/api/citadel/${id}/join`, { bookId, name: "Asha", rooms: {}, lamps: {} }, { [SECRET_HEADER]: SECRET_A }),
      { params: Promise.resolve({ id }) },
    );
    await joinCitadelRoute(
      jsonRequest(`http://localhost/api/citadel/${id}/join`, { bookId, name: "Kabir", rooms: {}, lamps: {} }, { [SECRET_HEADER]: SECRET_B }),
      { params: Promise.resolve({ id }) },
    );
    expect(existsSync(bookFile)).toBe(true);

    // First person leaves: book stays for the friend who is still reading.
    expect((await leaveCitadelRoute(jsonRequest(`http://localhost/api/citadel/${id}/leave`, undefined, { [SECRET_HEADER]: SECRET_A }), { params: Promise.resolve({ id }) })).status).toBe(200);
    expect(existsSync(bookFile)).toBe(true);
    expect((await getSharedBook(new Request(`http://localhost/api/citadel/${id}/book`, { headers: { [SECRET_HEADER]: SECRET_B } }), { params: Promise.resolve({ id }) })).status).toBe(200);

    // Last person leaves: both citadel and book go.
    expect((await leaveCitadelRoute(jsonRequest(`http://localhost/api/citadel/${id}/leave`, undefined, { [SECRET_HEADER]: SECRET_B }), { params: Promise.resolve({ id }) })).status).toBe(200);
    expect(existsSync(citadelFile)).toBe(false);
    expect(existsSync(bookFile)).toBe(false);
    expect((await getSharedBook(new Request(`http://localhost/api/citadel/${id}/book`, { headers: { [SECRET_HEADER]: SECRET_B } }), { params: Promise.resolve({ id }) })).status).toBe(404);
  });

  it("deletes a shared book 30 days after it was last opened", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.UTC(2026, 0, 1, 0, 0, 0);
    vi.setSystemTime(start);

    const madeRes = await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { book: makeOwnBook() }));
    const { id, bookId } = (await madeRes.json()) as { id: string; bookId: string };
    await joinCitadelRoute(
      jsonRequest(`http://localhost/api/citadel/${id}/join`, { bookId, name: "Asha", rooms: {}, lamps: {} }, { [SECRET_HEADER]: SECRET_A }),
      { params: Promise.resolve({ id }) },
    );

    vi.setSystemTime(start + 30 * 24 * 60 * 60 * 1000 + 60_000);
    const res = await getSharedBook(
      new Request(`http://localhost/api/citadel/${id}/book`, { headers: { [SECRET_HEADER]: SECRET_A } }),
      { params: Promise.resolve({ id }) },
    );
    expect(res.status).toBe(404);
    expect(existsSync(path.join(tempDir, `${id}.book.json`))).toBe(false);
    expect(existsSync(path.join(tempDir, `${id}.json`))).toBe(false);
  });

  it("keeps old sample-book links working", async () => {
    const madeRes = await makeCitadelRoute(jsonRequest("http://localhost/api/citadel", { bookId: "seneca-shortness-of-life" }));
    expect(madeRes.status).toBe(201);
    const made = (await madeRes.json()) as { id: string; bookId?: string };
    expect(made.bookId).toBeUndefined();

    const inviteRes = await getInvite(new Request(`http://localhost/api/citadel/${made.id}/join`), { params: Promise.resolve({ id: made.id }) });
    expect(inviteRes.status).toBe(200);
    expect(await inviteRes.json()).toEqual({ bookId: "seneca-shortness-of-life", names: [], full: false });

    const joinRes = await joinCitadelRoute(
      jsonRequest(`http://localhost/api/citadel/${made.id}/join`, { bookId: "seneca-shortness-of-life", name: "Maya", rooms: {}, lamps: {} }, { [SECRET_HEADER]: SECRET_A }),
      { params: Promise.resolve({ id: made.id }) },
    );
    expect(joinRes.status).toBe(200);

    const readRes = await getCitadel(new Request(`http://localhost/api/citadel/${made.id}`, { headers: { [SECRET_HEADER]: SECRET_A } }), { params: Promise.resolve({ id: made.id }) });
    expect(readRes.status).toBe(200);
    expect(((await readRes.json()) as { me: { name: string } }).me.name).toBe("Maya");

    const leaveRes = await leaveCitadelRoute(jsonRequest(`http://localhost/api/citadel/${made.id}/leave`, undefined, { [SECRET_HEADER]: SECRET_A }), { params: Promise.resolve({ id: made.id }) });
    expect(leaveRes.status).toBe(200);
  });
});

describe("hard words for brought books", () => {
  it("throws away made-up terms, known names, twins, long meanings and HTML", () => {
    const kept = checkHardWords(
      [{ page: 1, text: PAGE_TEXT }],
      [
        { page: 1, term: "factitious", en: "made up, not real", hi: "बनावटी, असली नहीं" },
        { page: 1, term: "serfs", en: "farm workers tied to land", hi: "ज़मीन से बँधे किसान" },
        { page: 1, term: "quixotic", en: "unrealistic dreamer", hi: "अव्यावहारिक" },
        { page: 2, term: "Augean stables", en: "mythic huge mess", hi: "भारी झंझट" },
        { page: 1, term: "Spain", en: "country in Europe", hi: "यूरोप का देश" },
        { page: 1, term: "God", en: "supreme being", hi: "ईश्वर" },
        { page: 1, term: "Augean stables", en: "mythic filthy stables", hi: "यूनानी कथा का अस्तबल" },
        { page: 1, term: "Augean", en: "filthy like stables", hi: "गंदा अस्तबल" },
        { page: 1, term: "cleansed", en: "made completely clean and free of every stain", hi: "साफ़ किया" },
        { page: 1, term: "occupied", en: "<b>busy</b>", hi: "व्यस्त" },
      ],
      "en-IN",
    );
    expect(kept.map((w) => w.term)).toEqual(["factitious", "serfs", "Augean stables"]);

    const tamil = checkHardWords(
      [{ page: 1, text: PAGE_TEXT }],
      [{ page: 1, term: "factitious", en: "made up", local: "செயற்கையான" }],
      "ta-IN",
    );
    expect(tamil).toEqual([{ page: 1, term: "factitious", en: "made up", hi: "", local: "செயற்கையான" }]);
  });

  it("filters model output on POST /api/words and drops made-up terms", async () => {
    mockChat.mockResolvedValueOnce({
      choices: [{
        message: {
          content: JSON.stringify({
            words: [
              { page: 1, term: "factitious", en: "artificial, made up", hi: "बनावटी, असली नहीं" },
              { page: 1, term: "notonthepage", en: "hallucinated word", hi: "बनाया हुआ शब्द" },
            ],
          }),
        },
      }],
    });

    const res = await postWords(jsonRequest("http://localhost/api/words", {
      title: "Where I Lived",
      language: "en-IN",
      pages: [{ page: 1, text: PAGE_TEXT }],
    }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { words: { term: string }[] };
    expect(body.words.map((w) => w.term)).toEqual(["factitious"]);
    expect(mockChat).toHaveBeenCalledTimes(1);
    const sent = mockChat.mock.calls[0]?.[0] as { model: string; response_format: { json_schema: { strict: boolean } } };
    expect(sent.model).toBe("sarvam-105b");
    expect(sent.response_format.json_schema.strict).toBe(true);
  });
});

describe("Home belief and Or try on brought books", () => {
  it("matches a belief against a reader's own book and keeps shelf books working", async () => {
    mockDecisions.mockImplementation(async (req: { state: { ideas?: { ref: string; book?: string }[]; claims?: { ref: string }[] } }) => {
      if (req.state.ideas) {
        const ownEntry = req.state.ideas.find((item) => item.book === "Where I Lived");
        const picked = ownEntry ? ownEntry.ref : "n_0";
        return {
          answers: {
            trick: { type: "noul", noul: 0.01 },
            about: { type: "choice", probabilities: { [picked]: 0.9, none: 0.1 } },
          },
        };
      }
      return {
        answers: {
          trick: { type: "noul", noul: 0.01 },
          c_0: { type: "choice", probabilities: { against: 0.88, with: 0.05, neither: 0.07 } },
        },
      };
    });

    const ownRes = await postAnswer(jsonRequest("http://localhost/api/answer", {
      text: "Busyness always means useful work.",
      own: [{ id: "own-abc123", node: "n1", title: "Where I Lived", passage: PASSAGE }],
    }));
    expect(ownRes.status).toBe(200);
    const ownBody = (await ownRes.json()) as { kind: string; line: { bookId: string; nodeId: string; passage: string } | null };
    expect(ownBody.kind).toBe("against");
    expect(ownBody.line?.bookId).toBe("own-abc123");
    expect(ownBody.line?.nodeId).toBe("n1");
    expect(ownBody.line?.passage).toBe(PASSAGE);

    const shelfRes = await postAnswer(jsonRequest("http://localhost/api/answer", {
      text: "Hard work is always worth doing.",
    }));
    expect(shelfRes.status).toBe(200);
    const shelfBody = (await shelfRes.json()) as { kind: string; line: { bookId: string } | null };
    expect(shelfBody.kind).toBe("against");
    expect(shelfBody.line?.bookId.startsWith("own-")).toBe(false);

    const badRes = await postAnswer(jsonRequest("http://localhost/api/answer", {
      text: "Busyness always means useful work.",
      own: [{ id: "own-abc123", node: "n1", title: "Where I Lived", passage: "<b>HTML</b> is never allowed here" }],
    }));
    expect(badRes.status).toBe(400);
  });

  it("gives a brought book an Or try belief from its own points without a call", () => {
    const ownBook: BookGraph = {
      ...makeOwnBook(),
      id: "own-abc123",
      sourceType: "pdf",
      mapAuthor: "sarvam-105b",
      edges: [],
      droppedUngroundedCount: 0,
    };
    expect(tryKnown(ownBook)).toBe("Busyness always means useful work.");
    expect(tryKnown("thoreau-walden")).toContain("news every day");
  });
});
