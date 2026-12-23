import type {
  BookGraph,
  ConceptNode,
  MasteryLevel,
  NodeBelief,
  NodeStatus,
  SessionState,
  SocraticAction,
} from "../types";
import { initBeliefs } from "../graph/bayesian";
import { findTopic, topicsOf } from "../graph/topics";

const STATE_PREFIX = "DR1";
const TOKEN_RE = /^DR1\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/;
const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const MAX_SPAN_LENGTH = 500;

const RIGOR_TO_CODE: Record<SessionState["rigor"], string> = {
  easier: "e",
  normal: "n",
  harder: "h",
};
const CODE_TO_RIGOR = new Map<string, SessionState["rigor"]>([
  ["e", "easier"],
  ["n", "normal"],
  ["h", "harder"],
]);

const ACTION_TO_CODE: Record<SocraticAction, string> = {
  diagnostic: "d",
  next_bottleneck: "b",
  probe_narrower: "p",
  point_to_passage: "g",
  reveal_and_retest: "r",
  devils_advocate: "a",
  interleaved_review: "i",
  complete: "c",
};
const CODE_TO_ACTION = new Map<string, SocraticAction>([
  ["d", "diagnostic"],
  ["b", "next_bottleneck"],
  ["p", "probe_narrower"],
  ["g", "point_to_passage"],
  ["r", "reveal_and_retest"],
  ["a", "devils_advocate"],
  ["i", "interleaved_review"],
  ["c", "complete"],
]);

const STATUS_TO_CODE: Record<NodeStatus, string> = {
  unknown: "u",
  mentioned: "m",
  partial: "p",
  mastered: "k",
  misconception: "x",
};
const CODE_TO_STATUS = new Map<string, NodeStatus>([
  ["u", "unknown"],
  ["m", "mentioned"],
  ["p", "partial"],
  ["k", "mastered"],
  ["x", "misconception"],
]);

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function toBase64Url(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64URL_ALPHABET[(triple >> 18) & 63];
    out += BASE64URL_ALPHABET[(triple >> 12) & 63];
    if (has1) out += BASE64URL_ALPHABET[(triple >> 6) & 63];
    if (has2) out += BASE64URL_ALPHABET[triple & 63];
    i += 3;
  }
  return out;
}

const BASE64URL_LOOKUP = new Map<string, number>();
for (let i = 0; i < BASE64URL_ALPHABET.length; i += 1) {
  BASE64URL_LOOKUP.set(BASE64URL_ALPHABET[i], i);
}

function fromBase64Url(str: string): Uint8Array | null {
  if (str.length === 0 || str.length % 4 === 1) {
    return null;
  }
  const outLen = Math.floor((str.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < str.length; i += 4) {
    const c0 = BASE64URL_LOOKUP.get(str[i]);
    const c1 = BASE64URL_LOOKUP.get(str[i + 1]);
    if (c0 === undefined || c1 === undefined) return null;

    const has2 = i + 2 < str.length;
    const has3 = i + 3 < str.length;
    const c2 = has2 ? BASE64URL_LOOKUP.get(str[i + 2]) : 0;
    const c3 = has3 ? BASE64URL_LOOKUP.get(str[i + 3]) : 0;
    if (c2 === undefined || c3 === undefined) return null;

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[outIdx] = (triple >> 16) & 0xff;
    outIdx += 1;
    if (has2) {
      out[outIdx] = (triple >> 8) & 0xff;
      outIdx += 1;
    }
    if (has3) {
      out[outIdx] = triple & 0xff;
      outIdx += 1;
    }
  }

  return out;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function isDefaultBelief(b: NodeBelief): boolean {
  return (
    Math.abs(b.belief - 0.1) < 1e-9 &&
    b.level === 0 &&
    b.status === "unknown" &&
    b.independentChecks === 0 &&
    !b.passedDevilsAdvocate &&
    b.attempts === 0 &&
    b.lastRevealTurn === null &&
    b.lastCheckedTurn === null &&
    b.evidenceSpan === undefined &&
    b.misconceptionSpan === undefined
  );
}

function isNonNegativeInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

function isMasteryLevel(v: unknown): v is MasteryLevel {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 5;
}

type CompactNodeTuple = [
  string,
  number,
  MasteryLevel,
  string,
  number,
  0 | 1,
  number,
  number | null,
  number | null,
  string | null,
  string | null,
];

interface CompactPayload {
  v: 1;
  b: string;
  t: number;
  r: string;
  a: string;
  c: string | null;
  w: number;
  n: CompactNodeTuple[];
  tp?: string | null;
  tt?: number;
}

export function encodeState(session: SessionState): string {
  const entries: CompactNodeTuple[] = [];
  const sortedIds = Object.keys(session.beliefs).sort();

  for (const id of sortedIds) {
    const b = session.beliefs[id];
    if (!b || isDefaultBelief(b)) continue;
    entries.push([
      b.nodeId,
      round4(Math.min(0.98, Math.max(0.02, b.belief))),
      b.level,
      STATUS_TO_CODE[b.status],
      b.independentChecks,
      b.passedDevilsAdvocate ? 1 : 0,
      b.attempts,
      b.lastRevealTurn,
      b.lastCheckedTurn,
      b.evidenceSpan ? b.evidenceSpan.slice(0, MAX_SPAN_LENGTH) : null,
      b.misconceptionSpan ? b.misconceptionSpan.slice(0, MAX_SPAN_LENGTH) : null,
    ]);
  }

  const payload: CompactPayload = {
    v: 1,
    b: session.bookId,
    t: session.turn,
    r: RIGOR_TO_CODE[session.rigor],
    a: ACTION_TO_CODE[session.currentAction],
    c: session.currentNodeId,
    w: session.turnsSinceReview,
    n: entries,
    ...(session.topicId !== undefined ? { tp: session.topicId } : {}),
    ...(session.topicTurns !== undefined ? { tt: session.topicTurns } : {}),
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const encoded = toBase64Url(bytes);
  const checksum = fnv1aHex(encoded);
  return `${STATE_PREFIX}.${encoded}.${checksum}`;
}

export function decodeState(s: string, graph: BookGraph): SessionState | null {
  if (typeof s !== "string") return null;
  const trimmed = s.trim();
  const match = TOKEN_RE.exec(trimmed);
  if (!match) return null;

  const encoded = match[1];
  const checksum = match[2];
  if (fnv1aHex(encoded) !== checksum) {
    return null;
  }

  const bytes = fromBase64Url(encoded);
  if (!bytes) return null;

  let parsed: unknown;
  try {
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    parsed = JSON.parse(json) as unknown;
  } catch {
    return null;
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1) return null;
  if (typeof obj.b !== "string" || obj.b !== graph.id) return null;
  if (!isNonNegativeInt(obj.t)) return null;
  const rigor = typeof obj.r === "string" ? CODE_TO_RIGOR.get(obj.r) : undefined;
  if (!rigor) return null;
  const currentAction = typeof obj.a === "string" ? CODE_TO_ACTION.get(obj.a) : undefined;
  if (!currentAction) return null;
  if (!isNonNegativeInt(obj.w)) return null;

  const graphNodeIds = new Set<string>(graph.nodes.map((node) => node.id));
  if (obj.c !== null && (typeof obj.c !== "string" || !graphNodeIds.has(obj.c))) {
    return null;
  }

  if (!Array.isArray(obj.n)) return null;

  const beliefs = initBeliefs(graph);
  const seenIds = new Set<string>();

  for (const item of obj.n) {
    if (!Array.isArray(item) || item.length !== 11) return null;

    const [
      nodeId,
      beliefVal,
      levelVal,
      statusCode,
      checksVal,
      daVal,
      attemptsVal,
      revealTurnVal,
      checkedTurnVal,
      evidenceVal,
      misconceptionVal,
    ] = item as unknown[];

    if (typeof nodeId !== "string" || !graphNodeIds.has(nodeId) || seenIds.has(nodeId)) {
      return null;
    }
    seenIds.add(nodeId);

    if (typeof beliefVal !== "number" || !Number.isFinite(beliefVal) || beliefVal < 0.02 || beliefVal > 0.98) {
      return null;
    }
    if (!isMasteryLevel(levelVal)) return null;
    const status = typeof statusCode === "string" ? CODE_TO_STATUS.get(statusCode) : undefined;
    if (!status) return null;
    if (!isNonNegativeInt(checksVal)) return null;
    if (daVal !== 0 && daVal !== 1) return null;
    if (typeof attemptsVal !== "number" || !Number.isInteger(attemptsVal) || attemptsVal < 0 || attemptsVal > 3) {
      return null;
    }
    if (revealTurnVal !== null && (!isNonNegativeInt(revealTurnVal) || revealTurnVal > obj.t)) {
      return null;
    }
    if (checkedTurnVal !== null && (!isNonNegativeInt(checkedTurnVal) || checkedTurnVal > obj.t)) {
      return null;
    }
    if (evidenceVal !== null && (typeof evidenceVal !== "string" || evidenceVal.length > MAX_SPAN_LENGTH)) {
      return null;
    }
    if (
      misconceptionVal !== null &&
      (typeof misconceptionVal !== "string" || misconceptionVal.length > MAX_SPAN_LENGTH)
    ) {
      return null;
    }

    const entry: NodeBelief = {
      nodeId,
      belief: beliefVal,
      level: levelVal,
      status,
      independentChecks: checksVal,
      passedDevilsAdvocate: daVal === 1,
      attempts: attemptsVal,
      lastRevealTurn: revealTurnVal,
      lastCheckedTurn: checkedTurnVal,
    };
    if (evidenceVal !== null && evidenceVal.length > 0) {
      entry.evidenceSpan = evidenceVal;
    }
    if (misconceptionVal !== null && misconceptionVal.length > 0) {
      entry.misconceptionSpan = misconceptionVal;
    }
    beliefs[nodeId] = entry;
  }

  let topicId: string | null | undefined;
  if (obj.tp !== undefined) {
    if (obj.tp !== null && (typeof obj.tp !== "string" || !findTopic(graph, obj.tp))) {
      return null;
    }
    topicId = obj.tp;
  }

  let topicTurns: number | undefined;
  if (obj.tt !== undefined) {
    if (!isNonNegativeInt(obj.tt)) return null;
    topicTurns = obj.tt;
  }

  return {
    bookId: obj.b,
    turn: obj.t,
    rigor,
    beliefs,
    currentAction,
    currentNodeId: obj.c,
    ...(topicId !== undefined ? { topicId } : {}),
    ...(topicTurns !== undefined ? { topicTurns } : {}),
    turnsSinceReview: obj.w,
    history: [],
  };
}

function pageLabel(pageNumber: number | null): string {
  return pageNumber === null ? "p. ?" : `p. ${pageNumber}`;
}

export function toMarkdownNotes(graph: BookGraph, session: SessionState): string {
  const heading = graph.chapter.trim().length > 0 ? `${graph.title}: ${graph.chapter}` : graph.title;
  const lines: string[] = [`# ${heading}`];

  const metaParts: string[] = [];
  if (graph.author) metaParts.push(graph.author);
  if (graph.year) metaParts.push(graph.year);
  if (graph.sourceNote) metaParts.push(graph.sourceNote);
  if (metaParts.length > 0) {
    lines.push("", metaParts.join(". "));
  }

  const nodeById = new Map<string, ConceptNode>(graph.nodes.map((node) => [node.id, node]));
  const topics = topicsOf(graph);
  let coveredTotal = 0;
  for (const node of graph.nodes) {
    const b = session.beliefs[node.id];
    if (b && b.status !== "misconception" && b.level >= 3) {
      coveredTotal += 1;
    }
  }

  lines.push(
    "",
    `Covered (level 3 or higher): ${coveredTotal} of ${graph.nodes.length} points across ${topics.length} ${topics.length === 1 ? "topic" : "topics"}. Turns: ${session.turn}. Rigor: ${session.rigor}.`
  );

  for (const topic of topics) {
    lines.push("", `## ${topic.title} (p. ${topic.page})`);
    if (topic.question.trim().length > 0) {
      lines.push("", `> ${topic.question.trim()}`);
    }
    lines.push("");
    for (const nodeId of topic.nodeIds) {
      const node = nodeById.get(nodeId);
      if (!node) continue;
      const belief = session.beliefs[node.id];
      const level = belief?.level ?? 0;
      const status = belief?.status ?? "unknown";
      lines.push(
        `- **${node.title}** (Level ${level}/5, ${status}, ${pageLabel(node.pageNumber)}): ${node.summary}`
      );
      if (belief?.evidenceSpan) {
        lines.push(`  - Your words: "${belief.evidenceSpan}"`);
      }
      if (belief?.misconceptionSpan) {
        lines.push(`  - What you said: "${belief.misconceptionSpan}"`);
      }
      if (status === "misconception" || level < 3) {
        lines.push(`  - From the book: "${node.verbatimPassage}"`);
      }
    }
  }

  lines.push(
    "",
    "## Resume from",
    "",
    "```",
    encodeState(session),
    "```",
    ""
  );

  return lines.join("\n");
}
