import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookGraph, BookPage, ConceptEdge, ConceptNode } from "@/lib/types";

vi.mock("@/lib/verify/grounding", () => {
  return {
    groundGraph(
      raw: { nodes: ConceptNode[]; edges: ConceptEdge[] },
      pages: BookPage[],
    ) {
      const nodes: ConceptNode[] = [];
      const dropped: string[] = [];
      const validIds = new Set<string>();
      for (const node of raw.nodes) {
        const hit = pages.find((p) => p.text.includes(node.verbatimPassage));
        if (!hit) {
          dropped.push(node.id);
          continue;
        }
        validIds.add(node.id);
        nodes.push({ ...node, grounded: true, pageNumber: hit.page, depth: nodes.length });
      }
      const edges = raw.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to));
      return { nodes, edges, dropped };
    },
  };
});

import { compileGraph, SINGLE_SECTION_MAX_CHARS, splitPagesIntoSections } from "@/lib/sarvam/llm";
import { transcribeAudio } from "@/lib/sarvam/saaras";
import { checkRateLimit, RATE_LIMITS, resetRateLimits } from "@/lib/server/rateLimit";
import { createSampleBookLoader } from "@/lib/server/resolveBook";
import {
  BookIdSchema,
  CompileRequestSchema,
  JobIdSchema,
  MAX_CHAPTER_CHARS,
  MAX_FILE_BYTES,
  MAX_PAGES,
  MAX_PARSE_PAGES,
  MAX_TRANSCRIPT_CHARS,
  MAX_TRANSLATE_CHARS,
  MAX_TTS_CHARS,
  SpeakRequestSchema,
  TranslateRequestSchema,
  TurnRequestSchema,
  validateUploadFile,
} from "@/lib/server/validate";

function sampleBook(id = "valid_sample"): BookGraph {
  return {
    id,
    title: "Habit",
    chapter: "Chapter 1",
    sourceType: "sample",
    mapAuthor: "test",
    language: "en-IN",
    pages: [{ page: 1, text: "Habit lowers conscious attention whenever a sequence is repeated." }],
    nodes: [
      {
        id: "n1",
        title: "Lower Attention",
        summary: "Habit reduces conscious attention.",
        keyMechanism: "Repetition transfers control away from conscious effort.",
        commonMisconception: "Habit raises effort over time.",
        verbatimPassage: "Habit lowers conscious attention whenever a sequence is repeated.",
        pageNumber: 1,
        grounded: true,
        depth: 0,
        questions: {
          open: "How does repetition change attention?",
          narrower: "Does attention rise or fall?",
          devil: "When must attention return?",
          fresh: "Why do familiar tasks feel light?",
        },
      },
    ],
    edges: [],
    droppedUngroundedCount: 0,
  };
}

const tempDirs: string[] = [];

afterEach(() => {
  resetRateLimits();
  vi.unstubAllGlobals();
  delete process.env.SARVAM_API_KEY;
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("validation limits", () => {
  const baseSession = {
    bookId: "valid_sample",
    turn: 0,
    rigor: "normal" as const,
    beliefs: {},
    currentAction: "diagnostic" as const,
    currentNodeId: null,
    turnsSinceReview: 0,
    history: [],
  };

  it("enforces transcript, speak, and translate character limits", () => {
    expect(
      TurnRequestSchema.safeParse({
        ref: { bookId: "valid_sample" },
        session: baseSession,
        transcript: "a".repeat(MAX_TRANSCRIPT_CHARS),
        source: "typed",
      }).success,
    ).toBe(true);
    expect(
      TurnRequestSchema.safeParse({
        ref: { bookId: "valid_sample" },
        session: baseSession,
        transcript: "a".repeat(MAX_TRANSCRIPT_CHARS + 1),
        source: "typed",
      }).success,
    ).toBe(false);

    expect(SpeakRequestSchema.safeParse({ text: "a".repeat(MAX_TTS_CHARS), lang: "en-IN" }).success).toBe(true);
    expect(SpeakRequestSchema.safeParse({ text: "a".repeat(MAX_TTS_CHARS + 1), lang: "en-IN" }).success).toBe(false);

    expect(
      TranslateRequestSchema.safeParse({ text: "a".repeat(MAX_TRANSLATE_CHARS), from: "en-IN", to: "hi-IN" }).success,
    ).toBe(true);
    expect(
      TranslateRequestSchema.safeParse({ text: "a".repeat(MAX_TRANSLATE_CHARS + 1), from: "en-IN", to: "hi-IN" })
        .success,
    ).toBe(false);
  });

  it("enforces separate parse-page, chapter-page, and chapter-character limits", () => {
    expect(MAX_PARSE_PAGES).toBe(20);
    expect(MAX_PAGES).toBe(60);
    expect(MAX_CHAPTER_CHARS).toBe(180_000);

    const sixtyPages = Array.from({ length: MAX_PAGES }, (_, i) => ({ page: i + 1, text: "hi" }));
    expect(
      CompileRequestSchema.safeParse({
        title: "Book",
        pages: sixtyPages,
        language: "en-IN",
        sourceType: "pdf",
      }).success,
    ).toBe(true);

    const sixtyOne = [...sixtyPages, { page: 61, text: "extra" }];
    expect(
      CompileRequestSchema.safeParse({
        title: "Book",
        pages: sixtyOne,
        language: "en-IN",
        sourceType: "pdf",
      }).success,
    ).toBe(false);

    expect(
      CompileRequestSchema.safeParse({
        title: "Book",
        pages: [{ page: 1, text: "a".repeat(MAX_CHAPTER_CHARS) }],
        language: "en-IN",
        sourceType: "text",
      }).success,
    ).toBe(true);

    expect(
      CompileRequestSchema.safeParse({
        title: "Book",
        pages: [{ page: 1, text: "a".repeat(MAX_CHAPTER_CHARS + 1) }],
        language: "en-IN",
        sourceType: "text",
      }).success,
    ).toBe(false);
  });

  it("enforces 4 MB file size limit and allowed MIME types", async () => {
    const okPdf = new File([new Uint8Array(MAX_FILE_BYTES)], "chapter.pdf", { type: "application/pdf" });
    await expect(validateUploadFile(okPdf, "document")).resolves.toMatchObject({
      filename: "chapter.pdf",
      contentType: "application/pdf",
    });

    const tooBig = new File([new Uint8Array(MAX_FILE_BYTES + 1)], "chapter.pdf", { type: "application/pdf" });
    await expect(validateUploadFile(tooBig, "document")).rejects.toMatchObject({
      status: 413,
      code: "FILE_TOO_LARGE",
    });

    const badMime = new File([new Uint8Array(10)], "page.gif", { type: "image/gif" });
    await expect(validateUploadFile(badMime, "document")).rejects.toMatchObject({
      status: 415,
      code: "UNSUPPORTED_FILE_TYPE",
    });

    const okAudio = new File([new Uint8Array(16)], "clip.webm", { type: "audio/webm;codecs=opus" });
    await expect(validateUploadFile(okAudio, "audio")).resolves.toMatchObject({
      contentType: "audio/webm",
    });
  });

  it("rejects traversal patterns in BookIdSchema and JobIdSchema", () => {
    for (const bad of ["../secret", "a/b", "..%2fsecret", "valid.json", "foo\0bar", ""]) {
      expect(BookIdSchema.safeParse(bad).success).toBe(false);
      expect(JobIdSchema.safeParse(bad).success).toBe(false);
    }
    expect(BookIdSchema.safeParse("james-habit").success).toBe(true);
    expect(JobIdSchema.safeParse("job_019ff577-91b7").success).toBe(true);
  });
});

describe("resolveBook path safety and re-grounding", () => {
  it("loads only allow-listed JSON files and blocks traversal and symlink escapes", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "deepread-test-"));
    tempDirs.push(root);
    const samplesDir = path.join(root, "samples");
    fs.mkdirSync(samplesDir);

    const secretPath = path.join(root, "secret.json");
    fs.writeFileSync(secretPath, JSON.stringify(sampleBook("secret")), "utf8");
    fs.writeFileSync(path.join(samplesDir, "valid_sample.json"), JSON.stringify(sampleBook("valid_sample")), "utf8");
    fs.symlinkSync(secretPath, path.join(samplesDir, "escape.json"));

    const loader = createSampleBookLoader(samplesDir);
    expect(loader.listIds()).toEqual(["valid_sample"]);
    expect(loader.resolve({ bookId: "valid_sample" }).id).toBe("valid_sample");
    expect(loader.isAuthoredQuestion("How does repetition change attention?")).toBe(true);
    expect(loader.isAuthoredQuestion("Not an authored question?")).toBe(false);

    for (const attempt of ["../secret", "escape", "valid_sample.json", "foo/bar", "valid\0sample", "missing"]) {
      expect(() => loader.resolve({ bookId: attempt })).toThrowError(/not found/i);
    }
  });

  it("re-runs groundGraph for uploaded books and ignores client grounded flags", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "deepread-test-"));
    tempDirs.push(root);
    const loader = createSampleBookLoader(root);

    const untrusted = sampleBook("uploaded_1");
    untrusted.nodes.push({
      id: "fake_node",
      title: "Invented Idea",
      summary: "Not in the chapter.",
      keyMechanism: "Does not exist.",
      commonMisconception: "None.",
      verbatimPassage: "This passage definitely does not exist anywhere on the page.",
      pageNumber: 9,
      grounded: true,
      depth: 7,
      questions: {
        open: "Q1?",
        narrower: "Q2?",
        devil: "Q3?",
        fresh: "Q4?",
      },
    });
    untrusted.nodes[0].pageNumber = 19;
    untrusted.nodes[0].depth = 99;

    const resolved = loader.resolve({ book: untrusted });
    expect(resolved.sourceType).toBe("text");
    expect(resolved.nodes).toHaveLength(1);
    expect(resolved.nodes[0].id).toBe("n1");
    expect(resolved.nodes[0].pageNumber).toBe(1);
    expect(resolved.nodes[0].depth).toBe(0);
    expect(resolved.droppedUngroundedCount).toBe(1);
  });
});

describe("rateLimit", () => {
  it("matches exact contract caps per IP and resets after the window", () => {
    expect(RATE_LIMITS.turn.limit).toBe(40);
    expect(RATE_LIMITS.ask.limit).toBe(40);
    expect(RATE_LIMITS.follow.limit).toBe(120);
    expect(RATE_LIMITS.speak.limit).toBe(60);
    expect(RATE_LIMITS.transcribe.limit).toBe(150);
    expect(RATE_LIMITS.ingestStart.limit).toBe(18);
    expect(RATE_LIMITS.ingestStatus.limit).toBe(300);
    expect(RATE_LIMITS.compile.limit).toBe(12);

    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 40; i += 1) {
      expect(checkRateLimit("turn", "1.2.3.4", t0).allowed).toBe(true);
    }
    const blocked = checkRateLimit("turn", "1.2.3.4", t0);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Other IP is unaffected.
    expect(checkRateLimit("turn", "5.6.7.8", t0).allowed).toBe(true);

    // After 10 minutes, window resets.
    expect(checkRateLimit("turn", "1.2.3.4", t0 + 10 * 60 * 1000 + 1).allowed).toBe(true);

    for (let i = 0; i < 12; i += 1) {
      expect(checkRateLimit("compile", "1.2.3.4", t0).allowed).toBe(true);
    }
    expect(checkRateLimit("compile", "1.2.3.4", t0).allowed).toBe(false);
  });
});

describe("compileGraph two-stage pipeline", () => {
  it("splits outline and batched questions, retries a failing batch once, drops dangling edges, and fails below 6", async () => {
    process.env.SARVAM_API_KEY = "sk-test-compile";
    const passages = Array.from(
      { length: 11 },
      (_, i) => `Passage number ${i} states a distinct verified mechanism from the chapter text.`,
    );
    const pageText = passages.join(" ");
    const makeOutlineNode = (i: number) => ({
      id: `idea_${i}`,
      title: `Idea ${i}`,
      summary: `Concise summary for concept number ${i} in the chapter.`,
      keyMechanism: `Mechanism explaining how idea ${i} produces its effect.`,
      commonMisconception: `Wrong belief about how idea ${i} works.`,
      verbatimPassage: passages[i],
    });
    const outlineNodes = Array.from({ length: 11 }, (_, i) => makeOutlineNode(i));
    const outlineEdges = [
      { from: "idea_0", to: "idea_1", relation: "requires" as const },
      { from: "idea_0", to: "idea_10", relation: "extends" as const },
      { from: "idea_10", to: "idea_5", relation: "requires" as const },
    ];

    const makeBatchReply = (ids: string[]) => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: ids.map((id) => ({
                id,
                open: `Open question about ${id}?`,
                narrower: `Narrower question about ${id}?`,
                devil: `Devil question about ${id}?`,
                fresh: `Fresh question about ${id}?`,
              })),
            }),
          },
        },
      ],
      usage: { prompt_tokens: 40 },
    });

    const batchAttempts = new Map<string, number>();
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        response_format: { json_schema: { name: string } };
        messages: { role: string; content: string }[];
      };
      const schemaName = body.response_format.json_schema.name;
      if (schemaName === "book_concept_outline") {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    chapter: "Chapter 1",
                    author: "William James",
                    year: "1890",
                    nodes: outlineNodes,
                    edges: outlineEdges,
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 100 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      const payload = JSON.parse(body.messages[1].content) as { ideas: { id: string }[] };
      const ids = payload.ideas.map((item) => item.id);
      expect(ids.length).toBeLessThanOrEqual(5);
      const key = ids.join(",");
      const attempt = (batchAttempts.get(key) ?? 0) + 1;
      batchAttempts.set(key, attempt);

      // Second batch fails once then succeeds; final single-node batch fails both times.
      if (ids[0] === "idea_5" && attempt === 1) {
        return new Response(JSON.stringify({ error: { code: "err", message: "boom" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (ids[0] === "idea_10") {
        return new Response(JSON.stringify({ error: { code: "err", message: "bad batch" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify(makeBatchReply(ids)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const compiled = await compileGraph({
      title: "Habit",
      pages: [{ page: 1, text: pageText }],
      language: "en-IN",
      sourceType: "text",
      retryDelayMs: 0,
    });

    expect(batchAttempts.get("idea_0,idea_1,idea_2,idea_3,idea_4")).toBe(1);
    expect(batchAttempts.get("idea_5,idea_6,idea_7,idea_8,idea_9")).toBe(2);
    expect(batchAttempts.get("idea_10")).toBe(2);
    expect(compiled.book.nodes).toHaveLength(10);
    expect(compiled.book.droppedUngroundedCount).toBe(1);
    expect(compiled.book.edges).toEqual([{ from: "idea_0", to: "idea_1", relation: "requires" }]);

    // When all question batches fail, fewer than 6 ideas survive so compileGraph rejects.
    const failAllFetch = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        response_format: { json_schema: { name: string } };
      };
      if (body.response_format.json_schema.name === "book_concept_outline") {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    chapter: "Chapter 1",
                    author: "William James",
                    year: "1890",
                    nodes: outlineNodes,
                    edges: outlineEdges,
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 100 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ error: { code: "err", message: "down" } }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", failAllFetch);

    await expect(
      compileGraph({
        title: "Habit",
        pages: [{ page: 1, text: pageText }],
        language: "en-IN",
        sourceType: "text",
        retryDelayMs: 0,
      }),
    ).rejects.toMatchObject({ code: "UNGROUNDED_GRAPH", status: 422 });
  });

  it("splits long chapters on page boundaries and falls back to earliest section ideas when merge fails", async () => {
    const shortPages: BookPage[] = [
      { page: 1, text: "a".repeat(30_000) },
      { page: 2, text: "b".repeat(30_000) },
    ];
    expect(splitPagesIntoSections(shortPages, SINGLE_SECTION_MAX_CHARS)).toHaveLength(1);

    const longPages: BookPage[] = [
      { page: 1, text: "a".repeat(35_000) },
      { page: 2, text: "b".repeat(35_000) },
      { page: 3, text: "c".repeat(10_000) },
      { page: 4, text: "d".repeat(65_000) },
    ];
    const sections = splitPagesIntoSections(longPages, SINGLE_SECTION_MAX_CHARS);
    expect(sections.map((s) => s.map((p) => p.page))).toEqual([[1], [2, 3], [4]]);

    process.env.SARVAM_API_KEY = "sk-test-long";
    const s1Passages = Array.from(
      { length: 4 },
      (_, i) => `Section one passage ${i} describes a verified mechanism from page one.`,
    );
    const s2Passages = Array.from(
      { length: 4 },
      (_, i) => `Section two passage ${i} describes a verified mechanism from page two.`,
    );
    const chapterPages: BookPage[] = [
      { page: 1, text: `${s1Passages.join(" ")} ${"x".repeat(40_000)}` },
      { page: 2, text: `${s2Passages.join(" ")} ${"y".repeat(40_000)}` },
    ];

    let mergePayloadKeys: string[] = [];
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        response_format: { json_schema: { name: string } };
        messages: { role: string; content: string }[];
      };
      const schemaName = body.response_format.json_schema.name;
      if (schemaName === "book_section_outline") {
        const reqPayload = JSON.parse(body.messages[1].content) as { section: number };
        const passages = reqPayload.section === 1 ? s1Passages : s2Passages;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    chapter: "Long Chapter",
                    author: "Author",
                    year: "2024",
                    nodes: passages.map((p, i) => ({
                      id: `idea_${i}`,
                      title: `S${reqPayload.section} Idea ${i}`,
                      summary: `Summary for section ${reqPayload.section} idea ${i}.`,
                      keyMechanism: `Mechanism for section ${reqPayload.section} idea ${i}.`,
                      commonMisconception: `Misconception for section ${reqPayload.section} idea ${i}.`,
                      verbatimPassage: p,
                    })),
                    edges: [{ from: "idea_0", to: "idea_1", relation: "requires" }],
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 50 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (schemaName === "book_concept_merge") {
        const mergePayload = JSON.parse(body.messages[1].content) as {
          ideas: Record<string, unknown>[];
        };
        mergePayloadKeys = Object.keys(mergePayload.ideas[0] ?? {}).sort();
        return new Response(JSON.stringify({ error: { code: "err", message: "merge down" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      const qPayload = JSON.parse(body.messages[1].content) as { ideas: { id: string }[] };
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: qPayload.ideas.map((item) => ({
                    id: item.id,
                    open: `Open ${item.id}?`,
                    narrower: `Narrower ${item.id}?`,
                    devil: `Devil ${item.id}?`,
                    fresh: `Fresh ${item.id}?`,
                  })),
                }),
              },
            },
          ],
          usage: { prompt_tokens: 20 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", mockFetch);

    const compiled = await compileGraph({
      title: "Long Book",
      pages: chapterPages,
      language: "en-IN",
      sourceType: "pdf",
      retryDelayMs: 0,
    });

    expect(mergePayloadKeys).toEqual(["id", "keyMechanism", "title"]);
    expect(compiled.book.nodes).toHaveLength(8);
    expect(compiled.book.nodes.some((n) => n.id === "s1_idea_0" && n.pageNumber === 1)).toBe(true);
    expect(compiled.book.nodes.some((n) => n.id === "s2_idea_0" && n.pageNumber === 2)).toBe(true);
    expect(compiled.book.edges).toEqual(
      expect.arrayContaining([
        { from: "s1_idea_0", to: "s1_idea_1", relation: "requires" },
        { from: "s2_idea_0", to: "s2_idea_1", relation: "requires" },
      ]),
    );
  });
});

describe("saaras empty-transcript retry", () => {
  it("retries once with language_code unknown when transcript is empty", async () => {
    process.env.SARVAM_API_KEY = "sk-test-stt";
    const seenLangs: string[] = [];
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const form = init?.body as FormData;
      seenLangs.push(String(form.get("language_code")));
      const transcript = seenLangs.length === 2 ? "Detected speech." : "   ";
      return new Response(
        JSON.stringify({ transcript, language_code: "en-IN" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", mockFetch);

    const res = await transcribeAudio({
      file: Buffer.from("audio"),
      filename: "clip.wav",
      contentType: "audio/wav",
      lang: "hi-IN",
      retryDelayMs: 0,
    });

    expect(seenLangs).toEqual(["hi-IN", "unknown"]);
    expect(res.transcript).toBe("Detected speech.");
    expect(res.traces).toHaveLength(2);

    // Stops after one retry even if the second attempt is also empty.
    const emptyLangs: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
        const form = init?.body as FormData;
        emptyLangs.push(String(form.get("language_code")));
        return new Response(
          JSON.stringify({ transcript: "", language_code: "unknown" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    const stillEmpty = await transcribeAudio({
      file: Buffer.from("audio"),
      filename: "clip.wav",
      contentType: "audio/wav",
      lang: "ta-IN",
      retryDelayMs: 0,
    });

    expect(emptyLangs).toEqual(["ta-IN", "unknown"]);
    expect(stillEmpty.transcript).toBe("");
    expect(stillEmpty.traces).toHaveLength(2);
  });
});
