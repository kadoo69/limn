import type { BookGraph, ConceptNode, NodeBelief, SessionState, Topic } from "@/lib/types";
import { initBeliefs } from "./bayesian";

export const MAX_TOPIC_TURNS = 3;

const DERIVED_TOPIC_TARGET_SIZE = 5;

export interface TopicProgress {
  covered: number;
  touched: number;
  disputed: number;
  total: number;
  done: boolean;
}

/** Returns book.topics, or derives reading-order topics (~5 points each) for older saved chapters. */
export function topicsOf(book: BookGraph): Topic[] {
  const nodeById = new Map<string, ConceptNode>(book.nodes.map((node) => [node.id, node]));

  if (book.topics && book.topics.length > 0) {
    const valid: Topic[] = [];
    for (const topic of book.topics) {
      const nodeIds = topic.nodeIds.filter((id) => nodeById.has(id));
      if (nodeIds.length === 0) continue;
      valid.push({
        ...topic,
        nodeIds,
      });
    }
    if (valid.length > 0) {
      return valid;
    }
  }

  if (book.nodes.length === 0) {
    return [];
  }

  const ordered = book.nodes
    .map((node, index) => ({ node, index }))
    .sort((a, b) => {
      const pageA = a.node.pageNumber ?? Number.POSITIVE_INFINITY;
      const pageB = b.node.pageNumber ?? Number.POSITIVE_INFINITY;
      if (pageA !== pageB) return pageA - pageB;
      return a.index - b.index;
    })
    .map((entry) => entry.node);

  // Split evenly into groups of at most 5 so there is no tiny trailing orphan topic.
  const groupCount = Math.max(1, Math.ceil(ordered.length / DERIVED_TOPIC_TARGET_SIZE));
  const baseSize = Math.floor(ordered.length / groupCount);
  const remainder = ordered.length % groupCount;

  const derived: Topic[] = [];
  let offset = 0;
  for (let i = 0; i < groupCount; i += 1) {
    const size = baseSize + (i < remainder ? 1 : 0);
    const slice = ordered.slice(offset, offset + size);
    offset += size;
    const first = slice[0];
    if (!first) continue;

    derived.push({
      id: `topic_${i + 1}`,
      title: first.title,
      question: first.questions.open,
      fromBook: false,
      page: first.pageNumber ?? book.pages[0]?.page ?? 1,
      nodeIds: slice.map((n) => n.id),
    });
  }

  return derived;
}

export function findTopic(book: BookGraph, topicId: string | null | undefined): Topic | null {
  if (!topicId) return null;
  const topics = topicsOf(book);
  return topics.find((t) => t.id === topicId) ?? null;
}

/** Returns the same book narrowed to one topic's nodes (in topic order) and internal edges. */
export function topicView(book: BookGraph, topicId: string): BookGraph {
  const topic = findTopic(book, topicId);
  if (!topic) {
    return {
      ...book,
      nodes: [],
      edges: [],
    };
  }

  const nodeById = new Map<string, ConceptNode>(book.nodes.map((node) => [node.id, node]));
  const topicIdSet = new Set<string>(topic.nodeIds);
  const nodes: ConceptNode[] = [];
  for (const id of topic.nodeIds) {
    const node = nodeById.get(id);
    if (node) {
      nodes.push(node);
    }
  }

  const edges = book.edges.filter((edge) => topicIdSet.has(edge.from) && topicIdSet.has(edge.to));

  return {
    ...book,
    nodes,
    edges,
  };
}

export function openTopic(
  book: BookGraph,
  session: SessionState,
  topicId: string
): SessionState {
  const defaults = initBeliefs(book);
  const beliefs: Record<string, NodeBelief> = {};
  for (const [id, entry] of Object.entries(defaults)) {
    beliefs[id] = session.beliefs[id] ? { ...session.beliefs[id] } : entry;
  }
  for (const [id, entry] of Object.entries(session.beliefs)) {
    if (!beliefs[id]) {
      beliefs[id] = { ...entry };
    }
  }

  return {
    ...session,
    beliefs,
    topicId,
    topicTurns: 0,
    currentAction: "diagnostic",
    currentNodeId: null,
    history: [...session.history],
  };
}

export function topicProgress(
  book: BookGraph,
  session: SessionState,
  topicId: string
): TopicProgress {
  const topic = findTopic(book, topicId);
  if (!topic) {
    return { covered: 0, touched: 0, disputed: 0, total: 0, done: true };
  }

  let covered = 0;
  let touched = 0;
  let disputed = 0;
  const total = topic.nodeIds.length;

  for (const nodeId of topic.nodeIds) {
    const b = session.beliefs[nodeId];
    const level = b?.level ?? 0;
    const status = b?.status ?? "unknown";
    if (status === "misconception") {
      disputed += 1;
    } else if (level >= 3) {
      covered += 1;
    } else if (level === 1 || level === 2) {
      touched += 1;
    }
  }

  const done = total === 0 || (covered === total && disputed === 0);
  return { covered, touched, disputed, total, done };
}

/** Returns the next topic in book order that still has points under level 3 (or disputed), wrapping round. */
export function nextTopic(book: BookGraph, session: SessionState): Topic | null {
  const topics = topicsOf(book);
  if (topics.length === 0) return null;

  const currentIndex = session.topicId
    ? topics.findIndex((t) => t.id === session.topicId)
    : -1;

  if (currentIndex === -1) {
    for (const topic of topics) {
      if (!topicProgress(book, session, topic.id).done) {
        return topic;
      }
    }
    return null;
  }

  for (let offset = 1; offset < topics.length; offset += 1) {
    const candidate = topics[(currentIndex + offset) % topics.length];
    if (!topicProgress(book, session, candidate.id).done) {
      return candidate;
    }
  }

  return null;
}
