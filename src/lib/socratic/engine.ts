import type {
  BookGraph,
  Bottleneck,
  Command,
  LevelChange,
  MasteryLevel,
  NodeBelief,
  NodeStatus,
  ScoredNode,
  SessionState,
  SocraticAction,
  TurnRecord,
} from "../types";
import { initBeliefs, updateBeliefs } from "../graph/bayesian";
import { selectBottleneck } from "../graph/bottleneck";
import { descendantsWithDistance } from "../graph/dag";
import {
  findTopic,
  MAX_TOPIC_TURNS,
  topicProgress,
  topicView,
} from "../graph/topics";
import { applyTitleEcho, CHEAT_THRESHOLD, copiesTheLine } from "../verify/antiCheat";
import { normalizeText } from "../verify/grounding";
import { disagrees } from "../verify/marks";
import { isVerbatim } from "../verify/quotes";

const MENTIONED_THRESHOLD = 0.65;
const TARGET_ADDRESSED_THRESHOLD = 0.5;
const MASTERED_BELIEF_THRESHOLD = 0.75;
const DEVILS_ADVOCATE_MIN_DESCENDANTS = 2;
const REVIEW_INTERVAL_TURNS = 4;

const EDGE_PUNCT_RE = /^[.,!?？！।॥'"`\-:;()[\]]+|[.,!?？！।॥'"`\-:;()[\]]+$/g;

const LEADING_FILLERS = new Set<string>([
  "please",
  "pls",
  "hey",
  "ok",
  "okay",
  "yaar",
  "bhai",
  "ji",
  "zara",
  "कृपया",
  "प्लीज",
  "प्लीज़",
  "यार",
  "जी",
  "ज़रा",
]);

const TRAILING_FILLERS = new Set<string>([
  "please",
  "pls",
  "yaar",
  "bhai",
  "ji",
  "na",
  "कृपया",
  "प्लीज",
  "प्लीज़",
  "यार",
  "जी",
  "ना",
]);

const COMMAND_PHRASES: Record<Command, readonly string[]> = {
  just_tell_me: [
    // English
    "just tell me",
    "tell me",
    "tell me the answer",
    "just tell me the answer",
    "give me the answer",
    "show me the answer",
    "show the answer",
    "reveal",
    "reveal it",
    "reveal answer",
    "reveal the answer",
    "i give up",
    "give up",
    "i don't know",
    "i dont know",
    "idk",
    // Hinglish
    "bata do",
    "batao",
    "bata de",
    "bata dijiye",
    "batao na",
    "bata do na",
    "seedha bata do",
    "seedha batao",
    "bas bata do",
    "answer bata do",
    "answer batao",
    "jawab bata do",
    "jawab batao",
    "uttar batao",
    "uttar bata do",
    "mujhe bata do",
    "mujhe batao",
    "nahi pata",
    "nahin pata",
    "pata nahi",
    "pata nahin",
    // Devanagari
    "बता दो",
    "बताओ",
    "बता दे",
    "बता दीजिए",
    "बताओ ना",
    "बता दो ना",
    "सीधा बता दो",
    "सीधा बताओ",
    "बस बता दो",
    "जवाब बता दो",
    "जवाब बताओ",
    "उत्तर बताओ",
    "उत्तर बता दो",
    "मुझे बता दो",
    "मुझे बताओ",
    "नहीं पता",
    "पता नहीं",
  ],
  harder: [
    // English
    "harder",
    "make it harder",
    "go harder",
    "tougher",
    "more difficult",
    "harder questions",
    "increase difficulty",
    "challenge me",
    "harder mode",
    "step it up",
    // Hinglish
    "aur mushkil",
    "mushkil karo",
    "thoda mushkil",
    "zyada mushkil",
    "kathin karo",
    "aur kathin",
    "hard karo",
    "tough karo",
    "level badhao",
    "mushkil pucho",
    "mushkil poochho",
    "aur hard",
    // Devanagari
    "और मुश्किल",
    "मुश्किल करो",
    "थोड़ा मुश्किल",
    "ज्यादा मुश्किल",
    "ज़्यादा मुश्किल",
    "कठिन करो",
    "और कठिन",
    "कठिन पूछो",
    "मुश्किल पूछो",
    "स्तर बढ़ाओ",
  ],
  easier: [
    // English
    "easier",
    "make it easier",
    "go easier",
    "simpler",
    "less difficult",
    "easier questions",
    "decrease difficulty",
    "easy mode",
    "tone it down",
    "go easy",
    // Hinglish
    "aasan karo",
    "asan karo",
    "aur aasan",
    "thoda aasan",
    "easy karo",
    "simple karo",
    "saral karo",
    "aur saral",
    "aasan pucho",
    "aasan poochho",
    "halka karo",
    "thoda easy",
    // Devanagari
    "आसान करो",
    "और आसान",
    "थोड़ा आसान",
    "सरल करो",
    "और सरल",
    "आसान पूछो",
    "सरल पूछो",
    "हल्का करो",
  ],
  save_state: [
    // English
    "save state",
    "save",
    "save progress",
    "save my progress",
    "save session",
    "save my session",
    "export state",
    "export notes",
    "copy state",
    "resume code",
    // Hinglish
    "save karo",
    "state save karo",
    "progress save karo",
    "session save karo",
    "notes save karo",
    "save kar do",
    // Devanagari
    "सेव करो",
    "सेव कर दो",
    "स्टेट सेव करो",
    "प्रोग्रेस सेव करो",
    "सहेजो",
    "प्रगति सहेजो",
    "स्थिति सहेजो",
  ],
  show_progress: [
    // English
    "show progress",
    "progress",
    "my progress",
    "show my progress",
    "how am i doing",
    "status",
    "show status",
    "score",
    "my score",
    "summary",
    "show summary",
    // Hinglish
    "progress dikhao",
    "mera progress",
    "meri progress",
    "kitna hua",
    "kitna ho gaya",
    "score dikhao",
    "status dikhao",
    "progress batao",
    "kahan tak pahuncha",
    "kahan tak pahunche",
    // Devanagari
    "प्रोग्रेस दिखाओ",
    "प्रगति दिखाओ",
    "मेरी प्रगति",
    "मेरा प्रोग्रेस",
    "कितना हुआ",
    "कितना हो गया",
    "स्कोर दिखाओ",
    "स्थिति दिखाओ",
    "प्रोग्रेस बताओ",
    "प्रगति बताओ",
  ],
};

const PHRASE_TO_COMMAND = new Map<string, Command>();
for (const [cmd, phrases] of Object.entries(COMMAND_PHRASES) as [Command, readonly string[]][]) {
  for (const phrase of phrases) {
    PHRASE_TO_COMMAND.set(normalizeText(phrase), cmd);
  }
}

export interface AdvanceInput {
  transcript: string;
  source: "speech" | "typed" | "example";
  scored: ScoredNode[];
  cheat: number;
  command: Command | null;
  prismMs: number | null;
}

export interface AdvanceResult {
  session: SessionState;
  cheatBlocked: boolean;
  levelChanges: LevelChange[];
  unlocked: { from: string; to: string }[];
  next: {
    action: SocraticAction;
    nodeId: string | null;
    bottleneck: Bottleneck | null;
  };
}

function explainedThresholdFor(rigor: SessionState["rigor"]): number {
  if (rigor === "harder") return 0.78;
  if (rigor === "easier") return 0.6;
  return 0.68;
}

function cloneBeliefsMap(
  graph: BookGraph,
  beliefs: Record<string, NodeBelief>
): Record<string, NodeBelief> {
  const defaults = initBeliefs(graph);
  const cloned: Record<string, NodeBelief> = {};
  for (const [id, entry] of Object.entries(defaults)) {
    cloned[id] = beliefs[id] ? { ...beliefs[id] } : entry;
  }
  for (const [id, entry] of Object.entries(beliefs)) {
    if (!cloned[id]) {
      cloned[id] = { ...entry };
    }
  }
  return cloned;
}

function statusForLevel(level: MasteryLevel, belief: number, fallback: NodeStatus): NodeStatus {
  if (level >= 4) return "mastered";
  if (level >= 2) return "partial";
  if (level === 1) return "mentioned";
  if (belief >= 0.35) return "mentioned";
  return fallback === "misconception" ? "unknown" : fallback;
}

function allMastered(graph: BookGraph, beliefs: Record<string, NodeBelief>): boolean {
  if (graph.nodes.length === 0) return true;
  return graph.nodes.every((node) => (beliefs[node.id]?.level ?? 0) >= 4);
}

function pickInterleavedReviewNode(
  graph: BookGraph,
  beliefs: Record<string, NodeBelief>,
  currentTurn: number
): string | null {
  let bestId: string | null = null;
  let bestChecked = Number.POSITIVE_INFINITY;

  for (const node of graph.nodes) {
    const b = beliefs[node.id];
    if (!b || b.level < 4) continue;
    if (b.lastCheckedTurn === currentTurn) continue;
    const checked = b.lastCheckedTurn ?? -1;
    if (checked < bestChecked) {
      bestChecked = checked;
      bestId = node.id;
    }
  }

  return bestId;
}

function lastDevilsAdvocateTurn(
  history: readonly TurnRecord[],
  currentAction: SocraticAction,
  currentNodeId: string | null,
  currentTurn: number,
  nodeId: string
): number | null {
  if (currentAction === "devils_advocate" && currentNodeId === nodeId) {
    return currentTurn;
  }
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const rec = history[i];
    if (!rec.cheatBlocked && rec.action === "devils_advocate" && rec.targetNodeId === nodeId) {
      return rec.turn;
    }
  }
  return null;
}

export function newSession(graph: BookGraph): SessionState {
  return {
    bookId: graph.id,
    turn: 0,
    rigor: "normal",
    beliefs: initBeliefs(graph),
    currentAction: "diagnostic",
    currentNodeId: null,
    turnsSinceReview: 0,
    history: [],
  };
}

export function detectCommand(transcript: string): Command | null {
  const cleaned = normalizeText(transcript).replace(EDGE_PUNCT_RE, "").trim();
  if (cleaned.length === 0) {
    return null;
  }

  const direct = PHRASE_TO_COMMAND.get(cleaned);
  if (direct) {
    return direct;
  }

  // Strip at most one leading or trailing politeness filler word while keeping whole-utterance matching.
  const parts = cleaned.split(" ").filter((p) => p.length > 0);
  if (parts.length <= 1) {
    return null;
  }

  let start = 0;
  let end = parts.length;
  if (start < end && LEADING_FILLERS.has(parts[start])) {
    start += 1;
  }
  if (end > start && TRAILING_FILLERS.has(parts[end - 1])) {
    end -= 1;
  }
  if (start === 0 && end === parts.length) {
    return null;
  }

  const trimmed = parts.slice(start, end).join(" ").replace(EDGE_PUNCT_RE, "").trim();
  return PHRASE_TO_COMMAND.get(trimmed) ?? null;
}

function pickTopicFollowUp(
  view: BookGraph,
  beliefs: Record<string, NodeBelief>,
  excludeIds?: readonly string[],
  only?: string
): Bottleneck | null {
  const excluded = new Set<string>(excludeIds ?? []);

  const pickFrom = (skipExcluded: boolean): Bottleneck | null => {
    let bestIndex = -1;
    let bestDisputed = false;
    let bestDepth = Number.POSITIVE_INFINITY;
    let bestUnlocks = -1;
    let bestNodeId = "";

    for (let i = 0; i < view.nodes.length; i += 1) {
      const node = view.nodes[i];
      if (skipExcluded && excluded.has(node.id)) continue;
      if (only !== undefined && node.id !== only) continue;

      const b = beliefs[node.id];
      const level = b?.level ?? 0;
      const status = b?.status ?? "unknown";
      const isDisputed = status === "misconception";
      if (!isDisputed && level >= 3) continue;

      const unlocks = descendantsWithDistance(view, node.id).filter(({ nodeId }) => {
        const db = beliefs[nodeId];
        return db?.status === "misconception" || (db?.level ?? 0) < 3;
      }).length;

      // Priority: disputed first, then most fundamental (lowest depth, then more uncovered descendants), then book order.
      const isBetter =
        bestIndex === -1 ||
        (isDisputed !== bestDisputed && isDisputed) ||
        (isDisputed === bestDisputed &&
          (node.depth < bestDepth ||
            (node.depth === bestDepth &&
              (unlocks > bestUnlocks || (unlocks === bestUnlocks && i < bestIndex)))));

      if (isBetter) {
        bestIndex = i;
        bestDisputed = isDisputed;
        bestDepth = node.depth;
        bestUnlocks = unlocks;
        bestNodeId = node.id;
      }
    }

    if (bestIndex === -1) return null;

    const beliefVal = beliefs[bestNodeId]?.belief ?? 0.1;
    const score = (1 - beliefVal) * (bestDisputed ? 1.8 : 1.0);
    const reason = bestDisputed
      ? "Clearing up this disputed point comes first."
      : "This point in the topic has not been covered yet.";

    return {
      nodeId: bestNodeId,
      score,
      unlocks: bestUnlocks,
      reason,
    };
  };

  return pickFrom(true) ?? pickFrom(false);
}

export function advance(
  graph: BookGraph,
  session: SessionState,
  input: AdvanceInput
): AdvanceResult {
  if (session.topicId) {
    const topic = findTopic(graph, session.topicId);
    if (topic) {
      return advanceInTopic(graph, session, input, topic.id);
    }
  }
  return advanceBook(graph, session, input);
}

function advanceInTopic(
  graph: BookGraph,
  session: SessionState,
  input: AdvanceInput,
  topicId: string
): AdvanceResult {
  const fullBeliefs = cloneBeliefsMap(graph, session.beliefs);
  const view = topicView(graph, topicId);
  const scopedBeliefs: Record<string, NodeBelief> = {};
  for (const node of view.nodes) {
    scopedBeliefs[node.id] = { ...fullBeliefs[node.id] };
  }

  const scopedSession: SessionState = {
    ...session,
    beliefs: scopedBeliefs,
  };

  const scopedResult = advanceBook(view, scopedSession, input);

  // Merge only this topic's updated beliefs back so beliefs outside the topic are never lost.
  const mergedBeliefs: Record<string, NodeBelief> = { ...fullBeliefs };
  for (const node of view.nodes) {
    const updated = scopedResult.session.beliefs[node.id];
    if (updated) {
      mergedBeliefs[node.id] = { ...updated };
    }
  }

  const isRealAnswer =
    !scopedResult.cheatBlocked &&
    input.command === null &&
    input.transcript.trim().length > 0;

  const nextTopicTurns = isRealAnswer
    ? (session.topicTurns ?? 0) + 1
    : (session.topicTurns ?? 0);

  let nextAction = scopedResult.next.action;
  let nextNodeId = scopedResult.next.nodeId;
  let nextBottleneck = scopedResult.next.bottleneck;

  if (isRealAnswer) {
    const progress = topicProgress(
      graph,
      { ...scopedResult.session, beliefs: mergedBeliefs },
      topicId
    );
    const inMissRecovery =
      nextAction === "probe_narrower" ||
      nextAction === "point_to_passage" ||
      nextAction === "reveal_and_retest";

    if (progress.done || (nextTopicTurns >= MAX_TOPIC_TURNS && !inMissRecovery)) {
      nextAction = "complete";
      nextNodeId = null;
      nextBottleneck = null;
    } else if (!inMissRecovery) {
      const excludeIds: string[] = [];
      if (
        session.currentNodeId !== null &&
        (session.currentAction === "reveal_and_retest" ||
          (mergedBeliefs[session.currentNodeId]?.status !== "misconception" &&
            (mergedBeliefs[session.currentNodeId]?.level ?? 0) >= 3))
      ) {
        excludeIds.push(session.currentNodeId);
      }
      // The clearest slip in this answer comes first, so the book opens at the line that answers those very words.
      const slip = input.scored
        .filter((s) => disagrees(s) && mergedBeliefs[s.nodeId]?.status === "misconception")
        .sort((a, b) => b.contradicted - a.contradicted)[0];
      const chosen =
        (slip && pickTopicFollowUp(view, mergedBeliefs, [], slip.nodeId)) ??
        pickTopicFollowUp(view, mergedBeliefs, excludeIds);
      if (chosen !== null) {
        nextAction = "next_bottleneck";
        nextNodeId = chosen.nodeId;
        nextBottleneck = chosen;
      } else {
        nextAction = "complete";
        nextNodeId = null;
        nextBottleneck = null;
      }
    }
  } else if (
    input.command === "just_tell_me" &&
    session.currentNodeId === null &&
    nextAction === "next_bottleneck"
  ) {
    const chosen = pickTopicFollowUp(view, mergedBeliefs);
    if (chosen !== null) {
      nextNodeId = chosen.nodeId;
      nextBottleneck = chosen;
    }
  }

  const nextSession: SessionState = {
    ...scopedResult.session,
    beliefs: mergedBeliefs,
    topicId,
    topicTurns: nextTopicTurns,
    currentAction: nextAction,
    currentNodeId: nextNodeId,
  };

  return {
    ...scopedResult,
    session: nextSession,
    next: {
      action: nextAction,
      nodeId: nextNodeId,
      bottleneck: nextBottleneck,
    },
  };
}

function advanceBook(
  graph: BookGraph,
  session: SessionState,
  input: AdvanceInput
): AdvanceResult {
  const baseBeliefs = cloneBeliefsMap(graph, session.beliefs);
  const nodeMap = new Map(graph.nodes.map((node) => [node.id, node]));

  // 1. Hard anti-cheat gate: cheat >= 0.65 changes nothing in mastery/turn/action state.
  if (input.cheat >= CHEAT_THRESHOLD) {
    const record: TurnRecord = {
      turn: session.turn,
      transcript: input.transcript,
      source: input.source,
      action: session.currentAction,
      targetNodeId: session.currentNodeId,
      scored: [],
      cheatBlocked: true,
      levelChanges: [],
      prismMs: input.prismMs,
    };

    const nextSession: SessionState = {
      ...session,
      beliefs: baseBeliefs,
      history: [...session.history, record],
    };

    const bottleneck =
      session.currentAction === "complete" ? null : selectBottleneck(graph, baseBeliefs);

    return {
      session: nextSession,
      cheatBlocked: true,
      levelChanges: [],
      unlocked: [],
      next: {
        action: session.currentAction,
        nodeId: session.currentNodeId,
        bottleneck,
      },
    };
  }

  // 2. Spoken commands (never count as a miss).
  if (input.command !== null) {
    const cmd = input.command;
    let nextRigor = session.rigor;
    let nextTurn = session.turn;
    let nextAction = session.currentAction;
    let nextNodeId = session.currentNodeId;

    if (cmd === "harder") {
      nextRigor = "harder";
    } else if (cmd === "easier") {
      nextRigor = "easier";
    } else if (cmd === "just_tell_me") {
      if (session.currentNodeId !== null && baseBeliefs[session.currentNodeId]) {
        nextTurn = session.turn + 1;
        baseBeliefs[session.currentNodeId] = {
          ...baseBeliefs[session.currentNodeId],
          lastRevealTurn: nextTurn,
        };
        nextAction = "reveal_and_retest";
        nextNodeId = session.currentNodeId;
      } else if (allMastered(graph, baseBeliefs)) {
        nextAction = "complete";
        nextNodeId = null;
      } else {
        const firstBottleneck = selectBottleneck(graph, baseBeliefs);
        if (firstBottleneck !== null) {
          nextAction = "next_bottleneck";
          nextNodeId = firstBottleneck.nodeId;
        } else {
          nextAction = "complete";
          nextNodeId = null;
        }
      }
    }

    const record: TurnRecord = {
      turn: nextTurn,
      transcript: input.transcript,
      source: input.source,
      action: session.currentAction,
      targetNodeId: session.currentNodeId,
      scored: [],
      cheatBlocked: false,
      levelChanges: [],
      prismMs: input.prismMs,
    };

    const nextSession: SessionState = {
      ...session,
      turn: nextTurn,
      rigor: nextRigor,
      beliefs: baseBeliefs,
      currentAction: nextAction,
      currentNodeId: nextNodeId,
      history: [...session.history, record],
    };

    const bottleneck = nextAction === "complete" ? null : selectBottleneck(graph, baseBeliefs);

    return {
      session: nextSession,
      cheatBlocked: false,
      levelChanges: [],
      unlocked: [],
      next: {
        action: nextAction,
        nodeId: nextNodeId,
        bottleneck,
      },
    };
  }

  // 3. Empty transcript: no-op (silence is not a miss and does not advance the session).
  if (input.transcript.trim().length === 0) {
    const nextSession: SessionState = {
      ...session,
      beliefs: baseBeliefs,
      history: [...session.history],
    };
    const bottleneck =
      session.currentAction === "complete" ? null : selectBottleneck(graph, baseBeliefs);
    return {
      session: nextSession,
      cheatBlocked: false,
      levelChanges: [],
      unlocked: [],
      next: {
        action: session.currentAction,
        nodeId: session.currentNodeId,
        bottleneck,
      },
    };
  }

  // 4. Normal turn: deduplicate scored nodes, enforce title-echo cap and verbatim evidence.
  const explainedThreshold = explainedThresholdFor(session.rigor);
  const nextTurn = session.turn + 1;

  const effectiveScored: ScoredNode[] = [];
  const seenScoredIds = new Set<string>();
  for (const rawScore of input.scored) {
    if (seenScoredIds.has(rawScore.nodeId)) continue;
    const node = nodeMap.get(rawScore.nodeId);
    if (!node) continue;
    seenScoredIds.add(rawScore.nodeId);

    const capped = applyTitleEcho(input.transcript, node, rawScore);
    const verifiedEvidence =
      capped.evidence && isVerbatim(capped.evidence, input.transcript)
        ? capped.evidence
        : undefined;
    effectiveScored.push({
      ...capped,
      evidence: verifiedEvidence,
    });
  }

  const { beliefs: updatedBeliefs } = updateBeliefs(graph, baseBeliefs, effectiveScored, {
    explainedThreshold,
  });

  const scoredById = new Map<string, ScoredNode>(effectiveScored.map((s) => [s.nodeId, s]));
  const levelChanges: LevelChange[] = [];
  const newlyLevel4Ids: string[] = [];

  // 5. Deterministic level progression per scored node.
  for (const s of effectiveScored) {
    const prev = baseBeliefs[s.nodeId];
    const curr = updatedBeliefs[s.nodeId];
    if (!prev || !curr) continue;

    const isTarget = s.nodeId === session.currentNodeId;
    const wasRevealedLastTurn =
      (prev.lastRevealTurn !== null && prev.lastRevealTurn === session.turn) ||
      (isTarget && session.currentAction === "reveal_and_retest");

    if (disagrees(s)) {
      const nextLevel: MasteryLevel =
        prev.level > 0 ? (Math.max(1, prev.level - 1) as MasteryLevel) : 0;
      curr.level = nextLevel;
      curr.status = "misconception";
      curr.lastCheckedTurn = nextTurn;
      if (nextLevel < 5) {
        curr.passedDevilsAdvocate = false;
      }
      if (nextLevel < 4) {
        curr.independentChecks = Math.min(curr.independentChecks, 1);
      }
      if (nextLevel !== prev.level) {
        levelChanges.push({
          nodeId: s.nodeId,
          from: prev.level,
          to: nextLevel,
          reason: "Contradicted the concept.",
        });
      }
    } else if (s.explained >= explainedThreshold) {
      curr.attempts = 0;
      curr.lastCheckedTurn = nextTurn;

      if (isTarget && session.currentAction === "devils_advocate" && prev.level === 4) {
        if (!wasRevealedLastTurn && prev.lastCheckedTurn !== nextTurn) {
          curr.independentChecks = prev.independentChecks + 1;
        }
        curr.passedDevilsAdvocate = true;
        curr.level = 5;
        curr.status = "mastered";
        levelChanges.push({
          nodeId: s.nodeId,
          from: 4,
          to: 5,
          reason: "Defended the idea against a counter-case.",
        });
      } else if (wasRevealedLastTurn) {
        // Right after a reveal: no independent check and no level promotion yet.
        curr.level = prev.level;
        curr.status = curr.level >= 4 ? "mastered" : "partial";
      } else if (session.topicId && prev.status === "misconception" && prev.lastCheckedTurn === session.turn) {
        // The book has just opened at this line. Typing it out proves nothing, and saying it anew is done with help.
        if (copiesTheLine(input.transcript, nodeMap.get(s.nodeId)?.verbatimPassage ?? "")) {
          curr.level = prev.level;
          curr.belief = prev.belief;
          curr.status = "misconception";
        } else {
          curr.level = Math.max(prev.level, 3) as MasteryLevel;
          curr.status = statusForLevel(curr.level, curr.belief, "partial");
          if (curr.level !== prev.level) {
            levelChanges.push({ nodeId: s.nodeId, from: prev.level, to: curr.level, reason: "Put right after the book disagreed." });
          }
        }
      } else {
        const earnedCheck = prev.lastCheckedTurn !== nextTurn;
        const nextChecks = earnedCheck ? prev.independentChecks + 1 : prev.independentChecks;
        curr.independentChecks = nextChecks;

        const isOpenNoMiss =
          prev.attempts === 0 &&
          (!isTarget ||
            session.currentAction === "diagnostic" ||
            session.currentAction === "next_bottleneck" ||
            session.currentAction === "interleaved_review");

        let nextLevel: MasteryLevel = prev.level;
        let reason = "";

        if (nextChecks >= 2 && curr.belief >= MASTERED_BELIEF_THRESHOLD) {
          if (prev.level < 4) {
            nextLevel = 4;
            reason = "Explained independently across separate turns.";
          }
        } else if (nextChecks >= 1) {
          const firstTarget: MasteryLevel = isOpenNoMiss ? 3 : 2;
          if (prev.level < firstTarget) {
            nextLevel = firstTarget;
            reason = isOpenNoMiss
              ? "Explained clearly on an open question with no miss."
              : "Explained the mechanism after guidance.";
          }
        }

        curr.level = nextLevel;
        curr.status = statusForLevel(nextLevel, curr.belief, "partial");

        if (nextLevel !== prev.level) {
          levelChanges.push({
            nodeId: s.nodeId,
            from: prev.level,
            to: nextLevel,
            reason,
          });
          if (prev.level < 4 && nextLevel === 4) {
            newlyLevel4Ids.push(s.nodeId);
          }
        }
      }
    } else if (s.explained + s.mentioned >= MENTIONED_THRESHOLD || s.capped === true) {
      if (prev.level === 0) {
        curr.level = 1;
        curr.status = prev.status === "misconception" ? "misconception" : "mentioned";
        levelChanges.push({
          nodeId: s.nodeId,
          from: 0,
          to: 1,
          reason: s.capped
            ? "Repeated the title without explaining the mechanism."
            : "Mentioned the idea without explaining the mechanism.",
        });
      } else {
        curr.level = prev.level;
        curr.status =
          prev.status === "misconception"
            ? "misconception"
            : statusForLevel(curr.level, curr.belief, prev.status);
      }
    } else {
      curr.level = prev.level;
      curr.status =
        prev.status === "misconception"
          ? "misconception"
          : statusForLevel(curr.level, curr.belief, prev.status);
    }
  }

  // 6. Resolve outcome on the active target question (including target absent from scored).
  const targetId = session.currentNodeId;
  const targetScore = targetId ? scoredById.get(targetId) ?? null : null;
  const targetExplained =
    targetScore !== null &&
    targetScore.explained >= explainedThreshold &&
    !disagrees(targetScore);
  const targetContradicted =
    targetScore !== null && disagrees(targetScore);

  let nextAction: SocraticAction | null = null;
  let nextNodeId: string | null = null;
  let nextTurnsSinceReview =
    session.currentAction === "interleaved_review" ? 0 : session.turnsSinceReview + 1;

  if (targetId !== null && updatedBeliefs[targetId]) {
    const prevTarget = baseBeliefs[targetId];
    const currTarget = updatedBeliefs[targetId];

    const targetAddressed =
      targetScore !== null &&
      targetScore.explained + targetScore.mentioned + targetScore.contradicted >=
        TARGET_ADDRESSED_THRESHOLD;

    let strongestOtherContradiction: ScoredNode | null = null;
    for (const s of effectiveScored) {
      if (s.nodeId === targetId) continue;
      if (!disagrees(s)) continue;
      if (
        strongestOtherContradiction === null ||
        s.contradicted > strongestOtherContradiction.contradicted
      ) {
        strongestOtherContradiction = s;
      }
    }

    if (session.currentAction === "reveal_and_retest") {
      // Always move on after a reveal_and_retest turn so a stuck reader never loops on one idea.
      currTarget.attempts = 0;
      currTarget.lastCheckedTurn = nextTurn;
    } else if (
      session.currentAction !== "diagnostic" &&
      session.currentAction !== "complete" &&
      !targetAddressed &&
      strongestOtherContradiction !== null &&
      updatedBeliefs[strongestOtherContradiction.nodeId]
    ) {
      // Target was ignored while contradicting another idea: probe the contradiction with no miss on target.
      const otherId = strongestOtherContradiction.nodeId;
      updatedBeliefs[otherId].attempts = 1;
      nextAction = "probe_narrower";
      nextNodeId = otherId;
    } else if (session.currentAction === "interleaved_review") {
      if (!targetExplained) {
        if (!targetContradicted) {
          const prevLvl = prevTarget.level;
          const droppedLvl: MasteryLevel =
            prevLvl > 0 ? (Math.max(1, prevLvl - 1) as MasteryLevel) : 0;
          currTarget.level = droppedLvl;
          currTarget.passedDevilsAdvocate = false;
          currTarget.lastCheckedTurn = nextTurn;
          if (droppedLvl < 4) {
            currTarget.independentChecks = Math.min(currTarget.independentChecks, 1);
          }
          currTarget.status = statusForLevel(droppedLvl, currTarget.belief, "unknown");
          if (droppedLvl !== prevLvl) {
            levelChanges.push({
              nodeId: targetId,
              from: prevLvl,
              to: droppedLvl,
              reason: "Missed interleaved review.",
            });
          }
        }
        if (currTarget.level < 4) {
          currTarget.attempts = 1;
          nextAction = "probe_narrower";
          nextNodeId = targetId;
        }
      }
    } else if (session.currentAction === "devils_advocate") {
      if (!targetExplained) {
        currTarget.lastCheckedTurn = nextTurn;
        if (targetContradicted && currTarget.level < 4) {
          currTarget.attempts = 1;
          nextAction = "probe_narrower";
          nextNodeId = targetId;
        }
      }
    } else if (
      session.currentAction === "next_bottleneck" ||
      session.currentAction === "probe_narrower" ||
      session.currentAction === "point_to_passage"
    ) {
      if (!targetExplained) {
        const nextAttempts = Math.min(3, prevTarget.attempts + 1);
        currTarget.attempts = nextAttempts;
        currTarget.lastCheckedTurn = nextTurn;
        if (nextAttempts === 1) {
          nextAction = "probe_narrower";
          nextNodeId = targetId;
        } else if (nextAttempts === 2) {
          nextAction = "point_to_passage";
          nextNodeId = targetId;
        } else {
          currTarget.lastRevealTurn = nextTurn;
          nextAction = "reveal_and_retest";
          nextNodeId = targetId;
        }
      }
    }
  }

  // 7. Compute edges unlocked on this turn (parent just reached level 4+).
  const unlocked: { from: string; to: string }[] = [];
  for (const edge of graph.edges) {
    const prevFrom = baseBeliefs[edge.from];
    const currFrom = updatedBeliefs[edge.from];
    if (prevFrom && currFrom && prevFrom.level < 4 && currFrom.level >= 4) {
      unlocked.push({ from: edge.from, to: edge.to });
    }
  }

  // 8. Select next action if not locked into miss recovery.
  let chosenBottleneck: Bottleneck | null = null;
  if (nextAction === null) {
    if (allMastered(graph, updatedBeliefs)) {
      nextAction = "complete";
      nextNodeId = null;
    } else {
      // Devil's advocate after reaching level 4 on an idea with at least 2 descendants.
      const prioritizedL4 = [
        ...(targetId && newlyLevel4Ids.includes(targetId) ? [targetId] : []),
        ...newlyLevel4Ids.filter((id) => id !== targetId),
      ];
      const daCandidate = prioritizedL4.find(
        (id) => descendantsWithDistance(graph, id).length >= DEVILS_ADVOCATE_MIN_DESCENDANTS
      );

      if (daCandidate) {
        nextAction = "devils_advocate";
        nextNodeId = daCandidate;
      } else if (nextTurnsSinceReview >= REVIEW_INTERVAL_TURNS) {
        const reviewId = pickInterleavedReviewNode(graph, updatedBeliefs, nextTurn);
        if (reviewId !== null) {
          const reviewBelief = updatedBeliefs[reviewId];
          const lastDa = lastDevilsAdvocateTurn(
            session.history,
            session.currentAction,
            session.currentNodeId,
            nextTurn,
            reviewId
          );
          const promoteToDa =
            reviewBelief !== undefined &&
            reviewBelief.level === 4 &&
            !reviewBelief.passedDevilsAdvocate &&
            (lastDa === null || nextTurn - lastDa >= REVIEW_INTERVAL_TURNS);
          nextAction = promoteToDa ? "devils_advocate" : "interleaved_review";
          nextNodeId = reviewId;
          nextTurnsSinceReview = 0;
        }
      }

      if (nextAction === null) {
        // Avoid repeating an idea just answered after a successful explanation or reveal_and_retest.
        const excludeSet = new Set<string>();
        if (
          targetId !== null &&
          (targetExplained || session.currentAction === "reveal_and_retest")
        ) {
          excludeSet.add(targetId);
        } else if (session.currentAction === "diagnostic") {
          for (const s of effectiveScored) {
            if (s.explained >= explainedThreshold && !disagrees(s)) {
              excludeSet.add(s.nodeId);
            }
          }
        }
        const excludeIds = excludeSet.size > 0 ? Array.from(excludeSet) : undefined;
        chosenBottleneck =
          (excludeIds ? selectBottleneck(graph, updatedBeliefs, { exclude: excludeIds }) : null) ??
          selectBottleneck(graph, updatedBeliefs);
        if (chosenBottleneck !== null) {
          nextAction = "next_bottleneck";
          nextNodeId = chosenBottleneck.nodeId;
        } else {
          nextAction = "complete";
          nextNodeId = null;
        }
      }
    }
  }

  const record: TurnRecord = {
    turn: nextTurn,
    transcript: input.transcript,
    source: input.source,
    action: session.currentAction,
    targetNodeId: session.currentNodeId,
    scored: effectiveScored,
    cheatBlocked: false,
    levelChanges,
    prismMs: input.prismMs,
  };

  const nextSession: SessionState = {
    ...session,
    turn: nextTurn,
    beliefs: updatedBeliefs,
    currentAction: nextAction,
    currentNodeId: nextNodeId,
    turnsSinceReview: nextTurnsSinceReview,
    history: [...session.history, record],
  };

  const bottleneck =
    nextAction === "complete"
      ? null
      : chosenBottleneck ?? selectBottleneck(graph, updatedBeliefs);

  return {
    session: nextSession,
    cheatBlocked: false,
    levelChanges,
    unlocked,
    next: {
      action: nextAction,
      nodeId: nextNodeId,
      bottleneck,
    },
  };
}
