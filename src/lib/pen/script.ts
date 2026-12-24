import type {
  BookGraph,
  ConceptNode,
  Lang,
  PenCommand,
  PenScript,
  SessionState,
  SocraticAction,
} from "../types";
import { selectBottleneck } from "../graph/bottleneck";
import { parentsOf } from "../graph/dag";
import { findTopic } from "../graph/topics";
import { plainQuestions, wantsYesOrNo } from "../socratic/questions";
import { findPassage, normalizeText } from "../verify/grounding";
import { disagrees } from "../verify/marks";
import { splitSentences } from "../verify/quotes";
import { extractContentWords, extractWords } from "../verify/text";

export interface PenContext {
  graph: BookGraph;
  session: SessionState;
  action: SocraticAction;
  nodeId: string | null;
  mode?: "explain";
  /** What the question was asked for in. A planner that answers in another script is turned down. */
  lang?: Lang;
}

/** Any letter of an Indian script. */
const INDIC = /[ऀ-ൿ]/;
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

const GIVEN_SHARE = 0.34;
const GIVEN_WORDS = 2;
const stem = (word: string) => word.slice(0, 5);
const stemsOf = (text: string) => new Set(extractContentWords(normalizeText(text)).map(stem));

/**
 * Inside a topic every point is blank until the reader says it, so a question must not carry one, even as an
 * "if". Words the reader has already seen or used are free: the question, the point's name and their own answers.
 */
function givesAwayPoint(ctx: PenContext, text: string): boolean {
  const topic = ctx.session.topicId ? findTopic(ctx.graph, ctx.session.topicId) : null;
  if (!topic) return false;
  const said = stemsOf(text);
  const known = stemsOf([topic.question, topic.title, ...ctx.session.history.map((r) => r.transcript)].join(" "));
  return ctx.graph.nodes.some((node) => {
    if (!topic.nodeIds.includes(node.id) || (ctx.session.beliefs[node.id]?.level ?? 0) >= 3) return false;
    const name = stemsOf(node.title);
    const hidden = [...stemsOf(node.keyMechanism)].filter((w) => !known.has(w) && !name.has(w));
    const given = hidden.filter((w) => said.has(w)).length;
    return given >= GIVEN_WORDS && given / hidden.length >= GIVEN_SHARE;
  });
}

const MOST_ASKED_WORDS = 18;

/** A question has to be held in the head while the answer is being made. */
function hardToHear(text: string): boolean {
  return extractWords(text).length > MOST_ASKED_WORDS || /[;:]|,\s*(?:but|yet|while|whereas|लेकिन|परंतु|जबकि)\s/i.test(text);
}

/** The mistake may be asked about when it was just made, never handed back later as a premise. */
function repeatsTheSlip(ctx: PenContext, node: ConceptNode, text: string): boolean {
  const slip = ctx.session.beliefs[node.id]?.misconceptionSpan;
  if (!slip) return false;
  const free = stemsOf(`${node.title} ${node.keyMechanism} ${node.questions.open}`);
  const wrong = [...stemsOf(slip)].filter((w) => !free.has(w));
  const said = stemsOf(text);
  return wrong.filter((w) => said.has(w)).length >= 2;
}

/** The first of a point's questions that keeps the point hidden, or one that only names it. */
function closedQuestion(ctx: PenContext, node: ConceptNode, question: string, isHindi: boolean): string {
  if (!ctx.session.topicId) return question;
  const { open, narrower, fresh } = node.questions;
  const safe = [question, open, fresh, narrower].find((q) => q.trim() !== "" && !wantsYesOrNo(q) && !givesAwayPoint(ctx, q));
  return safe ?? plainQuestions(node, isHindi ? "hi-IN" : "en-IN").open;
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
  if (ctx.mode === "explain") {
    return true;
  }
  if (ctx.action === "point_to_passage" || ctx.action === "reveal_and_retest") {
    return true;
  }
  if (justDisputed(ctx.session, targetNodeId)) {
    return true;
  }
  if (ctx.nodeId !== null && justDisputed(ctx.session, ctx.nodeId)) {
    return true;
  }
  return false;
}

type QuestionKind = "open" | "fresh" | "narrower" | "devil";

function lastAskedQuestionForNode(session: SessionState, nodeId: string): QuestionKind | null {
  let lastKind: QuestionKind | null = null;
  let checksSoFar = 0;
  let revealedBefore = false;
  const revealTurn = session.beliefs[nodeId]?.lastRevealTurn ?? null;

  for (const rec of session.history) {
    if (rec.cheatBlocked) continue;

    if (rec.targetNodeId === nodeId) {
      if (rec.action === "next_bottleneck") {
        const preferred: "open" | "fresh" =
          checksSoFar >= 1 || revealedBefore ? "fresh" : "open";
        lastKind =
          lastKind === preferred ? (preferred === "fresh" ? "open" : "fresh") : preferred;
      } else if (rec.action === "interleaved_review") {
        lastKind = lastKind === "fresh" ? "open" : "fresh";
      } else if (rec.action === "reveal_and_retest") {
        lastKind = "fresh";
      } else if (rec.action === "probe_narrower" || rec.action === "point_to_passage") {
        lastKind = "narrower";
      } else if (rec.action === "devils_advocate") {
        lastKind = "devil";
      }
    }

    if (rec.targetNodeId === nodeId && rec.action === "reveal_and_retest") {
      revealedBefore = true;
    }
    if (revealTurn !== null && rec.turn >= revealTurn) {
      revealedBefore = true;
    }
    const change = rec.levelChanges.find((c) => c.nodeId === nodeId);
    if (change && change.to > change.from && change.to >= 2) {
      checksSoFar += 1;
    } else if (
      rec.action !== "reveal_and_retest" &&
      rec.scored.some((s) => s.nodeId === nodeId && s.explained >= 0.6 && s.contradicted < 0.72)
    ) {
      checksSoFar += 1;
    }
  }

  return lastKind;
}

function chooseNonRepeatingQuestion(
  session: SessionState,
  node: ConceptNode,
  preferFresh: boolean
): string {
  const preferred: "open" | "fresh" = preferFresh ? "fresh" : "open";
  const lastKind = lastAskedQuestionForNode(session, node.id);
  const chosen: "open" | "fresh" =
    lastKind === preferred ? (preferred === "fresh" ? "open" : "fresh") : preferred;
  return chosen === "fresh" ? node.questions.fresh : node.questions.open;
}

function buildCompleteScript(ctx: PenContext, isHindi: boolean): PenScript {
  const nodeMap = new Map(ctx.graph.nodes.map((n) => [n.id, n]));
  const validEdges = ctx.graph.edges.filter(
    (e) => nodeMap.has(e.from) && nodeMap.has(e.to) && e.from !== e.to
  );
  const linkEdge =
    validEdges.find((e) => e.relation === "requires") ?? validEdges[0] ?? null;

  const commands: PenCommand[] = [];

  const fromNode = linkEdge ? nodeMap.get(linkEdge.from) : undefined;
  const toNode = linkEdge ? nodeMap.get(linkEdge.to) : undefined;

  if (fromNode && toNode) {
    commands.push({ op: "trace", from: fromNode.id, to: toNode.id });
    commands.push({
      op: "say",
      text: isHindi
        ? `आपने इस अध्याय के हर विचार पर पकड़ बना ली है। ${fromNode.title} और ${toNode.title} आपस में कैसे जुड़ते हैं?`
        : `You have reached independent mastery on every idea in this chapter. How do ${fromNode.title} and ${toNode.title} connect across the chapter?`,
    });
    commands.push({ op: "rest" });
  } else if (ctx.graph.nodes.length >= 2) {
    const first = ctx.graph.nodes[0];
    const second = ctx.graph.nodes[1];
    commands.push({
      op: "say",
      text: isHindi
        ? `आपने इस अध्याय के हर विचार पर पकड़ बना ली है। ${first.title} और ${second.title} आपस में कैसे जुड़ते हैं?`
        : `You have reached independent mastery on every idea in this chapter. How do ${first.title} and ${second.title} connect across the chapter?`,
    });
    commands.push({ op: "rest" });
  } else {
    commands.push({
      op: "say",
      text: isHindi
        ? "आपने इस अध्याय के हर विचार पर पकड़ बना ली है। आप इसे अपने शब्दों में किसी और को कैसे समझाएंगे?"
        : "You have reached independent mastery on every idea in this chapter. How would you explain it to someone else in your own words?",
    });
    commands.push({ op: "rest" });
  }

  return {
    commands,
    rejected: [],
    author: "authored",
  };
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

const MAX_READER_QUOTE_WORDS = 18;

/** True right after an answer that contradicts the book. The book opens at the line, so no planner is needed. */
export function isCaught(ctx: PenContext): boolean {
  return (
    Boolean(ctx.session.topicId) &&
    ctx.action === "next_bottleneck" &&
    ctx.nodeId !== null &&
    justDisputed(ctx.session, ctx.nodeId)
  );
}

/** The last answer was the one the page denied. An older slip is asked about again with the book shut. */
export function justDisputed(session: SessionState, nodeId: string): boolean {
  const belief = session.beliefs[nodeId];
  if (belief?.status !== "misconception") return false;
  const last = session.history.findLast((r) => !r.cheatBlocked);
  // A point that was only missed is checked too, so the scores decide. A resumed session keeps no history.
  return last ? last.scored.some((s) => s.nodeId === nodeId && disagrees(s)) : belief.lastCheckedTurn === session.turn;
}

/** A hint or a new turn that would put the same question on the page again asks another one about the same point. */
export function withoutRepeat(script: PenScript, onScreen: string, ctx: PenContext): PenScript {
  const node = ctx.graph.nodes.find((n) => n.id === ctx.nodeId);
  const same = (a: string, b: string) => extractWords(a).join(" ") === extractWords(b).join(" ");
  const repeats = onScreen !== "" && script.commands.some((c) => c.op === "say" && same(c.text, onScreen));
  if (!node || !repeats || isCaught(ctx)) return script;
  const isHindi = ctx.graph.language === "hi-IN";
  const plain = plainQuestions(node, isHindi ? "hi-IN" : "en-IN");
  const { narrower, fresh, open } = node.questions;
  const other = [narrower, fresh, open, plain.open, plain.narrower].find((q) => q.trim() !== "" && !same(q, onScreen) && !wantsYesOrNo(q) && !givesAwayPoint(ctx, q));
  if (!other) return script;
  return { ...script, author: "authored", commands: script.commands.map((c) => (c.op === "say" && same(c.text, onScreen) ? { ...c, text: ensureQuestion(other) } : c)) };
}

function caughtScript(node: ConceptNode, readerWords: string | undefined, isHindi: boolean): PenScript {
  const said = trimWordsToLimit((readerWords ?? "").replace(/["“”?？]/g, ""), MAX_READER_QUOTE_WORDS)
    .replace(/[.।,;\s]+$/u, "")
    .trim();
  const text = isHindi
    ? `${said ? `आपने कहा, “${said}”। ` : ""}किताब की यह पंक्ति देखिए। अब आप क्या बदलेंगे?`
    : `${said ? `You said, “${said}”. ` : ""}Look at this line in your book. What would you change?`;
  return {
    commands: [
      { op: "strike", nodeId: node.id },
      { op: "open", nodeId: node.id },
      { op: "underline", nodeId: node.id, quote: pickPassageQuote(node), tone: "red" },
      { op: "say", text },
      { op: "rest" },
    ],
    rejected: [],
    author: "authored",
  };
}

export function authoredScript(ctx: PenContext): PenScript {
  const isHindi = ctx.graph.language === "hi-IN";
  const activeTopic = ctx.session.topicId ? findTopic(ctx.graph, ctx.session.topicId) : null;

  if (ctx.action === "diagnostic") {
    const text =
      activeTopic && activeTopic.question.trim().length > 0
        ? ensureQuestion(activeTopic.question)
        : isHindi
          ? "किताब बंद रखकर अपने शब्दों में बताइए, इस अध्याय के मुख्य विचार क्या हैं?"
          : "In your own words, what are the main ideas you remember from this chapter?";
    return {
      commands: [
        { op: "say", text },
        { op: "rest" },
      ],
      rejected: [],
      author: "authored",
    };
  }

  if (ctx.action === "complete") {
    if (activeTopic) {
      return {
        commands: [
          {
            op: "say",
            text: isHindi ? "यह विषय पूरा हो गया है।" : "This topic is finished.",
          },
          { op: "rest" },
        ],
        rejected: [],
        author: "authored",
      };
    }
    return buildCompleteScript(ctx, isHindi);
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
        {
          op: "say",
          text: isHindi
            ? "इस अध्याय से आपको सबसे मुख्य विचार क्या याद है?"
            : "What is the main idea you remember from this chapter?",
        },
        { op: "rest" },
      ],
      rejected: [],
      author: "authored",
    };
  }

  const belief = ctx.session.beliefs[node.id];
  const isMisconception = justDisputed(ctx.session, node.id);
  if (isCaught(ctx)) return caughtScript(node, belief?.misconceptionSpan, isHindi);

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
      const preferFresh =
        (belief?.independentChecks ?? 0) >= 1 ||
        (belief?.lastRevealTurn !== null && belief?.lastRevealTurn !== undefined);
      const q = chooseNonRepeatingQuestion(ctx.session, node, preferFresh);
      commands.push({ op: "say", text: ensureQuestion(closedQuestion(ctx, node, q, isHindi)) });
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
      commands.push({ op: "say", text: ensureQuestion(closedQuestion(ctx, node, node.questions.narrower, isHindi)) });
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
      commands.push({ op: "say", text: ensureQuestion(closedQuestion(ctx, node, node.questions.narrower, isHindi)) });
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
      const q = chooseNonRepeatingQuestion(ctx.session, node, true);
      commands.push({ op: "say", text: ensureQuestion(q) });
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
      if (command.op === "open" && !underlineAllowed(ctx, command.nodeId)) {
        rejected.push({
          line,
          reason: "OPEN is only allowed on point_to_passage, reveal_and_retest, misconceptions, or explain mode.",
        });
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
      ctx.mode !== "explain" &&
      ctx.action !== "reveal_and_retest" &&
      ctx.action !== "complete";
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

    const asks = ctx.mode !== "explain" && ctx.action !== "complete" && ctx.action !== "devils_advocate";
    if (ctx.session.topicId && asks && !scriptFailed && wantsYesOrNo(combinedSay)) {
      rejected.push({ line: combinedSay, reason: "A yes or no question tells more than it asks." });
      scriptFailed = true;
    }

    if (checkMechanism && !scriptFailed && givesAwayPoint(ctx, combinedSay)) {
      rejected.push({ line: combinedSay, reason: "Gives away a point the reader has not said yet." });
      scriptFailed = true;
    }

    if (ctx.lang === "en-IN" && !scriptFailed && ctx.graph.language === "en-IN" && INDIC.test(combinedSay)) {
      rejected.push({ line: combinedSay, reason: "Not in the language the reader is using." });
      scriptFailed = true;
    }

    if (ctx.session.topicId && checkMechanism && !scriptFailed && hardToHear(combinedSay)) {
      rejected.push({ line: combinedSay, reason: "Too long or too twisted for one spoken question." });
      scriptFailed = true;
    }

    if (targetNode && checkMechanism && !scriptFailed && repeatsTheSlip(ctx, targetNode, combinedSay)) {
      rejected.push({ line: combinedSay, reason: "States the reader's mistake as if it were true." });
      scriptFailed = true;
    }

    if (totalWords > MAX_SPOKEN_WORDS) {
      rejected.push({ line: combinedSay, reason: "Exceeds the 60-word limit." });
      scriptFailed = true;
    }

    if (ctx.mode !== "explain" && ctx.action !== "complete") {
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

  const commands = accepted.map(({ command }) => (command.op === "say" ? { ...command, text: command.text.replace(/^[a-z]/, (c) => c.toUpperCase()) } : command));

  // Ensure a question about a target idea visually marks it on the graph.
  if (
    ctx.mode !== "explain" &&
    ctx.action !== "diagnostic" &&
    ctx.action !== "complete" &&
    ctx.nodeId !== null &&
    nodeMap.has(ctx.nodeId)
  ) {
    const targetId = ctx.nodeId;
    const marksTarget = commands.some(
      (cmd) =>
        (cmd.op === "circle" && cmd.nodeId === targetId) ||
        (cmd.op === "strike" && cmd.nodeId === targetId) ||
        (cmd.op === "trace" && cmd.to === targetId) ||
        (cmd.op === "underline" && cmd.nodeId === targetId)
    );
    if (!marksTarget) {
      commands.unshift({ op: "circle", nodeId: targetId });
      if (commands.length > MAX_COMMANDS) {
        let dropIdx = -1;
        for (let i = commands.length - 1; i >= 1; i -= 1) {
          if (commands[i].op !== "say") {
            dropIdx = i;
            break;
          }
        }
        commands.splice(dropIdx !== -1 ? dropIdx : commands.length - 1, 1);
      }
    }
  }

  return {
    commands,
    rejected,
    author: "planner",
  };
}
