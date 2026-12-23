import type { BookGraph, ConceptNode, Lang, SessionState } from "../types";
import { extractContentWords } from "../verify/text";
import { childrenOf, parentsOf } from "./dag";
import { findTopic } from "./topics";

const CROSS_SCRIPT_LIMIT = 20;
const MAX_TOPIC_CANDIDATES = 8;

type ScriptName =
  | "latin"
  | "devanagari"
  | "bengali"
  | "gurmukhi"
  | "gujarati"
  | "odia"
  | "tamil"
  | "telugu"
  | "kannada"
  | "malayalam";

function scriptForLanguage(lang: Lang): ScriptName {
  switch (lang) {
    case "en-IN":
      return "latin";
    case "hi-IN":
    case "mr-IN":
      return "devanagari";
    case "bn-IN":
      return "bengali";
    case "pa-IN":
      return "gurmukhi";
    case "gu-IN":
      return "gujarati";
    case "od-IN":
      return "odia";
    case "ta-IN":
      return "tamil";
    case "te-IN":
      return "telugu";
    case "kn-IN":
      return "kannada";
    case "ml-IN":
      return "malayalam";
  }
}

function classifyCodePoint(cp: number): ScriptName | null {
  if ((cp >= 0x0041 && cp <= 0x005a) || (cp >= 0x0061 && cp <= 0x007a) || (cp >= 0x00c0 && cp <= 0x024f)) {
    return "latin";
  }
  if (cp >= 0x0900 && cp <= 0x097f) return "devanagari";
  if (cp >= 0x0980 && cp <= 0x09ff) return "bengali";
  if (cp >= 0x0a00 && cp <= 0x0a7f) return "gurmukhi";
  if (cp >= 0x0a80 && cp <= 0x0aff) return "gujarati";
  if (cp >= 0x0b00 && cp <= 0x0b7f) return "odia";
  if (cp >= 0x0b80 && cp <= 0x0bff) return "tamil";
  if (cp >= 0x0c00 && cp <= 0x0c7f) return "telugu";
  if (cp >= 0x0c80 && cp <= 0x0cff) return "kannada";
  if (cp >= 0x0d00 && cp <= 0x0d7f) return "malayalam";
  return null;
}

function scriptCounts(text: string): { total: number; counts: Map<ScriptName, number> } {
  const counts = new Map<ScriptName, number>();
  let total = 0;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i);
    if (cp === undefined) break;
    i += cp > 0xffff ? 2 : 1;
    const script = classifyCodePoint(cp);
    if (script !== null) {
      total += 1;
      counts.set(script, (counts.get(script) ?? 0) + 1);
    }
  }
  return { total, counts };
}

function hasScriptMismatch(transcript: string, graph: BookGraph): boolean {
  const { total, counts } = scriptCounts(transcript);
  if (total === 0) return false;

  const bookScript = scriptForLanguage(graph.language);
  const matchingCount = counts.get(bookScript) ?? 0;
  const nonMatchingCount = total - matchingCount;

  // Treat mixed or foreign-script transcripts (e.g. Devanagari on an English book, or Hinglish on a Hindi book) as script mismatch.
  return nonMatchingCount / total >= 0.25;
}

function isUnmastered(session: SessionState, nodeId: string): boolean {
  const b = session.beliefs[nodeId];
  if (!b) return true;
  if (b.status === "misconception") return true;
  return b.level < 4 && b.status !== "mastered";
}

function lexicalScore(transcriptWords: Set<string>, node: ConceptNode): number {
  if (transcriptWords.size === 0) return 0;

  let score = 0;
  const titleWords = new Set<string>(extractContentWords(node.title));
  for (const w of titleWords) {
    if (transcriptWords.has(w)) score += 2;
  }

  const bodyWords = new Set<string>(
    extractContentWords(`${node.summary} ${node.keyMechanism} ${node.commonMisconception}`)
  );
  for (const w of bodyWords) {
    if (!titleWords.has(w) && transcriptWords.has(w)) {
      score += 1;
    }
  }

  return score;
}

export function pickCandidates(
  graph: BookGraph,
  session: SessionState,
  transcript: string,
  k = 10
): string[] {
  if (k <= 0 || graph.nodes.length === 0) {
    return [];
  }

  const nodeIds = new Set<string>(graph.nodes.map((n) => n.id));

  // Inside a topic, score all of that topic's points at once (never more than 8) instead of lexical filtering.
  if (session.topicId) {
    const topic = findTopic(graph, session.topicId);
    if (topic) {
      const topicIds: string[] = [];
      const seenTopic = new Set<string>();
      for (const id of topic.nodeIds) {
        if (seenTopic.has(id) || !nodeIds.has(id)) continue;
        seenTopic.add(id);
        topicIds.push(id);
        if (topicIds.length >= MAX_TOPIC_CANDIDATES) break;
      }
      return topicIds;
    }
  }

  const selected: string[] = [];
  const seen = new Set<string>();

  const add = (id: string | null | undefined, limit: number): void => {
    if (!id || seen.has(id) || !nodeIds.has(id) || selected.length >= limit) return;
    seen.add(id);
    selected.push(id);
  };

  const crossScript = hasScriptMismatch(transcript, graph);
  const limit = crossScript ? Math.min(CROSS_SCRIPT_LIMIT, graph.nodes.length) : Math.min(k, graph.nodes.length);

  // 1. Current idea and its immediate neighbors.
  if (session.currentNodeId && nodeIds.has(session.currentNodeId)) {
    add(session.currentNodeId, limit);
    for (const parentId of parentsOf(graph, session.currentNodeId)) {
      add(parentId, limit);
    }
    for (const childId of childrenOf(graph, session.currentNodeId)) {
      add(childId, limit);
    }
  }

  // 2. Lexical matches (meaningful only when scripts match).
  if (!crossScript && transcript.trim().length > 0) {
    const transcriptWords = new Set<string>(extractContentWords(transcript));
    const scoredNodes: { id: string; score: number; order: number }[] = [];
    for (let i = 0; i < graph.nodes.length; i += 1) {
      const node = graph.nodes[i];
      if (seen.has(node.id)) continue;
      const score = lexicalScore(transcriptWords, node);
      if (score > 0) {
        scoredNodes.push({ id: node.id, score, order: i });
      }
    }
    scoredNodes.sort((a, b) => b.score - a.score || a.order - b.order);
    for (const entry of scoredNodes) {
      add(entry.id, limit);
    }
  }

  // 3. Unmastered roots.
  for (const node of graph.nodes) {
    if (parentsOf(graph, node.id).length === 0 && isUnmastered(session, node.id)) {
      add(node.id, limit);
    }
  }

  // 4. Remaining unmastered nodes (shallowest depth first), then any remaining nodes.
  const remainingUnmastered = graph.nodes
    .map((node, order) => ({ node, order }))
    .filter(({ node }) => !seen.has(node.id) && isUnmastered(session, node.id))
    .sort((a, b) => a.node.depth - b.node.depth || a.order - b.order);

  for (const { node } of remainingUnmastered) {
    add(node.id, limit);
  }

  for (const node of graph.nodes) {
    add(node.id, limit);
  }

  return selected;
}
