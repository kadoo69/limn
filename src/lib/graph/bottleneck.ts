import type { BookGraph, Bottleneck, NodeBelief } from "../types";
import { descendantsWithDistance, parentsOf } from "./dag";

const READY_PARENT_BELIEF = 0.65;
const DOWNSTREAM_DECAY = 0.65;
const MISCONCEPTION_BOOST = 1.8;

function isMasteredBelief(belief: NodeBelief): boolean {
  if (belief.status === "misconception") return false;
  return belief.level >= 4 || belief.status === "mastered";
}

function buildReason(
  isMisconception: boolean,
  parentCount: number,
  readyRatio: number,
  unlocks: number
): string {
  const ideaWord = unlocks === 1 ? "idea" : "ideas";
  if (isMisconception) {
    if (unlocks > 0) {
      return `Fixing this misconception unlocks ${unlocks} downstream ${ideaWord}.`;
    }
    return "Fixing this misconception clears up a contradiction in your recall.";
  }
  if (parentCount === 0) {
    if (unlocks > 0) {
      return `This foundational idea unlocks ${unlocks} downstream ${ideaWord}.`;
    }
    return "This foundational idea is still unmastered.";
  }
  if (readyRatio === 1) {
    if (unlocks > 0) {
      return `All prerequisites are in place, and mastering this idea unlocks ${unlocks} downstream ${ideaWord}.`;
    }
    return "All prerequisites are in place for this idea.";
  }
  if (unlocks > 0) {
    return `Mastering this idea unlocks ${unlocks} downstream ${ideaWord}.`;
  }
  return "This idea is the highest-impact gap remaining.";
}

export function selectBottleneck(
  graph: Pick<BookGraph, "nodes" | "edges">,
  beliefs: Record<string, NodeBelief>,
  opts?: { exclude?: string[] }
): Bottleneck | null {
  const excluded = new Set<string>(opts?.exclude ?? []);

  let best: (Bottleneck & { depth: number; order: number }) | null = null;

  for (let i = 0; i < graph.nodes.length; i += 1) {
    const node = graph.nodes[i];
    if (excluded.has(node.id)) continue;

    const belief = beliefs[node.id];
    const currentBelief = belief?.belief ?? 0.1;
    const isMisconception = belief?.status === "misconception";

    if (belief && isMasteredBelief(belief)) {
      continue;
    }

    const parents = parentsOf(graph, node.id);
    let readyCount = 0;
    for (const parentId of parents) {
      const pb = beliefs[parentId];
      if (pb && (pb.belief >= READY_PARENT_BELIEF || isMasteredBelief(pb))) {
        readyCount += 1;
      }
    }
    const readyRatio = parents.length === 0 ? 1.0 : readyCount / parents.length;
    const prereqFactor = 0.35 + 0.65 * readyRatio;

    let downstreamUnlock = 0;
    let unlocks = 0;
    for (const { nodeId: descId, distance } of descendantsWithDistance(graph, node.id)) {
      const db = beliefs[descId];
      if (db && isMasteredBelief(db)) continue;
      unlocks += 1;
      downstreamUnlock += Math.pow(DOWNSTREAM_DECAY, distance) * (1 - (db?.belief ?? 0.1));
    }

    const misconceptionBoost = isMisconception ? MISCONCEPTION_BOOST : 1.0;
    const gap = 1 - currentBelief;
    const score = gap * (1 + downstreamUnlock) * prereqFactor * misconceptionBoost;

    const isBetter =
      best === null ||
      score > best.score + 1e-12 ||
      (Math.abs(score - best.score) <= 1e-12 &&
        (node.depth < best.depth || (node.depth === best.depth && i < best.order)));

    if (isBetter) {
      best = {
        nodeId: node.id,
        score,
        unlocks,
        reason: buildReason(isMisconception, parents.length, readyRatio, unlocks),
        depth: node.depth,
        order: i,
      };
    }
  }

  if (best === null) {
    return null;
  }

  return {
    nodeId: best.nodeId,
    score: best.score,
    unlocks: best.unlocks,
    reason: best.reason,
  };
}
