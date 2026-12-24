import { describe, expect, it } from "vitest";
import { joinRepeats } from "@/lib/graph/repeats";
import type { ConceptNode, Topic } from "@/lib/types";
import { createSampleGraph } from "./fixture";

const base = createSampleGraph().nodes[0];
const point = (id: string, passage: string, fact = passage): ConceptNode => ({ ...base, id, verbatimPassage: passage, keyMechanism: fact });
const topic = (id: string, question: string, page: number, nodeIds: string[], fromBook = false): Topic => ({ id, title: id, question, page, nodeIds, fromBook });

const never = "Never suffer an exception to occur till the new habit is securely rooted in your life.";
const training = "Continuity of training is the great means of making the nervous system act infallibly right.";
const failure = "Failure at first is apt to dampen the energy of all future attempts.";

describe("joinRepeats", () => {
  it("joins two questions that stand on the same lines and listens for each point once", () => {
    const { topics, nodes } = joinRepeats({
      topics: [topic("a", "What is the second maxim of habit formation?", 5, ["a1", "a2"]), topic("b", "What is the second maxim regarding habit formation?", 5, ["b1", "b2", "b3"])],
      nodes: [point("a1", never), point("a2", training), point("b1", training), point("b2", never), point("b3", failure)],
      edges: [],
    });
    expect(topics.map((t) => t.nodeIds)).toEqual([["a1", "a2", "b3"]]);
    expect(nodes.map((n) => n.id)).toEqual(["a1", "a2", "b3"]);
  });

  it("keeps questions that only sound alike, and both of the book's own questions", () => {
    const apart = joinRepeats({
      topics: [topic("a", "What is a phase I block?", 1, ["a1", "a2"]), topic("b", "What is a phase II block?", 1, ["b1", "b2"])],
      nodes: [point("a1", "Neostigmine makes the first block stronger."), point("a2", "Fibres twitch before they relax."), point("b1", "Neostigmine reverses the later one."), point("b2", "Fade is seen on repeated stimulation.")],
      edges: [],
    });
    expect(apart.topics).toHaveLength(2);
    const own = joinRepeats({
      topics: [topic("a", "Uses of atropine?", 1, ["a1", "a2"], true), topic("b", "Why is atropine given before surgery?", 1, ["b1", "b2"], true)],
      nodes: [point("a1", never), point("a2", training), point("b1", never), point("b2", training)],
      edges: [],
    });
    expect(own.topics).toHaveLength(2);
  });
});
