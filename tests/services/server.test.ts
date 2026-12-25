import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookGraph, BookPage, ConceptEdge, ConceptNode } from "@/lib/types";

vi.mock("@/lib/verify/grounding", async (original) => {
  return {
    ...(await original<typeof import("@/lib/verify/grounding")>()),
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

import { PDFDocument } from "pdf-lib";
import { POST as ingestStartPost } from "@/app/api/ingest/start/route";
import { OutOfCreditError } from "@/lib/sarvam/client";
import { extractPages, buildPageLayout } from "@/lib/sarvam/documentAi";
import {
  compileGraph,
  formatPageTextForModel,
  factFor,
  parseCutJson,
  parseSectionTopics,
  completeTables,
  topicFromTable,
  SECTION_MAX_CHARS,
  splitPagesIntoSections,
  withoutHints,
} from "@/lib/sarvam/llm";
import { transcribeAudio } from "@/lib/sarvam/saaras";
import { checkRateLimit, MAX_TRACKED_KEYS, RATE_LIMITS, resetRateLimits } from "@/lib/server/rateLimit";
import { createSampleBookLoader } from "@/lib/server/resolveBook";
import {
  BookGraphSchema,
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
    expect(loader.isAuthored("How does repetition change attention?")).toBe(true);
    expect(loader.isAuthored("Not an authored question?")).toBe(false);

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

  it("drops bad page blocks and invalid or duplicate topic nodeIds instead of rejecting the book", () => {
    const raw = {
      ...sampleBook("with_topics"),
      pages: [
        {
          page: 1,
          text: "Habit lowers conscious attention.",
          blocks: [
            { kind: "heading", range: [0, 5], level: 2 },
            { kind: "text", range: [2, 10] }, // overlaps previous block
            { kind: "text", range: [6, 999] }, // out of bounds
            { kind: "text", range: [6, 33] },
          ],
        },
      ],
      topics: [
        {
          id: "t1",
          title: "Attention",
          question: "How does habit change attention?",
          fromBook: true,
          page: 1,
          nodeIds: ["n1", "missing_node"],
        },
        {
          id: "t2",
          title: "Duplicate Only",
          question: "Duplicate?",
          fromBook: false,
          page: 1,
          nodeIds: ["n1"],
        },
      ],
    };

    const parsed = BookGraphSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.pages[0].blocks).toEqual([
      { kind: "heading", range: [0, 5], level: 2 },
      { kind: "text", range: [6, 33] },
    ]);
    expect(parsed.data.topics).toHaveLength(1);
    expect(parsed.data.topics?.[0].nodeIds).toEqual(["n1"]);
  });
});

describe("rateLimit", () => {
  it("matches exact contract caps per IP and resets after the window", () => {
    expect(RATE_LIMITS.turn.limit).toBe(40);
    expect(RATE_LIMITS.ask.limit).toBe(40);
    expect(RATE_LIMITS.follow.limit).toBe(120);
    expect(RATE_LIMITS.speak.limit).toBe(150);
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

  it("bounds tracked keys on globalThis without evicting the shared everyone bucket", () => {
    const t0 = 1_700_000_000_000;
    const shared = globalThis as typeof globalThis & { limnRateLimit?: { buckets: Map<string, unknown> } };
    expect(checkRateLimit("know", "everyone", t0, 2).allowed).toBe(true);
    for (let i = 0; i < MAX_TRACKED_KEYS + 100; i += 1) {
      checkRateLimit("know", `10.0.${Math.floor(i / 256)}.${i % 256}`, t0);
    }
    expect(shared.limnRateLimit?.buckets.size).toBeLessThanOrEqual(MAX_TRACKED_KEYS);
    expect(shared.limnRateLimit?.buckets.has("know:everyone")).toBe(true);
  });
});

describe("ingest start page limit and signal", () => {
  const sendFile = (file: File, signal?: AbortSignal) => {
    const form = new FormData();
    form.append("file", file);
    form.append("language", "en-IN");
    return ingestStartPost(
      new Request("http://localhost/api/ingest/start", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.22" },
        body: form,
        signal,
      }),
    );
  };

  it("rejects PDFs over 20 pages and DOCX before Document AI, passes unopenable PDFs through, and forwards abort", async () => {
    const bigPdf = await PDFDocument.create();
    for (let i = 0; i < MAX_PARSE_PAGES + 1; i += 1) bigPdf.addPage();
    const bigRes = await sendFile(new File([new Uint8Array(await bigPdf.save())], "big.pdf", { type: "application/pdf" }));
    expect(bigRes.status).toBe(422);
    expect((await bigRes.json()).error.code).toBe("TOO_MANY_PAGES");

    const docxRes = await sendFile(
      new File([new Uint8Array(32)], "notes.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    expect(docxRes.status).toBe(415);

    // An unopenable PDF still reaches Document AI (503 NO_KEY here) rather than failing with 500.
    const brokenRes = await sendFile(new File([new Uint8Array([1, 2, 3, 4])], "broken.pdf", { type: "application/pdf" }));
    expect(brokenRes.status).toBe(503);
    expect((await brokenRes.json()).error.code).toBe("NO_KEY");

    process.env.SARVAM_API_KEY = "sk-test-abort";
    const smallPdf = await PDFDocument.create();
    smallPdf.addPage();
    const abort = new AbortController();
    let forwarded: AbortSignal | null | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => {
        forwarded = init?.signal;
        forwarded?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        abort.abort();
      })),
    );
    const abortedRes = await sendFile(
      new File([new Uint8Array(await smallPdf.save())], "one.pdf", { type: "application/pdf" }),
      abort.signal,
    );
    expect(abortedRes.status).toBe(499);
    expect(forwarded?.aborted).toBe(true);
  });
});

describe("documentAi layout ranges", () => {
  it("builds accurate non-overlapping ranges for a table with spans and a list, ignoring page furniture", () => {
    const layout = buildPageLayout([
      { layout_tag: "page-header", text: "Running Header", reading_order: 1 },
      { layout_tag: "section-title", text: "Muscle Relaxants", reading_order: 2 },
      {
        layout_tag: "list-item",
        text: "Depo-\nlarizing block",
        reading_order: 3,
      },
      { layout_tag: "list-item", text: "Competitive block", reading_order: 4 },
      {
        layout_tag: "table",
        reading_order: 5,
        text: [
          "<table><thead><tr><th>Feature</th><th colspan=\"2\">Comparison &amp; Notes</th></tr></thead>",
          "<tbody><tr><td rowspan=\"2\">Onset</td><td>d-TC<br/>slow</td><td>SCh fast</td></tr>",
          "<tr><td>3 min</td><td>1 min</td></tr></tbody></table>",
        ].join(""),
      },
      { layout_tag: "page-number", text: "14", reading_order: 6 },
    ]);

    expect(layout.text).not.toContain("Running Header");
    expect(layout.text).not.toContain("14");
    expect(layout.blocks.map((b) => b.kind)).toEqual(["heading", "list", "table"]);

    const listBlock = layout.blocks[1];
    expect(listBlock.kind).toBe("list");
    if (listBlock.kind === "list") {
      expect(listBlock.items.map(([s, e]) => layout.text.slice(s, e))).toEqual([
        "Depolarizing block",
        "Competitive block",
      ]);
    }

    const tableBlock = layout.blocks[2];
    expect(tableBlock.kind).toBe("table");
    if (tableBlock.kind === "table") {
      expect(tableBlock.headerRow).toBe(true);
      expect(
        tableBlock.rows.map((row) => row.map(([s, e]) => layout.text.slice(s, e))),
      ).toEqual([
        ["Feature", "Comparison & Notes", ""],
        ["Onset", "d-TC slow", "SCh fast"],
        ["", "3 min", "1 min"],
      ]);
    }

    // Ranges are strictly ordered and non-overlapping.
    for (let i = 1; i < layout.blocks.length; i += 1) {
      expect(layout.blocks[i].range[0]).toBeGreaterThanOrEqual(layout.blocks[i - 1].range[1]);
    }
  });
});

describe("compileGraph topic pipeline", () => {
  it("names a point or a topic that came with only a number", () => {
    const point = (n: number, line: string) => ({ id: `p${n}`, title: `Point ${n}`, keyMechanism: line, commonMisconception: "", verbatimPassage: line });
    const parsed = parseSectionTopics(JSON.stringify({ chapter: "", author: "", year: "", topics: [{ title: "Topic 1", question: "Why wait?", fromBook: false, page: 1, points: [point(1, "postponement is the greatest waste of life: it wrings day after day from us"), point(2, "जीवन की सबसे बड़ी हानि टालना है, क्योंकि समय लौटता नहीं।")], edges: [] }] }), 1, new Set([1]));
    expect(parsed.ok && parsed.data.topics[0]).toMatchObject({ title: "Postponement is the greatest waste", points: [{ title: "Postponement is the greatest waste" }, { title: "जीवन की सबसे बड़ी हानि टालना" }] });
  });

  it("parses messy topic replies tolerantly and drops bad points and cross-topic links", () => {
    const parsed = parseSectionTopics(
      `\`\`\`json\n${JSON.stringify({
        chapter: "Pharmacology",
        topics: [
          {
            title: "d-TC vs SCh",
            question: "How do d-TC and succinylcholine differ?",
            fromBook: true,
            page: 99,
            points: [
              {
                id: "Bad ID!",
                title: "Onset Speed",
                summary: "",
                keyMechanism: "Succinylcholine acts faster than d-tubocurarine.",
                verbatimPassage: "Succinylcholine has rapid onset compared with d-tubocurarine.",
              },
              {
                id: "too_short",
                title: "Broken",
                keyMechanism: "Missing good passage.",
                verbatimPassage: "short",
              },
              {
                id: "reversal",
                title: "Reversal",
                summary: "Neostigmine reverses d-TC only.",
                keyMechanism: "Neostigmine reverses competitive block, not phase I.",
                verbatimPassage: "Neostigmine reverses competitive block but not phase I block.",
              },
            ],
            edges: [
              { from: "bad_id", to: "reversal", relation: "contrasts" },
              { from: "bad_id", to: "other_topic_node", relation: "requires" },
            ],
          },
        ],
      })}\n\`\`\``,
      2,
      new Set([2, 3]),
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.topics[0].page).toBe(2);
    expect(parsed.data.topics[0].fromBook).toBe(true);
    expect(parsed.data.topics[0].points.map((p) => p.id)).toEqual(["bad_id", "reversal"]);
    expect(parsed.data.topics[0].edges).toEqual([
      { from: "bad_id", to: "reversal", relation: "contrasts" },
    ]);
  });

  it("splits sections cleanly, keeps no links across topics, matches table rows, and adds fallback questions", async () => {
    const pages: BookPage[] = [
      { page: 1, text: "a".repeat(7_000) },
      { page: 2, text: "b".repeat(7_000) },
    ];
    expect(splitPagesIntoSections(pages, SECTION_MAX_CHARS)).toHaveLength(2);

    const tableText = "Feature\tValue\nOnset\tFast onset with succinylcholine\nBlock\tDepolarizing sustained endplate block";
    const formatted = formatPageTextForModel({
      page: 1,
      text: tableText,
      blocks: [
        {
          kind: "table",
          range: [0, tableText.length],
          headerRow: true,
          rows: [
            [[0, 7], [8, 13]],
            [[14, 19], [20, 51]],
            [[52, 57], [58, 95]],
          ],
        },
      ],
    });
    expect(formatted).toContain("Onset | Fast onset with succinylcholine");

    process.env.SARVAM_API_KEY = "sk-test-topics";
    const s1Page: BookPage = {
      page: 1,
      text: `${tableText}\n\n${"x".repeat(7_000)}`,
    };
    const s2Page: BookPage = {
      page: 2,
      text: `Nasal decongestants constrict mucosal alpha receptors. Rebound congestion follows prolonged topical use. ${"y".repeat(6_000)}`,
    };

    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        response_format: { json_schema: { name: string } };
        messages: { role: string; content: string }[];
      };
      const schemaName = body.response_format.json_schema.name;
      if (schemaName === "book_section_topics") {
        const req = JSON.parse(body.messages[1].content) as { section: number };
        if (req.section === 1) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      chapter: "Exam Answers",
                      author: "",
                      year: "",
                      topics: [
                        {
                          title: "d-TC vs SCh",
                          question: "Compare d-TC and succinylcholine.",
                          fromBook: true,
                          page: 1,
                          points: [
                            {
                              id: "onset",
                              title: "Fast Onset",
                              summary: "SCh has fast onset.",
                              keyMechanism: "SCh acts quickly at the junction.",
                              commonMisconception: "SCh is slower.",
                              verbatimPassage: "Onset | Fast onset with succinylcholine",
                            },
                            {
                              id: "block",
                              title: "Depolarizing Block",
                              summary: "SCh causes depolarizing block.",
                              keyMechanism: "Sustained depolarization prevents repolarization.",
                              commonMisconception: "It is competitive.",
                              verbatimPassage: "Block | Depolarizing sustained endplate block",
                            },
                          ],
                          edges: [
                            { from: "onset", to: "block", relation: "extends" },
                            { from: "onset", to: "alpha", relation: "requires" },
                          ],
                        },
                      ],
                    }),
                  },
                },
              ],
              usage: { prompt_tokens: 40 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    chapter: "Exam Answers",
                    author: "",
                    year: "",
                    topics: [
                      {
                        title: "Nasal Decongestants",
                        question: "How do nasal decongestants act?",
                        fromBook: true,
                        page: 2,
                        points: [
                          {
                            id: "alpha",
                            title: "Alpha Constriction",
                            summary: "Constricts mucosal vessels.",
                            keyMechanism: "Stimulates mucosal alpha receptors.",
                            commonMisconception: "Dilates vessels.",
                            verbatimPassage: "Nasal decongestants constrict mucosal alpha receptors.",
                          },
                          {
                            id: "rebound",
                            title: "Rebound Congestion",
                            summary: "Prolonged use causes rebound.",
                            keyMechanism: "Prolonged topical use leads to rebound congestion.",
                            commonMisconception: "Safe indefinitely.",
                            verbatimPassage: "Rebound congestion follows prolonged topical use.",
                          },
                        ],
                        edges: [],
                      },
                    ],
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 40 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      // Simulate failed question generation; points should receive fallback questions instead of dropping.
      return new Response(JSON.stringify({ error: { code: "err", message: "down" } }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const compiled = await compileGraph({
      title: "Exam Answers",
      pages: [s1Page, s2Page],
      language: "en-IN",
      sourceType: "pdf",
      retryDelayMs: 0,
    });

    expect(compiled.book.chapter).toBe("Exam Answers");
    expect(compiled.book.topics).toHaveLength(2);
    expect(compiled.book.nodes).toHaveLength(4);
    expect(compiled.book.droppedUngroundedCount).toBe(0);
    expect(compiled.book.edges).toEqual([
      {
        from: "t1_p1_onset",
        to: "t1_p2_block",
        relation: "extends",
      },
    ]);
    expect(compiled.book.nodes[0].questions.open).toContain("Fast Onset");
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

describe("points and questions", () => {
  it("marks against the book's own fact, never an instruction or outside knowledge", () => {
    const text = "Feature\tXylem\tPhloem\nDirection\tUpward only\tBoth ways";
    const pages: BookPage[] = [
      {
        page: 1,
        text,
        blocks: [
          {
            kind: "table",
            range: [0, text.length],
            headerRow: true,
            rows: [
              [[0, 7], [8, 13], [14, 20]],
              [[21, 30], [31, 42], [43, 52]],
            ],
          },
        ],
      },
    ];
    const row = { title: "Direction", keyMechanism: "Pressure flow.", verbatimPassage: "Upward only\tBoth ways" };
    expect(factFor(row, pages)).toEqual({ title: "Direction", fact: "Xylem: Upward only. Phloem: Both ways." });

    const line = "Water shortage closes the stomata, which cuts off the supply of carbon dioxide.";
    const point = { title: "Water", verbatimPassage: line };
    expect(factFor({ ...point, keyMechanism: "Explain how water limits the rate." }).fact).toBe(line);
    expect(factFor({ ...point, keyMechanism: "It slows the Calvin cycle in chloroplasts." }).fact).toBe(line);
    const own = "Water shortage closes stomata, cutting off carbon dioxide.";
    expect(factFor({ ...point, keyMechanism: own }).fact).toBe(own);
  });

  it("keeps the finished topics when a reply is cut off", () => {
    const cut = parseCutJson('{"chapter":"A","topics":[{"title":"One","points":[{"id":"a"}]},{"title":"Tw');
    expect(cut).toEqual({ value: { chapter: "A", topics: [{ title: "One", points: [{ id: "a" }] }] }, cut: true });
  });

  it("does not hand over the points in the question", () => {
    expect(withoutHints("How do C3 and C4 plants differ in terms of enzyme, first product and examples?")).toBe(
      "How do C3 and C4 plants differ?",
    );
    expect(withoutHints("Why do seeds stay dormant?")).toBe("Why do seeds stay dormant?");
  });

  it("can ask about a table without the model", () => {
    const rows = [["Feature", "Xylem", "Phloem"], ["Direction", "Upward only", "Both ways"], ["Cells", "Dead and hollow", "Alive, no nucleus"]];
    let text = "1. Xylem vs phloem\n\n";
    const start = text.length;
    const ranges = rows.map((row) => {
      const cells = row.map((value): [number, number] => {
        const from = text.length;
        text += `${value}\t`;
        return [from, from + value.length];
      });
      text = `${text.slice(0, -1)}\n`;
      return cells;
    });
    const page: BookPage = {
      page: 3,
      text,
      blocks: [
        { kind: "heading", range: [0, 18], level: 2 },
        { kind: "table", range: [start, text.length - 1], headerRow: true, rows: ranges },
      ],
    };
    const topic = topicFromTable(page, "en-IN");
    expect(topic?.title).toBe("Xylem vs phloem");
    expect(topic?.question).toBe("How do Xylem and Phloem differ?");
    expect(topic?.points.map((p) => p.title)).toEqual(["Direction", "Cells"]);

    // The model left a row out and quoted one cell. Every row comes back whole.
    const part = topic!.points[0];
    const last = part.verbatimPassage.split("\t").pop()!;
    const [full] = completeTables([{ ...topic!, points: [{ ...part, verbatimPassage: last }, topic!.points[1]] }], [page]);
    expect(full.points[0].verbatimPassage).toBe(part.verbatimPassage);
    expect(full.points).toHaveLength(topic!.points.length);

    // What the text beside the table says stays in the question.
    const beside = { ...part, id: "beside", title: "Beside", verbatimPassage: "Both tissues run side by side through the stem." };
    const [both] = completeTables([{ ...topic!, points: [...topic!.points, beside] }], [page]);
    expect(both.points.map((p) => p.id)).toContain("beside");
  });

  it("keeps page numbers when a page fails, and says which one", () => {
    const page = (n: number) => ({ page_num: n, blocks: [{ text: `Words of page ${n}`, layout_tag: "paragraph", reading_order: 1 }] });
    const results = { job_id: "j", status: "partially_completed", usage: { pages_failed: 1 }, documents: [{ page_count: 3, pages: [page(1), page(3)] }] };
    const { pages, failed } = extractPages(results);
    expect(pages.map((p) => p.page)).toEqual([1, 3]);
    expect(failed).toEqual([2]);
  });

  it("asks again for a heading the model skipped, and keeps book order", async () => {
    process.env.SARVAM_API_KEY = "sk-test-missed";
    const heads = ["Seeds", "Roots", "Leaves"];
    const facts: Record<string, string[]> = {
      Seeds: ["A hard coat keeps out water until winter has passed.", "Abscisic acid holds the embryo back.", "Gibberellin lets it grow once the soil is warm enough."],
      Roots: ["Fine hairs widen the surface that drinks from the soil.", "The cap shields the tip as it pushes down.", "Older parts store starch and anchor the whole plant firmly."],
      Leaves: ["Pores underneath open in light and close in drought.", "A waxy skin slows the loss of moisture.", "Flat blades catch more sun than narrow ones would manage."],
    };
    const line = (head: string, n: number) => facts[head][n - 1];
    let text = "";
    const blocks: NonNullable<BookPage["blocks"]> = [];
    for (const head of heads) {
      const body = [1, 2, 3].map((n) => line(head, n)).join(" ");
      blocks.push({ kind: "heading", range: [text.length, text.length + head.length], level: 2 });
      text += `${head}\n\n`;
      blocks.push({ kind: "text", range: [text.length, text.length + body.length] });
      text += `${body}\n\n`;
    }
    const topic = (head: string) => ({
      title: head,
      question: `What are ${head.toLowerCase()} like?`,
      fromBook: false,
      page: 1,
      points: [1, 2].map((n) => ({ id: `p${n}`, title: `Point ${n}`, keyMechanism: line(head, n), commonMisconception: "", verbatimPassage: line(head, n) })),
      edges: [],
    });
    let topicCalls = 0;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.response_format.json_schema.name !== "book_section_topics") return new Response("{}", { status: 400 });
      topicCalls += 1;
      const { headings } = JSON.parse(body.messages[1].content) as { headings: string[] };
      // The whole page comes back with only its last heading. One heading alone comes back in full.
      const topics = [topic(headings[headings.length - 1])];
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify({ chapter: "", author: "", year: "", topics }) } }], usage: {} }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }));
    const { book } = await compileGraph({ title: "Plants", pages: [{ page: 1, text, blocks }], language: "en-IN", sourceType: "pdf", retryDelayMs: 0 });
    expect(book.topics?.map((t) => t.title)).toEqual(heads);
    expect(topicCalls).toBe(3);
  });

  it("stops compileGraph immediately on 402 out-of-credit without splitting or filling missed parts", async () => {
    process.env.SARVAM_API_KEY = "sk-test-credit";
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({ error: { code: "insufficient_quota_error", message: "No credits" } }), {
        status: 402,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", mockFetch);

    const pages: BookPage[] = Array.from({ length: 3 }, (_, i) => ({
      page: i + 1,
      text: `Section ${i + 1} content. ${"word ".repeat(1_400)}`,
    }));

    await expect(
      compileGraph({ title: "Long Book", pages, language: "en-IN", sourceType: "pdf", retryDelayMs: 0 }),
    ).rejects.toBeInstanceOf(OutOfCreditError);
    // At most the first wave of 3 sections; no half-splits and no fillMissedParts retries.
    expect(mockFetch.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("batches 12 points into a single question-generation request", async () => {
    process.env.SARVAM_API_KEY = "sk-test-batch";
    const lines = [
      "Glaciers carve deep valleys slowly across alpine mountain slopes.",
      "Volcanic basalt cools rapidly beside oceanic spreading ridges.",
      "Desert dunes migrate steadily downwind under shifting gusts.",
      "Coral reefs shelter vibrant tropical fish near shallow lagoons.",
      "Monsoon rains nourish rice paddies throughout coastal deltas.",
      "Tidal currents mix salty estuary water inside sheltered bays.",
      "Lightning splits nitrogen molecules high above storm clouds.",
      "Redwood trunks transport sap upward past towering canopies.",
      "Fungi decompose fallen oak timber beneath mossy forest floors.",
      "Migratory cranes navigate vast wetlands following seasonal winds.",
      "Beavers construct wooden dams blocking rushing highland streams.",
      "Honeybees pollinate wild clover blossoms throughout sunny meadows.",
    ];
    const page: BookPage = { page: 1, text: lines.join("\n\n") };
    const topicNames = ["Landforms", "Waterways", "Ecosystems"];
    const topics = topicNames.map((title, t) => ({
      title,
      question: `What shapes ${title.toLowerCase()}?`,
      fromBook: false,
      page: 1,
      points: [0, 1, 2, 3].map((p) => {
        const line = lines[t * 4 + p];
        return {
          id: `p_${t}_${p}`,
          title: `Idea ${t * 4 + p + 1}`,
          keyMechanism: line,
          commonMisconception: `Opposite of ${t * 4 + p + 1}.`,
          verbatimPassage: line,
        };
      }),
      edges: [],
    }));
    let questionCalls = 0;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        response_format: { json_schema: { name: string } };
        messages: { content: string }[];
      };
      if (body.response_format.json_schema.name === "book_section_topics") {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify({ chapter: "", author: "", year: "", topics }) } }], usage: {} }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      questionCalls += 1;
      const req = JSON.parse(body.messages[1].content) as { ideas: { id: string }[] };
      return new Response(
        JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                items: req.ideas.map(({ id }) => ({
                  id,
                  open: `How does ${id} work?`,
                  narrower: `Why does ${id} happen?`,
                  devil: `When would ${id} break?`,
                  fresh: `Where else does ${id} apply?`,
                })),
              }),
            },
          }],
          usage: {},
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }));

    const { book } = await compileGraph({ title: "Twelve", pages: [page], language: "en-IN", sourceType: "text", retryDelayMs: 0 });
    expect(book.nodes).toHaveLength(12);
    expect(questionCalls).toBe(1);
  });
});