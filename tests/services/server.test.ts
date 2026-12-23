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

import { checkRateLimit, RATE_LIMITS, resetRateLimits } from "@/lib/server/rateLimit";
import { createSampleBookLoader } from "@/lib/server/resolveBook";
import {
  BookIdSchema,
  CompileRequestSchema,
  JobIdSchema,
  MAX_CHAPTER_CHARS,
  MAX_FILE_BYTES,
  MAX_PAGES,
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

  it("enforces 20-page and 60,000-character chapter limits", () => {
    const twentyPages = Array.from({ length: MAX_PAGES }, (_, i) => ({ page: i + 1, text: "hi" }));
    expect(
      CompileRequestSchema.safeParse({
        title: "Book",
        pages: twentyPages,
        language: "en-IN",
        sourceType: "pdf",
      }).success,
    ).toBe(true);

    const twentyOne = [...twentyPages, { page: 21, text: "extra" }];
    expect(
      CompileRequestSchema.safeParse({
        title: "Book",
        pages: twentyOne,
        language: "en-IN",
        sourceType: "pdf",
      }).success,
    ).toBe(false);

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
    expect(RATE_LIMITS.compile.limit).toBe(5);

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

    for (let i = 0; i < 5; i += 1) {
      expect(checkRateLimit("compile", "1.2.3.4", t0).allowed).toBe(true);
    }
    expect(checkRateLimit("compile", "1.2.3.4", t0).allowed).toBe(false);
  });
});
