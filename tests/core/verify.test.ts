import { describe, expect, it } from "vitest";
import type { BookPage, ConceptEdge, ConceptNode } from "@/lib/types";
import { topoOrder } from "@/lib/graph/dag";
import { applyTitleEcho, CHEAT_THRESHOLD } from "@/lib/verify/antiCheat";
import { findPassage, groundGraph, normalizeText } from "@/lib/verify/grounding";
import { isVerbatim, splitSentences } from "@/lib/verify/quotes";
import { createHindiGraph, createSampleGraph, makeScored } from "./fixture";

describe("grounding: normalizeText and findPassage", () => {
  it("normalizes quotes, whitespace, hyphen line breaks, case, and NFC Indic text", () => {
    const raw = "  The \u201cflywheel\u201d\tof\nplasti-\n  city and \u2018habit\u2019  ";
    expect(normalizeText(raw)).toBe('the "flywheel" of plasticity and \'habit\'');

    // Decomposed ka + nukta (\u0915\u093c) normalizes to NFC (\u0958) while preserving matras.
    const nfdHindi = "\u0915\u093c\u093f\u0924\u093e\u092c   \u0914\u0930\n\u092e\u0928\u0941\u0937\u094d\u092f";
    const nfcHindi = "\u0958\u093f\u0924\u093e\u092c \u0914\u0930 \u092e\u0928\u0941\u0937\u094d\u092f";
    expect(normalizeText(nfdHindi)).toBe(normalizeText(nfcHindi));
    expect(normalizeText("मनुष्य की प्रवृत्ति")).toBe("मनुष्य की प्रवृत्ति");
  });

  it("maps OCR hyphen line wrap and curly quotes back to the exact original slice in the page", () => {
    const pages: BookPage[] = [
      {
        page: 4,
        text: "Intro text. The phenomena of habit are due to the plasti-\n  city of organic materials. End.",
      },
      {
        page: 5,
        text: "Habit is the \u201cflywheel of society\u201d and its \u2018most precious\u2019 conservative agent.",
      },
    ];

    const wrapMatch = findPassage(
      "The phenomena of habit are due to the plasticity of organic materials.",
      pages
    );
    expect(wrapMatch).not.toBeNull();
    expect(wrapMatch?.page).toBe(4);
    expect(wrapMatch?.exact).toBe(true);
    expect(wrapMatch?.text).toBe(
      "The phenomena of habit are due to the plasti-\n  city of organic materials."
    );
    expect(pages[0].text.includes(wrapMatch!.text)).toBe(true);

    const quoteMatch = findPassage(
      'Habit is the "flywheel of society" and its \'most precious\' conservative agent.',
      pages
    );
    expect(quoteMatch).not.toBeNull();
    expect(quoteMatch?.page).toBe(5);
    expect(quoteMatch?.exact).toBe(true);
    expect(quoteMatch?.text).toBe(
      "Habit is the \u201cflywheel of society\u201d and its \u2018most precious\u2019 conservative agent."
    );
    expect(pages[1].text.includes(quoteMatch!.text)).toBe(true);
  });

  it("matches Hindi text with combining marks and maps NFD/NFC offsets back cleanly", () => {
    const pageText =
      "पहला वाक्य। \u0915\u093c\u093f\u0924\u093e\u092c पढ़ने से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है। अंतिम वाक्य।";
    const pages: BookPage[] = [{ page: 7, text: pageText }];
    const nfcQuery = "\u0958\u093f\u0924\u093e\u092c पढ़ने से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है।";

    const match = findPassage(nfcQuery, pages);
    expect(match).not.toBeNull();
    expect(match?.page).toBe(7);
    expect(match?.exact).toBe(true);
    expect(pageText.includes(match!.text)).toBe(true);
    expect(match?.text).toBe(
      "\u0915\u093c\u093f\u0924\u093e\u092c पढ़ने से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है।"
    );
  });

  it("prefers exact match on a later page over fuzzy match on an earlier page", () => {
    const pages: BookPage[] = [
      {
        page: 1,
        text: "One two three four five six seven eight nine ten eleven twelve thirteem fourteen.",
      },
      {
        page: 2,
        text: "One two three four five six seven eight nine ten eleven twelve thirteen fourteen.",
      },
    ];
    const query =
      "One two three four five six seven eight nine ten eleven twelve thirteen fourteen.";
    const match = findPassage(query, pages);
    expect(match).not.toBeNull();
    expect(match?.page).toBe(2);
    expect(match?.exact).toBe(true);
  });

  it("falls back to >= 0.92 ordered token overlap for minor OCR glitches and rejects low overlap or scrambled order", () => {
    const pages: BookPage[] = [
      {
        page: 3,
        text: "Preface. A path once traversed by a nerve current might be expected to follow the l4w of most paths we know. Tail.",
      },
    ];

    // 19 of 20 tokens match in order (0.95 >= 0.92).
    const ocrQuery =
      "A path once traversed by a nerve current might be expected to follow the law of most paths we know.";
    const fuzzy = findPassage(ocrQuery, pages);
    expect(fuzzy).not.toBeNull();
    expect(fuzzy?.exact).toBe(false);
    expect(fuzzy?.page).toBe(3);
    expect(pages[0].text.includes(fuzzy!.text)).toBe(true);
    expect(fuzzy?.text).toContain("l4w");

    // Only 4 of 5 tokens match (0.80 < 0.92) -> null.
    expect(findPassage("A path once walked by", pages)).toBeNull();

    // Scrambled token order fails ordered LCS overlap.
    const scrambled =
      "know we paths most of law the follow to expected be might current nerve a by traversed once path A";
    expect(findPassage(scrambled, pages)).toBeNull();
  });
});

describe("grounding: groundGraph", () => {
  it("drops ungrounded and too-short nodes, cleans edges, replaces passages, sets depths, and breaks cycles", () => {
    const sample = createSampleGraph();
    const ungroundedNode: ConceptNode = {
      ...sample.nodes[0],
      id: "n_fake",
      verbatimPassage: "This sentence never appears anywhere in the source chapter text.",
      grounded: true,
      pageNumber: 99,
      depth: 5,
    };
    const shortNode: ConceptNode = {
      ...sample.nodes[0],
      id: "n_short",
      verbatimPassage: "Habit simplifies.",
      grounded: true,
      pageNumber: 2,
      depth: 0,
    };

    const rawNodes: ConceptNode[] = [
      {
        ...sample.nodes[0],
        // Clean query without OCR line break should get replaced by the exact slice from page 1.
        verbatimPassage:
          "The phenomena of habit in living beings are due to the plasticity of the organic materials of which their bodies are composed.",
        grounded: false,
        pageNumber: null,
        depth: 99,
      },
      { ...sample.nodes[1], grounded: false, pageNumber: null, depth: 99 },
      { ...sample.nodes[2], grounded: false, pageNumber: null, depth: 99 },
      { ...sample.nodes[3], grounded: false, pageNumber: null, depth: 99 },
      ungroundedNode,
      shortNode,
    ];

    const rawEdges: ConceptEdge[] = [
      { from: "n_plasticity", to: "n_pathways", relation: "requires" },
      { from: "n_pathways", to: "n_automaticity", relation: "requires" },
      // Cycle back-edge with lower priority ("contrasts") should be dropped, not the "requires" edges.
      { from: "n_automaticity", to: "n_plasticity", relation: "contrasts" },
      // Valid edge hanging off the cycle must survive.
      { from: "n_pathways", to: "n_attention", relation: "extends" },
      // Self-loop and edges touching dropped nodes must disappear.
      { from: "n_plasticity", to: "n_plasticity", relation: "requires" },
      { from: "n_fake", to: "n_plasticity", relation: "requires" },
      { from: "n_plasticity", to: "n_short", relation: "extends" },
    ];

    const snapshot = JSON.stringify({ rawNodes, rawEdges });
    const result = groundGraph({ nodes: rawNodes, edges: rawEdges }, sample.pages);

    // Input must never be mutated.
    expect(JSON.stringify({ rawNodes, rawEdges })).toBe(snapshot);

    expect(result.dropped).toEqual(["n_fake", "n_short"]);
    expect(result.nodes.map((n) => n.id)).toEqual([
      "n_plasticity",
      "n_pathways",
      "n_automaticity",
      "n_attention",
    ]);

    const plasticity = result.nodes.find((n) => n.id === "n_plasticity")!;
    expect(plasticity.grounded).toBe(true);
    expect(plasticity.pageNumber).toBe(1);
    expect(plasticity.depth).toBe(0);
    expect(plasticity.verbatimPassage).toContain("plasti-\ncity");
    expect(sample.pages[0].text.includes(plasticity.verbatimPassage)).toBe(true);

    const pathways = result.nodes.find((n) => n.id === "n_pathways")!;
    const automaticity = result.nodes.find((n) => n.id === "n_automaticity")!;
    const attention = result.nodes.find((n) => n.id === "n_attention")!;
    expect(pathways.depth).toBe(1);
    expect(automaticity.depth).toBe(2);
    expect(attention.depth).toBe(2);

    // Cycle back-edge dropped; valid edge to n_attention preserved; resulting graph is a DAG.
    expect(
      result.edges.some((e) => e.from === "n_automaticity" && e.to === "n_plasticity")
    ).toBe(false);
    expect(
      result.edges.some((e) => e.from === "n_pathways" && e.to === "n_attention")
    ).toBe(true);
    expect(topoOrder(result)).toHaveLength(result.nodes.length);
  });
});

describe("antiCheat: applyTitleEcho and CHEAT_THRESHOLD", () => {
  it("exports CHEAT_THRESHOLD = 0.65", () => {
    expect(CHEAT_THRESHOLD).toBe(0.65);
  });

  it("caps explained at 0.25 when fewer than 8 distinct non-title content words are present", () => {
    const graph = createSampleGraph();
    const node = graph.nodes[0]; // "Organic Plasticity"
    const raw = makeScored(node.id, { explained: 0.85, mentioned: 0.1, absent: 0.05 });

    // Repeating title + filler + same word many times (< 8 distinct non-title content words).
    const echo = "Organic plasticity is important important important organic plasticity.";
    const capped = applyTitleEcho(echo, node, raw);

    expect(capped.explained).toBe(0.25);
    expect(capped.mentioned).toBeCloseTo(0.7, 6);
    expect(capped.explained + capped.mentioned + capped.contradicted + capped.absent).toBeCloseTo(1, 6);
    expect(capped.capped).toBe(true);
    // Input score not mutated.
    expect(raw.explained).toBe(0.85);
    expect(raw.capped).toBeUndefined();
  });

  it("does not cap genuine explanations with 8+ distinct non-title content words in English or Hindi", () => {
    const enGraph = createSampleGraph();
    const enNode = enGraph.nodes[0];
    const enScore = makeScored(enNode.id, { explained: 0.88, mentioned: 0.08, absent: 0.04 });
    const enRes = applyTitleEcho(
      "Living tissue yields gradually under repeated signals while holding its new physical structure over long periods.",
      enNode,
      enScore
    );
    expect(enRes.explained).toBe(0.88);
    expect(enRes.capped).toBeUndefined();

    const hiGraph = createHindiGraph();
    const hiNode = hiGraph.nodes[0];
    const hiScore = makeScored(hiNode.id, { explained: 0.86, mentioned: 0.1, absent: 0.04 });
    const hiEcho = applyTitleEcho("अभ्यास की प्रवृत्ति बहुत अच्छी बात है", hiNode, hiScore);
    expect(hiEcho.explained).toBe(0.25);
    expect(hiEcho.capped).toBe(true);

    const hiReal = applyTitleEcho(
      "लगातार दोहराने से मस्तिष्क भीतर मजबूत संस्कार बनते जिससे कठिन काम सरल लगकर थकान घटती",
      hiNode,
      hiScore
    );
    expect(hiReal.explained).toBe(0.86);
    expect(hiReal.capped).toBeUndefined();
  });

  it("lets a short fact be told in few words, but not by its title alone", () => {
    const base = createSampleGraph().nodes[0];
    const node = { ...base, title: "Dantrolene", keyMechanism: "Dantrolene blocks calcium release from the sarcoplasmic reticulum." };
    const score = makeScored(node.id, { explained: 0.9, mentioned: 0.05, absent: 0.05 });
    expect(applyTitleEcho("Dantrolene stops calcium release in muscle", node, score).explained).toBe(0.9);
    expect(applyTitleEcho("It was about dantrolene", node, score).capped).toBe(true);
  });

  it("accepts a fact with one word of its own once that word is said", () => {
    const base = createSampleGraph().nodes[0];
    const node = { ...base, title: "Largest planet", keyMechanism: "Jupiter is the largest planet." };
    const score = makeScored(node.id, { explained: 0.95, mentioned: 0.03, absent: 0.02 });
    expect(applyTitleEcho("Jupiter is the largest planet.", node, score).explained).toBe(0.95);
    expect(applyTitleEcho("It was about the largest planet.", node, score).capped).toBe(true);
  });

  it("does not mark capped when explained is already at or below 0.25", () => {
    const node = createSampleGraph().nodes[0];
    const low = makeScored(node.id, { explained: 0.2, mentioned: 0.7, absent: 0.1 });
    const res = applyTitleEcho("Organic plasticity.", node, low);
    expect(res.explained).toBe(0.2);
    expect(res.capped).toBeUndefined();
  });
});

describe("quotes: splitSentences and isVerbatim", () => {
  it("splits English and Devanagari punctuation while preserving decimals and exact substrings", () => {
    const text =
      "Belief rose to 0.68 quickly. Did the channel widen? Yes! अभ्यास से प्रवृत्ति बनती है। कठिन काम सरल होता है॥";
    const parts = splitSentences(text);
    expect(parts).toEqual([
      "Belief rose to 0.68 quickly.",
      "Did the channel widen?",
      "Yes!",
      "अभ्यास से प्रवृत्ति बनती है।",
      "कठिन काम सरल होता है॥",
    ]);
    for (const piece of parts) {
      expect(text.includes(piece)).toBe(true);
      expect(isVerbatim(piece, text)).toBe(true);
    }
  });

  it("splits long unpunctuated English and Hindi speech near 25 words with every piece an exact substring", () => {
    const words = Array.from({ length: 60 }, (_, idx) => `word${idx + 1}`);
    const speech = words.join("  ");
    const chunks = splitSentences(speech);

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.length).toBeLessThanOrEqual(3);
    for (const chunk of chunks) {
      expect(speech.includes(chunk)).toBe(true);
      const count = chunk.split(/\s+/).length;
      expect(count).toBeGreaterThanOrEqual(15);
      expect(count).toBeLessThanOrEqual(36);
    }

    const hindiWords = Array.from({ length: 55 }, (_, idx) => `शब्द${idx + 1}`);
    const hindiSpeech = hindiWords.join(" ");
    const hindiChunks = splitSentences(hindiSpeech);
    expect(hindiChunks.length).toBeGreaterThanOrEqual(2);
    for (const chunk of hindiChunks) {
      expect(hindiSpeech.includes(chunk)).toBe(true);
    }
  });

  it("verifies verbatim spans strictly and rejects paraphrases or blank strings", () => {
    const transcript = "Repeated currents carve a wider nerve channel over time.";
    expect(isVerbatim("carve a wider nerve channel", transcript)).toBe(true);
    expect(isVerbatim("carve a bigger nerve channel", transcript)).toBe(false);
    expect(isVerbatim("", transcript)).toBe(false);
    expect(isVerbatim("   ", transcript)).toBe(false);
  });
});
