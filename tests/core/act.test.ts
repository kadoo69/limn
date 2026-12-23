import type { BookGraph } from "@/lib/types";
import { describe, expect, it } from "vitest";
import {
  extractPageNumber,
  resolveDirectAct,
  resolvePrismAct,
  type PrismActDecision,
} from "@/lib/act/intent";
import { createSampleGraph } from "./fixture";

function makeDecision(overrides: Partial<PrismActDecision> = {}): PrismActDecision {
  return {
    kind: "none",
    kindProbability: 0.9,
    idea: "none",
    ideaProbability: 0.9,
    language: "none",
    languageProbability: 0.9,
    ...overrides,
  };
}

describe("voice act pure rules", () => {
  it("treats text over 25 words as an answer with no model call", () => {
    const longAnswer = Array.from({ length: 26 }, (_, i) => `word${i + 1}`).join(" ");
    expect(resolveDirectAct(longAnswer)).toEqual({
      handled: true,
      act: null,
      probability: 0,
    });
  });

  it("opens a page by number without a model, but leaves answers alone", () => {
    const book = { pages: [{ page: 3, text: "x" }], nodes: [], edges: [] } as unknown as BookGraph;
    for (const phrase of ["page 3 kholo", "open page 3", "Go to page three.", "पेज 3 खोलो"]) {
      expect(resolveDirectAct(phrase, { book })).toEqual({ handled: true, act: { op: "open_page", page: 3 }, probability: 1 });
    }
    expect(resolveDirectAct("page 9 kholo", { book })).toEqual({ handled: false });
    expect(resolveDirectAct("On page 3 he says habit saves effort", { book })).toEqual({ handled: false });
  });

  it("maps detectCommand shortcuts straight to acts and returns null for save_state", () => {
    expect(resolveDirectAct("bata do")).toEqual({
      handled: true,
      act: { op: "just_tell_me" },
      probability: 1,
    });
    expect(resolveDirectAct("harder")).toEqual({
      handled: true,
      act: { op: "harder" },
      probability: 1,
    });
    expect(resolveDirectAct("aasan karo")).toEqual({
      handled: true,
      act: { op: "easier" },
      probability: 1,
    });
    expect(resolveDirectAct("show progress")).toEqual({
      handled: true,
      act: { op: "finish" },
      probability: 1,
    });
    expect(resolveDirectAct("save state")).toEqual({
      handled: true,
      act: null,
      probability: 0,
    });
  });

  it("never treats chapter answers containing page or harder as commands", () => {
    const book = createSampleGraph();

    const pageAnswer = "The page gets worn in like a path";
    expect(resolveDirectAct(pageAnswer)).toEqual({ handled: false });
    expect(extractPageNumber(pageAnswer)).toBeNull();
    // Even if Prism misclassifies it as open_page, code refuses because no page number is present.
    expect(
      resolvePrismAct({
        text: pageAnswer,
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({ kind: "open_page", kindProbability: 0.95 }),
      }).act
    ).toBeNull();

    const harderAnswer = "habit makes it harder to stop";
    expect(resolveDirectAct(harderAnswer)).toEqual({ handled: false });
    expect(
      resolvePrismAct({
        text: harderAnswer,
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({ kind: "answer_about_chapter", kindProbability: 0.95 }),
      }).act
    ).toBeNull();
  });

  it("extracts page numbers from Hinglish, English words up to sixty, Devanagari digits, and Hindi words", () => {
    expect(extractPageNumber("page 3 kholo")).toBe(3);
    expect(extractPageNumber("turn to p. 12")).toBe(12);
    expect(extractPageNumber("open page twenty-four")).toBe(24);
    expect(extractPageNumber("page sixty")).toBe(60);
    expect(extractPageNumber("पृष्ठ २ खोलो")).toBe(2);
    expect(extractPageNumber("पेज १४")).toBe(14);
    expect(extractPageNumber("panna barah kholo")).toBe(12);
    expect(extractPageNumber("पन्ना तीन")).toBe(3);
    // A number not next to a page keyword is ignored.
    expect(extractPageNumber("there are 3 ideas on this page")).toBeNull();
  });

  it("resolves open_page for existing pages and returns null for a missing page", () => {
    const book = createSampleGraph(); // pages 1 and 2

    expect(
      resolvePrismAct({
        text: "पृष्ठ २ खोलो",
        book,
        currentNodeId: null,
        decision: makeDecision({ kind: "open_page", kindProbability: 0.91 }),
      })
    ).toEqual({ act: { op: "open_page", page: 2 }, probability: 0.91 });

    expect(
      resolvePrismAct({
        text: "page 9 kholo",
        book,
        currentNodeId: null,
        decision: makeDecision({ kind: "open_page", kindProbability: 0.95 }),
      }).act
    ).toBeNull();
  });

  it("resolves current to currentNodeId for show_idea and what_comes_before, and rejects null or unknown ids", () => {
    const book = createSampleGraph();

    expect(
      resolvePrismAct({
        text: "what comes before this?",
        book,
        currentNodeId: "n_pathways",
        decision: makeDecision({
          kind: "what_comes_before",
          kindProbability: 0.9,
          idea: "current",
          ideaProbability: 0.8,
        }),
      })
    ).toEqual({
      act: { op: "what_comes_before", nodeId: "n_pathways" },
      probability: 0.9,
    });

    expect(
      resolvePrismAct({
        text: "Show me where he says that",
        book,
        currentNodeId: null,
        decision: makeDecision({
          kind: "show_idea",
          kindProbability: 0.9,
          idea: "current",
          ideaProbability: 0.85,
        }),
      }).act
    ).toBeNull();

    expect(
      resolvePrismAct({
        text: "show that idea",
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({
          kind: "show_idea",
          kindProbability: 0.9,
          idea: "n_missing",
          ideaProbability: 0.85,
        }),
      }).act
    ).toBeNull();
  });

  it("resolves read_in for Hinglish language requests and rejects none or unknown languages", () => {
    const book = createSampleGraph();

    expect(
      resolvePrismAct({
        text: "isko Hindi mein dikhao",
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({
          kind: "read_in",
          kindProbability: 0.92,
          language: "hi-IN",
          languageProbability: 0.88,
        }),
      })
    ).toEqual({ act: { op: "read_in", lang: "hi-IN" }, probability: 0.92 });

    expect(
      resolvePrismAct({
        text: "read this in French",
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({
          kind: "read_in",
          kindProbability: 0.92,
          language: "fr-FR",
          languageProbability: 0.9,
        }),
      }).act
    ).toBeNull();
  });

  it("requires kind probability >= 0.8 and idea or language probability >= 0.6", () => {
    const book = createSampleGraph();

    expect(
      resolvePrismAct({
        text: "page 2 kholo",
        book,
        currentNodeId: null,
        decision: makeDecision({ kind: "open_page", kindProbability: 0.79 }),
      }).act
    ).toBeNull();

    expect(
      resolvePrismAct({
        text: "show plasticity",
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({
          kind: "show_idea",
          kindProbability: 0.88,
          idea: "n_plasticity",
          ideaProbability: 0.59,
        }),
      }).act
    ).toBeNull();

    expect(
      resolvePrismAct({
        text: "isko Tamil mein dikhao",
        book,
        currentNodeId: "n_plasticity",
        decision: makeDecision({
          kind: "read_in",
          kindProbability: 0.88,
          language: "ta-IN",
          languageProbability: 0.59,
        }),
      }).act
    ).toBeNull();
  });

  it("handles Devanagari page commands with page bridge words", () => {
    const book = createSampleGraph();
    expect(extractPageNumber("पेज नंबर १ खोलो")).toBe(1);
    expect(
      resolvePrismAct({
        text: "पेज नंबर १ खोलो",
        book,
        currentNodeId: null,
        decision: makeDecision({ kind: "open_page", kindProbability: 0.85 }),
      })
    ).toEqual({ act: { op: "open_page", page: 1 }, probability: 0.85 });
  });
});