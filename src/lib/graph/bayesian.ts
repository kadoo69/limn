import type { BookGraph, NodeBelief, ScoredNode } from "../types";
import { parentsOf, topoOrder } from "./dag";

const PRIOR_BELIEF = 0.1;
const MIN_BELIEF = 0.02;
const MAX_BELIEF = 0.98;
const DEFAULT_EXPLAINED_THRESHOLD = 0.68;
const MENTIONED_THRESHOLD = 0.65;
const CONTRADICTED_THRESHOLD = 0.72;
const MASTERED_BELIEF_THRESHOLD = 0.75;
const MISCONCEPTION_LR = 0.2;
const MENTIONED_LR = 1.6;
const RIPPLE_DELTA_THRESHOLD = 0.25;
const RIPPLE_DAMPING = 0.22;
const RIPPLE_PARENT_CAP = 0.62;

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function makeDefaultBelief(nodeId: string): NodeBelief {
  return {
    nodeId,
    belief: PRIOR_BELIEF,
    level: 0,
    status: "unknown",
    independentChecks: 0,
    passedDevilsAdvocate: false,
    attempts: 0,
    lastRevealTurn: null,
    lastCheckedTurn: null,
  };
}

function cloneBelief(belief: NodeBelief): NodeBelief {
  return { ...belief };
}

export function initBeliefs(graph: Pick<BookGraph, "nodes">): Record<string, NodeBelief> {
  const beliefs: Record<string, NodeBelief> = {};
  for (const node of graph.nodes) {
    beliefs[node.id] = makeDefaultBelief(node.id);
  }
  return beliefs;
}

export function updateBeliefs(
  graph: Pick<BookGraph, "nodes" | "edges">,
  beliefs: Record<string, NodeBelief>,
  scored: readonly ScoredNode[],
  opts?: { explainedThreshold?: number }
): { beliefs: Record<string, NodeBelief> } {
  const explainedThreshold = opts?.explainedThreshold ?? DEFAULT_EXPLAINED_THRESHOLD;

  // Deep-clone beliefs map so callers' state is never mutated.
  const next: Record<string, NodeBelief> = {};
  const priorValues = new Map<string, number>();

  for (const [id, entry] of Object.entries(beliefs)) {
    next[id] = cloneBelief(entry);
    priorValues.set(id, entry.belief);
  }
  for (const node of graph.nodes) {
    if (!next[node.id]) {
      next[node.id] = makeDefaultBelief(node.id);
      priorValues.set(node.id, PRIOR_BELIEF);
    }
  }

  // Deduplicate by nodeId so one turn updates each node at most once.
  const seenScored = new Set<string>();
  const contradictedIds = new Set<string>();
  const explainedIds = new Set<string>();

  for (const s of scored) {
    if (seenScored.has(s.nodeId)) continue;
    const curr = next[s.nodeId];
    if (!curr) continue;
    seenScored.add(s.nodeId);

    const baseBelief = clamp(curr.belief, MIN_BELIEF, MAX_BELIEF);
    const odds = baseBelief / (1 - baseBelief);

    if (s.contradicted >= CONTRADICTED_THRESHOLD) {
      contradictedIds.add(s.nodeId);
      const updatedOdds = odds * MISCONCEPTION_LR;
      curr.belief = clamp(updatedOdds / (1 + updatedOdds), MIN_BELIEF, MAX_BELIEF);
      curr.status = "misconception";
      if (s.evidence && s.evidence.trim().length > 0) {
        curr.misconceptionSpan = s.evidence;
      }
    } else if (s.explained >= explainedThreshold) {
      explainedIds.add(s.nodeId);
      const lr = 1 + 14 * (s.explained - 0.5);
      const updatedOdds = odds * lr;
      curr.belief = clamp(updatedOdds / (1 + updatedOdds), MIN_BELIEF, MAX_BELIEF);
      if (s.evidence && s.evidence.trim().length > 0) {
        curr.evidenceSpan = s.evidence;
      }
      if (curr.belief >= MASTERED_BELIEF_THRESHOLD) {
        curr.status = "mastered";
      } else {
        curr.status = "partial";
      }
    } else if (s.explained + s.mentioned >= MENTIONED_THRESHOLD) {
      const updatedOdds = odds * MENTIONED_LR;
      curr.belief = clamp(updatedOdds / (1 + updatedOdds), MIN_BELIEF, MAX_BELIEF);
      if (curr.status === "unknown") {
        curr.status = "mentioned";
      }
    }
  }

  // Single-pass upward ripple in reverse topological order (child -> parent).
  // Never lifts a parent past 0.62, never lowers a parent already above 0.62, and never changes level.
  const reverseOrder = [...topoOrder(graph)].reverse();
  for (const childId of reverseOrder) {
    if (contradictedIds.has(childId)) continue;
    if (!explainedIds.has(childId)) continue;
    const child = next[childId];
    if (!child) continue;
    const before = priorValues.get(childId) ?? PRIOR_BELIEF;
    const delta = child.belief - before;
    if (delta <= RIPPLE_DELTA_THRESHOLD) continue;

    const boost = RIPPLE_DAMPING * delta;
    const parents = parentsOf(graph, childId);
    for (const parentId of parents) {
      if (contradictedIds.has(parentId)) continue;
      const parent = next[parentId];
      if (!parent) continue;
      if (parent.status === "misconception" || parent.status === "mastered" || parent.level >= 4) {
        continue;
      }
      if (parent.belief >= RIPPLE_PARENT_CAP) {
        continue;
      }
      parent.belief = Math.min(RIPPLE_PARENT_CAP, parent.belief + boost);
    }
  }

  return { beliefs: next };
}
