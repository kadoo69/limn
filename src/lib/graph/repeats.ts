import type { ConceptEdge, ConceptNode, Topic } from "@/lib/types";
import { extractContentWords } from "@/lib/verify/text";

const SAME_LINE = 0.7;
const SAME_FACT = 0.6;
const SAME_QUESTION = 0.6;
const MIN_POINTS = 2;
const MOST_POINTS = 6;

interface Chapter { topics: Topic[]; nodes: ConceptNode[]; edges: ConceptEdge[] }

const words = (text: string) => new Set(extractContentWords(text));
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;
/** How much of the shorter text is also in the longer one. */
const within = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  return shared(x, y) / Math.max(1, Math.min(x.size, y.size));
};
const alike = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  const both = shared(x, y);
  return both / Math.max(1, x.size + y.size - both);
};

/** Two rows of a table can read alike. Their first cell says which is which. */
const otherRow = (a: string, b: string) => a.includes("\t") && b.includes("\t") && a.split("\t")[0].trim() !== b.split("\t")[0].trim();
const sameLine = (a: ConceptNode, b: ConceptNode) => !otherRow(a.verbatimPassage, b.verbatimPassage) && within(a.verbatimPassage, b.verbatimPassage) >= SAME_LINE;
const samePoint = (a: ConceptNode, b: ConceptNode) => sameLine(a, b) && within(a.keyMechanism, b.keyMechanism) >= SAME_FACT;

const STRETCH = 3;

/**
 * One question is about one stretch of the chapter. A point matched to a line many pages away would be asked
 * about before the reader has got there, so it is left out.
 */
export function sameStretch(points: ConceptNode[]): ConceptNode[] {
  const pages = points.flatMap((p) => p.pageNumber ?? []).sort((a, b) => a - b);
  const middle = pages[Math.floor((pages.length - 1) / 2)];
  if (middle === undefined) return points;
  return points.filter((p) => p.pageNumber === null || Math.abs(p.pageNumber - middle) <= STRETCH);
}

/**
 * Sections are read apart, so two of them can ask nearly the same question. A question that stands on the same
 * lines as one beside it is joined to it, and a point is only listened for once.
 */
export function joinRepeats({ topics, nodes, edges }: Chapter): Chapter {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const kept: { topic: Topic; points: ConceptNode[] }[] = [];
  const fresh = (have: ConceptNode[], more: ConceptNode[]) =>
    more.reduce((all, point) => (all.some((p) => samePoint(p, point)) ? all : [...all, point]), have);

  for (const topic of topics) {
    const points = topic.nodeIds.flatMap((id) => byId.get(id) ?? []);
    const twin = kept.find((other) => {
      if (Math.abs(other.topic.page - topic.page) > 1) return false;
      // Two questions the book itself asks are both the book's to ask.
      if (other.topic.fromBook && topic.fromBook) return false;
      const lines = points.filter((p) => other.points.some((q) => sameLine(p, q))).length;
      return lines * 2 >= Math.min(points.length, other.points.length)
        || (lines > 0 && alike(other.topic.question, topic.question) >= SAME_QUESTION);
    });
    if (twin) {
      twin.points = fresh(twin.points, points).slice(0, Math.max(MOST_POINTS, twin.points.length));
      if (topic.fromBook) twin.topic = { ...twin.topic, title: topic.title, question: topic.question, fromBook: true };
      continue;
    }
    const own = fresh([], points);
    kept.push({ topic, points: own.length >= MIN_POINTS ? own : points });
  }

  const left = new Set(kept.flatMap((k) => k.points.map((p) => p.id)));
  const home = new Map(kept.flatMap((k) => k.points.map((p) => [p.id, k.topic.id])));
  return {
    topics: kept.map(({ topic, points }) => ({ ...topic, nodeIds: points.map((p) => p.id) })),
    nodes: kept.flatMap((k) => k.points),
    edges: edges.filter((e) => left.has(e.from) && left.has(e.to) && home.get(e.from) === home.get(e.to)),
  };
}
