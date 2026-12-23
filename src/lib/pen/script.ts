import type {
  BookGraph,
  ConceptNode,
  PenCommand,
  PenScript,
  SessionState,
  SocraticAction,
} from "../types";
import { selectBottleneck } from "../graph/bottleneck";
import { parentsOf } from "../graph/dag";
import { findPassage, normalizeText } from "../verify/grounding";
import { splitSentences } from "../verify/quotes";
import { extractContentWords, extractWords } from "../verify/text";

export interface PenContext {
  graph: BookGraph;
  session: SessionState;
  action: SocraticAction;
  nodeId: string | null;
}

const MAX_COMMANDS = 8;
const MAX_SPOKEN_WORDS = 60;
const LEAK_RUN_LENGTH = 6;
const LEAK_OVERLAP_RATIO = 0.6;

const SINGLE_ID_RE = /^[^\s]+$/;
const TRACE_RE = /^TRACE\s+([^\s]+)\s*(?:->|→)\s*([^\s]+)$/;
const UNDERLINE_RE = /^(UNDERLINE|REDLINE)\s+([^\s]+)\s+(?:"([^"]+)"|“([^”]+)”)$/;
const QUESTION_MARK_RE = /[?？]/g;
const TRAILING_CLOSERS_RE = /["'”’)\]]+$/;

const BANNED_PRAISE_PHRASES: readonly string[][] = [
  ["great"],
  ["awesome"],
  ["good", "job"],
  ["well", "done"],
  ["excellent"],
  ["amazing"],
  ["brilliant"],
  ["fantastic"],
  ["wonderful"],
  ["nice", "work"],
  ["good", "work"],
  ["nice", "job"],
  ["great", "job"],
  ["bahut", "badhiya"],
  ["bahut", "badiya"],
  ["bahut", "accha"],
  ["bahut", "achha"],
  ["shabash"],
  ["shabaash"],
  ["शाबाश"],
  ["बहुत", "बढ़िया"],
  ["बहुत", "अच्छा"],
];

function parseSingleLine(trimmed: string): PenCommand | null {
  if (trimmed === "REST") {
    return { op: "rest" };
  }

  if (trimmed.startsWith("SAY ")) {
    const text = trimmed.slice(4).trim();
    return text.length > 0 ? { op: "say", text } : null;
  }

  const traceMatch = TRACE_RE.exec(trimmed);
  if (traceMatch) {
    return { op: "trace", from: traceMatch[1], to: traceMatch[2] };
  }

  const underlineMatch = UNDERLINE_RE.exec(trimmed);
  if (underlineMatch) {
    const opWord = underlineMatch[1];
    const nodeId = underlineMatch[2];
    const quote = (underlineMatch[3] ?? underlineMatch[4] ?? "").trim();
    if (quote.length === 0) return null;
    return {
      op: "underline",
      nodeId,
      quote,
      tone: opWord === "REDLINE" ? "red" : "ink",
    };
  }

  const spaceIdx = trimmed.indexOf(" ");
  if (spaceIdx === -1) {
    return null;
  }
  const op = trimmed.slice(0, spaceIdx);
  const arg = trimmed.slice(spaceIdx + 1).trim();
  if (!SINGLE_ID_RE.test(arg)) {
    return null;
  }

  switch (op) {
    case "CIRCLE":
      return { op: "circle", nodeId: arg };
    case "STRIKE":
      return { op: "strike", nodeId: arg };
    case "TICK":
      return { op: "tick", nodeId: arg };
    case "OPEN":
      return { op: "open", nodeId: arg };
    default:
      return null;
  }
}

export function parsePenLines(raw: string): { line: string; command: PenCommand | null }[] {
  const results: { line: string; command: PenCommand | null }[] = [];
  const rawLines = raw.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (line.length === 0) continue;
    results.push({ line, command: parseSingleLine(line) });
  }

  return results;
}

function containsPraise(text: string): boolean {
  const words = extractWords(normalizeText(text));
  if (words.length === 0) return false;

  for (const phrase of BANNED_PRAISE_PHRASES) {
    const len = phrase.length;
    if (words.length < len) continue;
    for (let i = 0; i <= words.length - len; i += 1) {
      let matched = true;
      for (let j = 0; j < len; j += 1) {
        if (words[i + j] !== phrase[j]) {
          matched = false;
          break;
        }
      }
      if (matched) return true;
    }
  }
  return false;
}

function leaksMechanism(sayText: string, keyMechanism: string): boolean {
  const mechWords = extractContentWords(normalizeText(keyMechanism));
  if (mechWords.length === 0) return false;

  const sayWords = extractContentWords(normalizeText(sayText));
  if (sayWords.length === 0) return false;

  // Check for a contiguous run of 6 content words shared with keyMechanism.
  if (mechWords.length >= LEAK_RUN_LENGTH && sayWords.length >= LEAK_RUN_LENGTH) {
    const mechRuns = new Set<string>();
    for (let i = 0; i <= mechWords.length - LEAK_RUN_LENGTH; i += 1) {
      mechRuns.add(mechWords.slice(i, i + LEAK_RUN_LENGTH).join("\0"));
    }
    for (let i = 0; i <= sayWords.length - LEAK_RUN_LENGTH; i += 1) {
      if (mechRuns.has(sayWords.slice(i, i + LEAK_RUN_LENGTH).join("\0"))) {
        return true;
      }
    }
  }

  // Check whether 60% or more of keyMechanism's distinct content words appear in SAY.
  const mechSet = new Set<string>(mechWords);
  const saySet = new Set<string>(sayWords);
  let shared = 0;
  for (const word of mechSet) {
    if (saySet.has(word)) shared += 1;
  }

  return shared / mechSet.size >= LEAK_OVERLAP_RATIO;
}

function countQuestionMarks(text: string): number {
  const matches = text.match(QUESTION_MARK_RE);
  return matches ? matches.length : 0;
}

function endsWithQuestionMark(text: string): boolean {
  const trimmed = text.trim().replace(TRAILING_CLOSERS_RE, "").trim();
  return trimmed.endsWith("?") || trimmed.endsWith("？");
}

function underlineAllowed(ctx: PenContext, targetNodeId: string): boolean {
  if (ctx.action === "point_to_passage" || ctx.action === "reveal_and_retest") {
    return true;
  }
  if (ctx.session.beliefs[targetNodeId]?.status === "misconception") {
    return true;
  }
  if (ctx.nodeId !== null && ctx.session.beliefs[ctx.nodeId]?.status === "misconception") {
    return true;
  }
  return false;
}

function ensureQuestion(text: string): string {
  const cleaned = text.trim();
  if (cleaned.length === 0) return "How does this idea work?";
  if (endsWithQuestionMark(cleaned)) return cleaned;
  return `${cleaned.replace(/[.!।॥]+$/, "").trim()}?`;
}

function ensureStatement(text: string): string {
  const cleaned = text.trim();
  if (cleaned.length === 0) return "";
  if (/[.!।॥]$/.test(cleaned)) return cleaned;
  return `${cleaned.replace(/[?？]+$/, "").trim()}.`;
}

function pickPassageQuote(node: ConceptNode): string {
  const sentences = splitSentences(node.verbatimPassage);
  if (sentences.length > 0 && sentences[0].length <= 160) {
    return sentences[0];
  }
  return node.verbatimPassage.trim();
}

function trimWordsToLimit(text: string, maxWords: number): string {
  const words = extractWords(text);
  if (words.length <= maxWords) return text;
  const parts = text.trim().split(/\s+/);
  return parts.slice(0, maxWords).join(" ");
}

export function authoredScript(ctx: PenContext): PenScript {
  if (ctx.action === "diagnostic") {
    return {
      commands: [
        {
          op: "say",
          text: "In your own words, what are the main ideas you remember from this chapter?",
        },
        { op: "rest" },
      ],
      rejected: [],
      author: "authored",
    };
  }

  if (ctx.action === "complete") {
    return {
      commands: [
        {
          op: "say",
          text: "You have reached independent mastery on every idea in this chapter.",
        },
        { op: "rest" },
      ],
      rejected: [],
      author: "authored",
    };
  }

  const nodeMap = new Map(ctx.graph.nodes.map((n) => [n.id, n]));
  let node: ConceptNode | null = ctx.nodeId ? nodeMap.get(ctx.nodeId) ?? null : null;
  if (node === null) {
    const bottleneck = selectBottleneck(ctx.graph, ctx.session.beliefs);
    node = bottleneck ? nodeMap.get(bottleneck.nodeId) ?? null : ctx.graph.nodes[0] ?? null;
  }

  if (node === null) {
    return {
      commands: [
        { op: "say", text: "What is the main idea you remember from this chapter?" },
        { op: "rest" },
      ],
      rejected: [],
      author: "authored",
    };
  }

  const belief = ctx.session.beliefs[node.id];
  const isMisconception = belief?.status === "misconception";
  const quote = pickPassageQuote(node);
  const commands: PenCommand[] = [];

  switch (ctx.action) {
    case "next_bottleneck": {
      const masteredParent = parentsOf(ctx.graph, node.id).find(
        (pid) => (ctx.session.beliefs[pid]?.level ?? 0) >= 4
      );
      if (masteredParent) {
        commands.push({ op: "trace", from: masteredParent, to: node.id });
      }
      commands.push({ op: "circle", nodeId: node.id });
      const q = belief?.lastRevealTurn !== null && belief?.lastRevealTurn !== undefined
        ? node.questions.fresh
        : node.questions.open;
      commands.push({ op: "say", text: ensureQuestion(q) });
      break;
    }

    case "probe_narrower": {
      if (isMisconception) {
        commands.push({ op: "strike", nodeId: node.id });
        commands.push({ op: "open", nodeId: node.id });
        commands.push({ op: "underline", nodeId: node.id, quote, tone: "red" });
      } else {
        commands.push({ op: "circle", nodeId: node.id });
      }
      commands.push({ op: "say", text: ensureQuestion(node.questions.narrower) });
      break;
    }

    case "point_to_passage": {
      commands.push({ op: "circle", nodeId: node.id });
      commands.push({ op: "open", nodeId: node.id });
      commands.push({
        op: "underline",
        nodeId: node.id,
        quote,
        tone: isMisconception ? "red" : "ink",
      });
      commands.push({ op: "say", text: ensureQuestion(node.questions.narrower) });
      break;
    }

    case "reveal_and_retest": {
      commands.push({ op: "circle", nodeId: node.id });
      commands.push({ op: "open", nodeId: node.id });
      commands.push({
        op: "underline",
        nodeId: node.id,
        quote,
        tone: isMisconception ? "red" : "ink",
      });
      const summary = ensureStatement(node.summary);
      const fresh = ensureQuestion(node.questions.fresh);
      const combined = summary.length > 0 ? `${summary} ${fresh}` : fresh;
      const text =
        extractWords(combined).length <= MAX_SPOKEN_WORDS
          ? combined
          : `${trimWordsToLimit(summary, Math.max(10, MAX_SPOKEN_WORDS - extractWords(fresh).length))} ${fresh}`;
      commands.push({ op: "say", text });
      break;
    }

    case "devils_advocate": {
      commands.push({ op: "circle", nodeId: node.id });
      commands.push({ op: "say", text: ensureQuestion(node.questions.devil) });
      break;
    }

    case "interleaved_review": {
      commands.push({ op: "circle", nodeId: node.id });
      commands.push({ op: "say", text: ensureQuestion(node.questions.fresh) });
      break;
    }
  }

  return {
    commands,
    rejected: [],
    author: "authored",
  };
}

export function gateScript(raw: string, ctx: PenContext): PenScript {
  const parsed = parsePenLines(raw);
  const nodeMap = new Map(ctx.graph.nodes.map((node) => [node.id, node]));
  const edgeKeys = new Set(ctx.graph.edges.map((edge) => `${edge.from}\0${edge.to}`));

  const accepted: { line: string; command: PenCommand }[] = [];
  const rejected: { line: string; reason: string }[] = [];
  let scriptFailed = false;

  for (const entry of parsed) {
    const { line, command } = entry;
    if (command === null) {
      rejected.push({ line, reason: "Unknown or malformed pen command." });
      continue;
    }

    if (accepted.length >= MAX_COMMANDS) {
      rejected.push({ line, reason: "Exceeds the 8-command limit." });
      continue;
    }

    if (
      command.op === "circle" ||
      command.op === "strike" ||
      command.op === "tick" ||
      command.op === "open"
    ) {
      if (!nodeMap.has(command.nodeId)) {
        rejected.push({ line, reason: "Node does not exist in the graph." });
        continue;
      }
      accepted.push({ line, command });
      continue;
    }

    if (command.op === "trace") {
      if (!edgeKeys.has(`${command.from}\0${command.to}`)) {
        rejected.push({ line, reason: "Edge does not exist in the graph." });
        continue;
      }
      accepted.push({ line, command });
      continue;
    }

    if (command.op === "underline") {
      const node = nodeMap.get(command.nodeId);
      if (!node) {
        rejected.push({ line, reason: "Node does not exist in the graph." });
        continue;
      }
      if (!underlineAllowed(ctx, command.nodeId)) {
        rejected.push({
          line,
          reason: "Underline is only allowed on point_to_passage, reveal_and_retest, or misconceptions.",
        });
        scriptFailed = true;
        continue;
      }
      const match = findPassage(command.quote, [
        { page: node.pageNumber ?? 1, text: node.verbatimPassage },
      ]);
      if (!match) {
        rejected.push({ line, reason: "Quote not found in that node's passage." });
        continue;
      }
      accepted.push({
        line,
        command: {
          ...command,
          quote: match.text,
        },
      });
      continue;
    }

    accepted.push({ line, command });
  }

  // Per-script checks across accepted SAY lines.
  const sayEntries = accepted.filter(
    (item): item is { line: string; command: Extract<PenCommand, { op: "say" }> } =>
      item.command.op === "say"
  );

  if (sayEntries.length === 0) {
    rejected.push({ line: raw.trim() || "(empty)", reason: "Script must include at least one SAY line." });
    scriptFailed = true;
  } else {
    let totalWords = 0;
    let totalQuestions = 0;
    const allSayTexts: string[] = [];

    const checkMechanism =
      ctx.action !== "reveal_and_retest" && ctx.action !== "complete";
    const targetNode = ctx.nodeId ? nodeMap.get(ctx.nodeId) ?? null : null;

    for (const entry of sayEntries) {
      const text = entry.command.text;
      allSayTexts.push(text);
      totalWords += extractWords(text).length;
      totalQuestions += countQuestionMarks(text);

      if (containsPraise(text)) {
        rejected.push({ line: entry.line, reason: "Praise is not allowed in Socratic feedback." });
        scriptFailed = true;
      }

      if (checkMechanism && targetNode && leaksMechanism(text, targetNode.keyMechanism)) {
        rejected.push({ line: entry.line, reason: "SAY leaks too much of the key mechanism." });
        scriptFailed = true;
      }
    }

    const combinedSay = allSayTexts.join(" ");
    if (
      checkMechanism &&
      targetNode &&
      sayEntries.length > 1 &&
      leaksMechanism(combinedSay, targetNode.keyMechanism)
    ) {
      rejected.push({ line: combinedSay, reason: "Combined SAY lines leak too much of the key mechanism." });
      scriptFailed = true;
    }

    if (totalWords > MAX_SPOKEN_WORDS) {
      rejected.push({ line: combinedSay, reason: "Exceeds the 60-word limit." });
      scriptFailed = true;
    }

    if (ctx.action !== "reveal_and_retest" && ctx.action !== "complete") {
      const lastSay = sayEntries[sayEntries.length - 1];
      if (totalQuestions !== 1) {
        rejected.push({
          line: lastSay.line,
          reason: "Script must contain exactly one question mark across all SAY lines.",
        });
        scriptFailed = true;
      } else if (!endsWithQuestionMark(lastSay.command.text)) {
        rejected.push({
          line: lastSay.line,
          reason: "The single question mark must end the last SAY line.",
        });
        scriptFailed = true;
      }
    }
  }

  if (scriptFailed) {
    const fallback = authoredScript(ctx);
    return {
      commands: fallback.commands,
      rejected,
      author: "authored",
    };
  }

  return {
    commands: accepted.map((item) => item.command),
    rejected,
    author: "planner",
  };
}
