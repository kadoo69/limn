import { describe, expect, it } from "vitest";
import type { BookGraph, ConceptEdge, ConceptNode } from "@/lib/types";
import { initBeliefs, updateBeliefs } from "@/lib/graph/bayesian";
import { selectBottleneck } from "@/lib/graph/bottleneck";
import { pickCandidates } from "@/lib/graph/candidates";
import { childrenOf, descendantsWithDistance, parentsOf, topoOrder } from "@/lib/graph/dag";
import { newSession } from "@/lib/socratic/engine";
import { createHindiGraph, createSampleGraph, makeScored } from "./fixture";

describe("dag helpers", () => {
  it("computes parents, children, shortest descendant distances, and topological order", () => {
    const graph = createSampleGraph();
    expect(parentsOf(graph, "n_plasticity")).toEqual([]);
    expect(parentsOf(graph, "n_pathways")).toEqual(["n_plasticity"]);
    expect(childrenOf(graph, "n_plasticity")).toEqual(["n_pathways", "n_flywheel"]);

    const desc = descendantsWithDistance(graph, "n_plasticity");
    const byId = new Map(desc.map((d) => [d.nodeId, d.distance]));
    expect(byId.get("n_pathways")).toBe(1);
    expect(byId.get("n_flywheel")).toBe(1);
    expect(byId.get("n_automaticity")).toBe(2);
    expect(byId.get("n_attention")).toBe(2);
    expect(desc).toHaveLength(4);

    // Diamond graph gives shortest distance = 1 when direct edge also exists.
    const diamondEdges: ConceptEdge[] = [
      { from: "a", to: "b", relation: "requires" },
      { from: "b", to: "c", relation: "requires" },
      { from: "a", to: "c", relation: "extends" },
    ];
    const diamondDesc = descendantsWithDistance({ edges: diamondEdges }, "a");
    expect(diamondDesc.find((d) => d.nodeId === "c")?.distance).toBe(1);

    const order = topoOrder(graph);
    expect(order).toHaveLength(graph.nodes.length);
    for (const edge of graph.edges) {
      expect(order.indexOf(edge.from)).toBeLessThan(order.indexOf(edge.to));
    }
  });

  it("handles cycles safely in descendantsWithDistance and topoOrder", () => {
    const cyclic = {
      nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
      edges: [
        { from: "a", to: "b", relation: "requires" as const },
        { from: "b", to: "a", relation: "requires" as const },
        { from: "b", to: "c", relation: "extends" as const },
      ],
    };
    const desc = descendantsWithDistance(cyclic, "a");
    expect(desc).toEqual([
      { nodeId: "b", distance: 1 },
      { nodeId: "c", distance: 2 },
    ]);
    expect(topoOrder(cyclic).length).toBeLessThan(cyclic.nodes.length);
  });
});

describe("bayesian belief updates and upward ripple", () => {
  it("applies exact log-odds formulas for explained, mentioned, and contradicted without mutating input", () => {
    const graph = createSampleGraph();
    const initial = initBeliefs(graph);
    const beforeSnapshot = JSON.stringify(initial);

    // Explained at 0.85: LR = 1 + 14 * 0.35 = 5.9, O = 0.1/0.9, O' = 5.9/9, b = 5.9 / 14.9.
    const res1 = updateBeliefs(graph, initial, [
      makeScored("n_plasticity", {
        explained: 0.85,
        mentioned: 0.1,
        absent: 0.05,
        evidence: "Tissue yields and retains shape.",
      }),
      makeScored("n_flywheel", { mentioned: 0.75, explained: 0.1, absent: 0.15 }),
    ]);

    expect(JSON.stringify(initial)).toBe(beforeSnapshot);
    expect(res1.beliefs.n_plasticity.belief).toBeCloseTo(5.9 / 14.9, 5);
    expect(res1.beliefs.n_plasticity.evidenceSpan).toBe("Tissue yields and retains shape.");
    expect(res1.beliefs.n_plasticity.status).toBe("partial");

    // Mentioned: LR = 1.6, O' = 1.6/9, b = 1.6 / 10.6.
    expect(res1.beliefs.n_flywheel.belief).toBeCloseTo(1.6 / 10.6, 5);
    expect(res1.beliefs.n_flywheel.status).toBe("mentioned");

    // Contradiction: LR = 0.20, status = misconception, misconceptionSpan saved.
    const res2 = updateBeliefs(graph, res1.beliefs, [
      makeScored("n_plasticity", {
        contradicted: 0.8,
        explained: 0.05,
        mentioned: 0.05,
        absent: 0.1,
        evidence: "Habits are purely mental.",
      }),
    ]);
    const o1 = res1.beliefs.n_plasticity.belief / (1 - res1.beliefs.n_plasticity.belief);
    const expectedMis = (o1 * 0.2) / (1 + o1 * 0.2);
    expect(res2.beliefs.n_plasticity.belief).toBeCloseTo(expectedMis, 5);
    expect(res2.beliefs.n_plasticity.status).toBe("misconception");
    expect(res2.beliefs.n_plasticity.misconceptionSpan).toBe("Habits are purely mental.");
  });

  it("ripples upward by 0.22 * delta when delta > 0.25, caps parent at 0.62, never lowers higher parents, and never changes level", () => {
    const graph = createSampleGraph();
    const beliefs = initBeliefs(graph);

    // Explain child n_pathways strongly: prior 0.10 -> LR = 6.6 -> b = 6.6/15.6 = 0.423077 (delta = 0.323077 > 0.25).
    const res = updateBeliefs(graph, beliefs, [
      makeScored("n_pathways", { explained: 0.9, mentioned: 0.05, absent: 0.05 }),
    ]);

    const delta = res.beliefs.n_pathways.belief - 0.1;
    expect(delta).toBeGreaterThan(0.25);
    expect(res.beliefs.n_plasticity.belief).toBeCloseTo(0.1 + 0.22 * delta, 5);
    expect(res.beliefs.n_plasticity.level).toBe(0);

    // Parent near 0.62 must be capped at 0.62.
    const nearCap = initBeliefs(graph);
    nearCap.n_plasticity = { ...nearCap.n_plasticity, belief: 0.6, level: 2, status: "partial" };
    const cappedRes = updateBeliefs(graph, nearCap, [
      makeScored("n_pathways", { explained: 0.95, mentioned: 0.05, absent: 0 }),
    ]);
    expect(cappedRes.beliefs.n_plasticity.belief).toBe(0.62);
    expect(cappedRes.beliefs.n_plasticity.level).toBe(2);

    // Parent already above 0.62 (e.g. 0.70) must NOT be lowered to 0.62 or lifted further.
    const aboveCap = initBeliefs(graph);
    aboveCap.n_plasticity = { ...aboveCap.n_plasticity, belief: 0.7, level: 3, status: "partial" };
    const aboveRes = updateBeliefs(graph, aboveCap, [
      makeScored("n_pathways", { explained: 0.95, mentioned: 0.05, absent: 0 }),
    ]);
    expect(aboveRes.beliefs.n_plasticity.belief).toBe(0.7);
    expect(aboveRes.beliefs.n_plasticity.level).toBe(3);

    // Weak explanation (0.68 -> delta = 0.181 <= 0.25) must NOT ripple.
    const weakRes = updateBeliefs(graph, initBeliefs(graph), [
      makeScored("n_pathways", { explained: 0.68, mentioned: 0.1, absent: 0.22 }),
    ]);
    expect(weakRes.beliefs.n_pathways.belief - 0.1).toBeLessThanOrEqual(0.25);
    expect(weakRes.beliefs.n_plasticity.belief).toBe(0.1);
  });
});

describe("bottleneck selection", () => {
  it("picks the root with highest unlock value first, then shifts to ready children after root is mastered", () => {
    const graph = createSampleGraph();
    const beliefs = initBeliefs(graph);

    const first = selectBottleneck(graph, beliefs);
    expect(first).not.toBeNull();
    expect(first?.nodeId).toBe("n_plasticity");
    expect(first?.unlocks).toBe(4);
    expect(first?.reason).not.toContain("\u2014");

    // Master n_plasticity -> n_pathways (2 descendants, parent ready) should beat n_flywheel (0 descendants).
    beliefs.n_plasticity = {
      ...beliefs.n_plasticity,
      belief: 0.88,
      level: 4,
      status: "mastered",
    };
    const second = selectBottleneck(graph, beliefs);
    expect(second?.nodeId).toBe("n_pathways");
    expect(second?.unlocks).toBe(2);
  });

  it("prioritizes misconceptions with the 1.8x urgency boost and respects exclude", () => {
    const graph = createSampleGraph();
    const beliefs = initBeliefs(graph);
    beliefs.n_plasticity = { ...beliefs.n_plasticity, belief: 0.9, level: 4, status: "mastered" };
    beliefs.n_pathways = { ...beliefs.n_pathways, belief: 0.9, level: 4, status: "mastered" };

    // Among leaves n_automaticity, n_attention, n_flywheel (all ready), misconception on n_attention must win.
    beliefs.n_attention = { ...beliefs.n_attention, status: "misconception", belief: 0.15 };
    const chosen = selectBottleneck(graph, beliefs);
    expect(chosen?.nodeId).toBe("n_attention");
    expect(chosen?.reason.toLowerCase()).toContain("misconception");

    const excluded = selectBottleneck(graph, beliefs, { exclude: ["n_attention"] });
    expect(excluded?.nodeId).not.toBe("n_attention");
  });

  it("returns null when all nodes are mastered", () => {
    const graph = createSampleGraph();
    const beliefs = initBeliefs(graph);
    for (const node of graph.nodes) {
      beliefs[node.id] = { ...beliefs[node.id], belief: 0.9, level: 4, status: "mastered" };
    }
    expect(selectBottleneck(graph, beliefs)).toBeNull();
  });
});

describe("candidate selection", () => {
  it("prioritizes current idea, its neighbors, lexical matches, and unmastered roots up to k", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    session.currentNodeId = "n_pathways";

    const picked = pickCandidates(graph, session, "flywheel conservative society", 4);
    expect(picked[0]).toBe("n_pathways");
    expect(picked.slice(1)).toContain("n_plasticity");
    expect(picked.slice(1)).toContain("n_automaticity");
    expect(picked).toHaveLength(4);
  });

  it("returns all nodes up to 20 when transcript script differs from book script", () => {
    const base = createSampleGraph();
    const manyNodes: ConceptNode[] = Array.from({ length: 24 }, (_, idx) => ({
      ...base.nodes[0],
      id: `n_${idx}`,
      title: `Idea ${idx}`,
      depth: idx === 0 ? 0 : 1,
    }));
    const largeGraph: BookGraph = {
      ...base,
      nodes: manyNodes,
      edges: [],
    };
    const session = newSession(largeGraph);

    // English book + Devanagari transcript -> script differs -> up to 20 nodes even with default k = 10.
    const cross = pickCandidates(
      largeGraph,
      session,
      "आदत के कारण मस्तिष्क के मार्ग आसान हो जाते हैं",
      10
    );
    expect(cross).toHaveLength(20);

    // Same-script English transcript -> capped at k = 10.
    const same = pickCandidates(largeGraph, session, "Repeated habits form pathways", 10);
    expect(same).toHaveLength(10);

    // Hindi book + Latin/Hinglish transcript -> script differs -> returns all nodes (2 <= 20).
    const hiGraph = createHindiGraph();
    const hiSession = newSession(hiGraph);
    const hiCross = pickCandidates(hiGraph, hiSession, "abhyas se kaam aasan ho jata hai", 1);
    expect(hiCross).toHaveLength(2);
  });
});
