import type { BookGraph, ConceptNode, ScoredNode } from "@/lib/types";
import { findPassage } from "@/lib/verify/grounding";

/**
 * The one page Home asks a visitor to read: three lines of William James, each exactly as it stands in
 * the sample chapter. What a reader must explain is cut down to what these lines say, because nobody
 * should be marked against a page they were not shown.
 */
const LINES: { id: string; text: string; explains: string }[] = [
  {
    id: "strong-start",
    text: "in the acquisition of a new habit, or the leaving off of an old one, we must take care to launch ourselves with as strong and decided an initiative as possible.",
    explains: "A new habit should be started with the strongest and most decided push possible, not eased into.",
  },
  {
    id: "no-exception",
    text: "Never suffer an exception to occur till the new habit is securely rooted in your life. Each lapse is like the letting fall of a ball of string which one is carefully winding up; a single slip undoes more than a great many turns will wind again.",
    explains: "Until the habit is rooted no exception should be allowed, because one slip undoes more than many repetitions restore.",
  },
  {
    id: "act-on-resolve",
    text: "Seize the very first possible opportunity to act on every resolution you make",
    explains: "A resolution should be acted on at the very first opportunity, not saved for later.",
  },
];

const TOPIC = { id: "a-new-habit", title: "Starting a habit", question: "You want to start a new habit. What does James tell you to do?" };

/** A small chapter made of the sample's own pages, ideas and links. Null when a line is not in the sample word for word. */
export function homeBook(sample: BookGraph): BookGraph | null {
  const nodes: ConceptNode[] = [];
  for (const { id, text, explains } of LINES) {
    const node = sample.nodes.find((n) => n.id === id);
    const found = findPassage(text, sample.pages);
    if (!node || !found?.exact) return null;
    nodes.push({ ...node, verbatimPassage: text, keyMechanism: explains, pageNumber: found.page, depth: 0 });
  }
  const ids = new Set(nodes.map((n) => n.id));
  const used = new Set(nodes.map((n) => n.pageNumber));
  return {
    ...sample,
    id: "home-three-lines",
    chapter: "Habit, three lines",
    nodes,
    edges: sample.edges.filter((e) => ids.has(e.from) && ids.has(e.to)),
    pages: sample.pages.filter((p) => used.has(p.page)),
    topics: [{ ...TOPIC, fromBook: false, page: nodes[0].pageNumber ?? 1, nodeIds: nodes.map((n) => n.id) }],
    droppedUngroundedCount: 0,
  };
}

/** The drawn example. The answer and these scores were written for this page; the same code that marks a real turn marks this one. */
export const EXAMPLE = {
  answer: "Start the habit as strongly as you possibly can, do not ease into it. And if you miss a day it is fine, one slip does not matter, you just carry on tomorrow.",
  scored: [
    { nodeId: "strong-start", explained: 0.9, mentioned: 0.06, contradicted: 0, absent: 0.04, evidence: "Start the habit as strongly as you possibly can, do not ease into it." },
    { nodeId: "no-exception", explained: 0.02, mentioned: 0.05, contradicted: 0.9, absent: 0.03, evidence: "And if you miss a day it is fine, one slip does not matter, you just carry on tomorrow." },
    { nodeId: "act-on-resolve", explained: 0, mentioned: 0.04, contradicted: 0, absent: 0.96 },
  ] satisfies ScoredNode[],
};
