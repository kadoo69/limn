import type { ConceptEdge } from "../types";

export interface DagGraph {
  nodes: readonly { id: string }[];
  edges: readonly ConceptEdge[];
}

export function parentsOf(graph: Pick<DagGraph, "edges">, nodeId: string): string[] {
  const parents: string[] = [];
  const seen = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.to === nodeId && !seen.has(edge.from)) {
      seen.add(edge.from);
      parents.push(edge.from);
    }
  }
  return parents;
}

export function childrenOf(graph: Pick<DagGraph, "edges">, nodeId: string): string[] {
  const children: string[] = [];
  const seen = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.from === nodeId && !seen.has(edge.to)) {
      seen.add(edge.to);
      children.push(edge.to);
    }
  }
  return children;
}

export function descendantsWithDistance(
  graph: Pick<DagGraph, "edges">,
  nodeId: string
): { nodeId: string; distance: number }[] {
  const adj = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = adj.get(edge.from);
    if (list) {
      list.push(edge.to);
    } else {
      adj.set(edge.from, [edge.to]);
    }
  }

  const visited = new Set<string>([nodeId]);
  const result: { nodeId: string; distance: number }[] = [];
  const queue: { id: string; distance: number }[] = [{ id: nodeId, distance: 0 }];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    const neighbors = adj.get(current.id) ?? [];
    for (const nextId of neighbors) {
      if (visited.has(nextId)) continue;
      visited.add(nextId);
      const dist = current.distance + 1;
      result.push({ nodeId: nextId, distance: dist });
      queue.push({ id: nextId, distance: dist });
    }
  }

  return result;
}

/** Kahn's topological order. Returns fewer ids than graph.nodes when a cycle is present. */
export function topoOrder(graph: DagGraph): string[] {
  const nodeIds = new Set<string>();
  const orderedIds: string[] = [];
  for (const node of graph.nodes) {
    if (!nodeIds.has(node.id)) {
      nodeIds.add(node.id);
      orderedIds.push(node.id);
    }
  }

  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const id of orderedIds) {
    inDegree.set(id, 0);
    adj.set(id, []);
  }

  const seenPairs = new Set<string>();
  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    const pairKey = `${edge.from}\0${edge.to}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    adj.get(edge.from)?.push(edge.to);
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const id of orderedIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }

  const order: string[] = [];
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head];
    head += 1;
    order.push(curr);

    const neighbors = adj.get(curr) ?? [];
    for (const nextId of neighbors) {
      const nextDeg = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) {
        queue.push(nextId);
      }
    }
  }

  return order;
}
