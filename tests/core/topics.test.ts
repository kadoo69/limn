import { describe, expect, it } from "vitest";
import type { BookGraph, ConceptNode, Topic } from "@/lib/types";
import { resolveDirectAct, resolvePrismAct } from "@/lib/act/intent";
import {
  MAX_TOPIC_TURNS,
  nextTopic,
  openTopic,
  topicProgress,
  topicsOf,
  topicView,
} from "@/lib/graph/topics";
import { authoredScript, gateScript } from "@/lib/pen/script";
import { advance, newSession } from "@/lib/socratic/engine";
import { disagrees } from "@/lib/verify/marks";
import { replyLang } from "@/lib/client/levels";
import { createSampleGraph, GOOD_EXPLANATION, makeScored } from "./fixture";

function createTwoTopicBook(): BookGraph {
  const base = createSampleGraph();
  const topics: Topic[] = [
    {
      id: "t_mechanism",
      title: "How habit reshapes nerve pathways",
      question: "How do repeated impulses physically reshape nervous pathways?",
      fromBook: true,
      page: 1,
      nodeIds: ["n_plasticity", "n_pathways"],
    },
    {
      id: "t_effects",
      title: "Effects of habit on effort and society",
      question: "What does habit change for fatigue, conscious attention, and society?",
      fromBook: false,
      page: 2,
      nodeIds: ["n_automaticity", "n_attention", "n_flywheel"],
    },
  ];
  return { ...base, topics };
}

describe("topic-scoped engine, pen, and act", () => {
  it("derives reading-order topics (~5 each) for older books without book.topics", () => {
    const base = createSampleGraph(); // no topics field
    const single = topicsOf(base);
    expect(single).toHaveLength(1);
    expect(single[0].question).toBe(base.nodes[0].questions.open);
    expect(single[0].nodeIds).toEqual(base.nodes.map((n) => n.id));

    // 11 nodes across pages split into balanced groups of about 5 in page order.
    const manyNodes: ConceptNode[] = Array.from({ length: 11 }, (_, i) => ({
      ...base.nodes[0],
      id: `p_${i}`,
      title: `Point ${i}`,
      pageNumber: i < 6 ? 2 : 1, // page 1 nodes should sort ahead of page 2 nodes
      questions: { ...base.nodes[0].questions, open: `Open question ${i}?` },
    }));
    const derived = topicsOf({ ...base, nodes: manyNodes, edges: [] });
    expect(derived.map((t) => t.nodeIds.length)).toEqual([4, 4, 3]);
    expect(derived[0].page).toBe(1);
    expect(derived[0].question).toBe("Open question 6?");
  });

  it("keeps beliefs outside the active topic untouched during advance", () => {
    const book = createTwoTopicBook();
    const baseSession = newSession(book);
    baseSession.beliefs.n_flywheel = {
      ...baseSession.beliefs.n_flywheel,
      belief: 0.85,
      level: 4,
      status: "mastered",
      independentChecks: 2,
    };

    const s0 = openTopic(book, baseSession, "t_mechanism");
    expect(topicView(book, "t_mechanism").nodes.map((n) => n.id)).toEqual([
      "n_plasticity",
      "n_pathways",
    ]);

    const res = advance(book, s0, {
      transcript: GOOD_EXPLANATION,
      source: "typed",
      scored: [
        makeScored("n_plasticity", { explained: 0.9, mentioned: 0.05, absent: 0.05 }),
        // Outside-topic contradiction must not touch beliefs outside the active topic.
        makeScored("n_flywheel", { contradicted: 0.95, explained: 0, mentioned: 0, absent: 0.05 }),
      ],
      cheat: 0,
      command: null,
      prismMs: 35,
    });

    expect(res.session.beliefs.n_plasticity.level).toBe(3);
    expect(res.session.beliefs.n_flywheel.level).toBe(4);
    expect(res.session.beliefs.n_flywheel.status).toBe("mastered");
  });

  it("gives nothing for typing out the line the book has just opened at, and takes the reader's own words", () => {
    const book = createTwoTopicBook();
    const score = (contradicted: number, explained: number) => [makeScored("n_plasticity", { contradicted, explained, mentioned: 0.02, absent: 0.02 })];
    const answer = { source: "typed" as const, cheat: 0, command: null, prismMs: 30 };
    const wrong = advance(book, openTopic(book, newSession(book), "t_mechanism"), { ...answer, transcript: "It never changes at all once it is made.", scored: score(0.9, 0.02) });
    const line = book.nodes.find((n) => n.id === "n_plasticity")!.verbatimPassage;

    const copied = advance(book, wrong.session, { ...answer, transcript: line, scored: score(0.01, 0.95) });
    expect(copied.session.beliefs.n_plasticity).toMatchObject({ level: 0, status: "misconception" });

    const own = advance(book, wrong.session, { ...answer, transcript: GOOD_EXPLANATION, scored: score(0.01, 0.95) });
    expect(own.levelChanges[0]).toMatchObject({ to: 3, reason: "Put right after the book disagreed." });
    expect(own.session.beliefs.n_plasticity.independentChecks).toBe(0);
  });

  it("counts a likely slip only when next to nothing was right about the point", () => {
    expect(disagrees({ contradicted: 0.58, explained: 0.03, mentioned: 0.1 })).toBe(true);
    expect(disagrees({ contradicted: 0.58, explained: 0.3, mentioned: 0.1 })).toBe(false);
    expect(disagrees({ contradicted: 0.4, explained: 0, mentioned: 0 })).toBe(false);
  });

  it("closes a topic as soon as every point reaches level 3 or more", () => {
    const book = createTwoTopicBook();
    const s0 = openTopic(book, newSession(book), "t_mechanism");

    const res = advance(book, s0, {
      transcript: GOOD_EXPLANATION,
      source: "typed",
      scored: [
        makeScored("n_plasticity", { explained: 0.9, mentioned: 0.05, absent: 0.05 }),
        makeScored("n_pathways", { explained: 0.88, mentioned: 0.08, absent: 0.04 }),
      ],
      cheat: 0,
      command: null,
      prismMs: 40,
    });

    expect(res.next.action).toBe("complete");
    expect(res.next.nodeId).toBeNull();
    expect(res.session.topicTurns).toBe(1);
    expect(topicProgress(book, res.session, "t_mechanism").done).toBe(true);
    expect(nextTopic(book, res.session)?.id).toBe("t_effects");
  });

  it("closes a topic after MAX_TOPIC_TURNS real answers while letting commands stay free", () => {
    const book = createTwoTopicBook();
    let session = openTopic(book, newSession(book), "t_effects");

    // A command does not increment topicTurns.
    const cmdRes = advance(book, session, {
      transcript: "easier",
      source: "typed",
      scored: [],
      cheat: 0,
      command: "easier",
      prismMs: null,
    });
    expect(cmdRes.session.topicTurns).toBe(0);
    session = cmdRes.session;

    // Answer 1 (diagnostic): cover n_automaticity; n_attention and n_flywheel remain.
    const r1 = advance(book, session, {
      transcript: GOOD_EXPLANATION,
      source: "typed",
      scored: [makeScored("n_automaticity", { explained: 0.9, mentioned: 0.05, absent: 0.05 })],
      cheat: 0,
      command: null,
      prismMs: 35,
    });
    expect(r1.session.topicTurns).toBe(1);
    expect(r1.next.action).toBe("next_bottleneck");

    // Answer 2: cover the asked point.
    const r2 = advance(book, r1.session, {
      transcript: GOOD_EXPLANATION,
      source: "typed",
      scored: [makeScored(r1.next.nodeId!, { explained: 0.9, mentioned: 0.05, absent: 0.05 })],
      cheat: 0,
      command: null,
      prismMs: 35,
    });
    expect(r2.session.topicTurns).toBe(2);
    expect(r2.next.action).toBe("next_bottleneck");

    // Answer 3 on a 4-point-like scenario where one point is still uncovered closes at MAX_TOPIC_TURNS.
    const withExtraMiss = {
      ...r2.session,
      beliefs: {
        ...r2.session.beliefs,
        n_automaticity: { ...r2.session.beliefs.n_automaticity, level: 0 as const, status: "unknown" as const },
      },
    };
    const r3 = advance(book, withExtraMiss, {
      transcript: GOOD_EXPLANATION,
      source: "typed",
      scored: [makeScored(r2.next.nodeId!, { explained: 0.9, mentioned: 0.05, absent: 0.05 })],
      cheat: 0,
      command: null,
      prismMs: 35,
    });
    expect(r3.session.topicTurns).toBe(MAX_TOPIC_TURNS);
    expect(r3.next.action).toBe("complete");
    expect(r3.next.nodeId).toBeNull();
  });

  it("picks a disputed point first for the topic follow-up", () => {
    const book = createTwoTopicBook();
    const s0 = openTopic(book, newSession(book), "t_effects");

    // n_flywheel (depth 1) is uncovered, while n_attention (depth 2) is disputed -> n_attention must come first.
    const res = advance(book, s0, {
      transcript: GOOD_EXPLANATION,
      source: "typed",
      scored: [
        makeScored("n_automaticity", { explained: 0.9, mentioned: 0.05, absent: 0.05 }),
        makeScored("n_attention", { contradicted: 0.9, explained: 0, mentioned: 0.05, absent: 0.05 }),
      ],
      cheat: 0,
      command: null,
      prismMs: 35,
    });

    expect(res.next.action).toBe("next_bottleneck");
    expect(res.next.nodeId).toBe("n_attention");
  });

  it("turns to the clearest slip of the answer, not the first one in the book", () => {
    const book = createTwoTopicBook();
    const topic = topicsOf(book).find((t) => t.nodeIds.length >= 2)!;
    const [first, second] = topic.nodeIds;
    const res = advance(book, openTopic(book, newSession(book), topic.id), {
      transcript: "It needs more effort every time. It never gets easier.",
      source: "typed",
      scored: [makeScored(first, { contradicted: 0.74, explained: 0, mentioned: 0, absent: 0.26 }), makeScored(second, { contradicted: 0.95, explained: 0, mentioned: 0, absent: 0.05 })],
      cheat: 0,
      command: null,
      prismMs: 35,
    });
    expect(res.next.nodeId).toBe(second);
  });

  it("asks in the language the reader is using", () => {
    expect(replyLang("hinglish", ["Nerve paths get easier to use each time.", "habit"], "en-IN")).toBe("en-IN");
    expect(replyLang("hinglish", ["Raasta har baar aur aasaan ho jaata hai kyunki nerve ghis jaati hai"], "en-IN")).toBe("hi-IN");
    expect(replyLang("hinglish", [], "hi-IN")).toBe("hi-IN");
    expect(replyLang("ta-IN", ["Nerve paths get easier to use"], "en-IN")).toBe("ta-IN");
  });

  it("opens the book at the line, beside the reader's words, right after a wrong answer", () => {
    const book = createTwoTopicBook();
    const session = openTopic(book, newSession(book), "t_mechanism");
    session.beliefs.n_attention = {
      ...session.beliefs.n_attention,
      status: "misconception",
      misconceptionSpan: "Habit needs more attention every time.",
      lastCheckedTurn: session.turn,
    };
    // Later on the same slip is asked about with the book shut, so red ink never answers a good reply.
    const later = authoredScript({ graph: book, session: { ...session, turn: session.turn + 1 }, action: "next_bottleneck", nodeId: "n_attention" });
    expect(later.commands.map((c) => c.op)).toEqual(["circle", "say"]);
    const script = authoredScript({ graph: book, session, action: "next_bottleneck", nodeId: "n_attention" });
    expect(script.commands.map((c) => c.op)).toEqual(["strike", "open", "underline", "say", "rest"]);
    const say = script.commands.find((c) => c.op === "say");
    expect(say && say.op === "say" ? say.text : "").toBe(
      "You said, “Habit needs more attention every time”. Look at this line in your book. What would you change?",
    );
  });

  it("uses topic question on diagnostic, plain non-question on complete, and opens next/named topics in act", () => {
    const book = createTwoTopicBook();
    const s0 = openTopic(book, newSession(book), "t_mechanism");

    const diag = authoredScript({ graph: book, session: s0, action: "diagnostic", nodeId: null });
    const diagSay = diag.commands.find((c) => c.op === "say");
    expect(diagSay && diagSay.op === "say" ? diagSay.text : "").toBe(book.topics![0].question);
    expect(
      gateScript(`SAY ${diagSay && diagSay.op === "say" ? diagSay.text : ""}\nREST`, {
        graph: book,
        session: s0,
        action: "diagnostic",
        nodeId: null,
      }).author
    ).toBe("planner");

    const done = authoredScript({ graph: book, session: s0, action: "complete", nodeId: null });
    const doneSay = done.commands.find((c) => c.op === "say");
    const doneText = doneSay && doneSay.op === "say" ? doneSay.text : "";
    expect(doneText).not.toContain("?");
    expect(
      gateScript(`SAY ${doneText}\nREST`, {
        graph: book,
        session: s0,
        action: "complete",
        nodeId: null,
      }).author
    ).toBe("planner");

    // Direct next-topic shortcuts without model call, wrapping round.
    for (const phrase of ["next question", "agla sawaal", "अगला सवाल", "skip"]) {
      expect(resolveDirectAct(phrase, { book, topicId: "t_mechanism" })).toEqual({
        handled: true,
        act: { op: "open_topic", topicId: "t_effects" },
        probability: 1,
      });
    }
    expect(resolveDirectAct("next question", { book, topicId: "t_effects" })).toEqual({
      handled: true,
      act: { op: "open_topic", topicId: "t_mechanism" },
      probability: 1,
    });

    // Named topic via Prism choice obeys the same 0.8 / 0.6 thresholds.
    expect(
      resolvePrismAct({
        text: "open effects of habit",
        book,
        currentNodeId: null,
        decision: {
          kind: "open_topic",
          kindProbability: 0.9,
          idea: "none",
          ideaProbability: 0.9,
          language: "none",
          languageProbability: 0.9,
          topic: "t_effects",
          topicProbability: 0.85,
        },
      })
    ).toEqual({ act: { op: "open_topic", topicId: "t_effects" }, probability: 0.9 });
  });
});
