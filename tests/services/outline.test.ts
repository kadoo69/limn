import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseOutline } from "@/lib/sarvam/llm";

const idea = (n: number, extra: object = {}) => ({
  id: `idea_${n}`,
  title: `Idea ${n}`,
  summary: "One sentence about it.",
  keyMechanism: "How and why it works.",
  commonMisconception: "What readers get wrong.",
  verbatimPassage: "A passage copied from the page itself.",
  ...extra,
});
const outline = (nodes: object[], edges: object[]) => JSON.stringify({ chapter: "One", author: "", year: "", nodes, edges });

describe("parseOutline", () => {
  it("keeps the chapter when one quote is too long and one link is blank", () => {
    const long = "word ".repeat(80);
    const result = parseOutline(
      outline(
        [idea(1), idea(2), idea(3), idea(4), idea(5, { verbatimPassage: long })],
        [{ from: "idea_1", to: "idea_2", relation: "requires" }, { from: "idea_2", to: "", relation: "requires" }],
      ),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data.nodes).toHaveLength(5);
    expect(result.data.nodes[4].verbatimPassage.length).toBeLessThanOrEqual(200);
    expect(long.startsWith(result.data.nodes[4].verbatimPassage)).toBe(true);
    expect(result.data.edges).toHaveLength(1);
  });

  it("still fails when too few ideas are usable", () => {
    expect(parseOutline(outline([idea(1), idea(2)], [{ from: "idea_1", to: "idea_2", relation: "requires" }])).ok).toBe(false);
  });
});
