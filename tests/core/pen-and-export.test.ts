import { describe, expect, it } from "vitest";
import { decodeState, encodeState, toMarkdownNotes } from "@/lib/export/markdown";
import { authoredScript, gateScript, parsePenLines } from "@/lib/pen/script";
import { newSession } from "@/lib/socratic/engine";
import { createHindiGraph, createSampleGraph } from "./fixture";

describe("pen script parser and gate", () => {
  it("parses every supported pen op and marks unknown or malformed lines null", () => {
    const raw = [
      "CIRCLE n_plasticity",
      "TRACE n_plasticity -> n_pathways",
      'UNDERLINE n_plasticity "organic materials"',
      'REDLINE n_plasticity "organic materials"',
      "STRIKE n_plasticity",
      "TICK n_plasticity",
      "OPEN n_plasticity",
      "SAY Why does plasticity matter?",
      "REST",
      "",
      "CLICK 120 340",
      "say lowercase prose",
      "UNDERLINE n_plasticity unquoted text",
    ].join("\n");

    const parsed = parsePenLines(raw);
    expect(parsed).toHaveLength(12);
    expect(parsed[0].command).toEqual({ op: "circle", nodeId: "n_plasticity" });
    expect(parsed[1].command).toEqual({ op: "trace", from: "n_plasticity", to: "n_pathways" });
    expect(parsed[2].command).toEqual({
      op: "underline",
      nodeId: "n_plasticity",
      quote: "organic materials",
      tone: "ink",
    });
    expect(parsed[3].command).toEqual({
      op: "underline",
      nodeId: "n_plasticity",
      quote: "organic materials",
      tone: "red",
    });
    expect(parsed[4].command).toEqual({ op: "strike", nodeId: "n_plasticity" });
    expect(parsed[5].command).toEqual({ op: "tick", nodeId: "n_plasticity" });
    expect(parsed[6].command).toEqual({ op: "open", nodeId: "n_plasticity" });
    expect(parsed[7].command).toEqual({ op: "say", text: "Why does plasticity matter?" });
    expect(parsed[8].command).toEqual({ op: "rest" });
    expect(parsed[9].command).toBeNull();
    expect(parsed[10].command).toBeNull();
    expect(parsed[11].command).toBeNull();
  });

  it("accepts a clean planner script and drops bad references while preserving valid lines", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    const raw = [
      "CIRCLE n_plasticity",
      "CIRCLE n_missing",
      "TRACE n_plasticity -> n_missing",
      "SAY Why must living tissue both yield and hold shape?",
    ].join("\n");

    const res = gateScript(raw, {
      graph,
      session,
      action: "next_bottleneck",
      nodeId: "n_plasticity",
    });

    expect(res.author).toBe("planner");
    expect(res.commands).toEqual([
      { op: "circle", nodeId: "n_plasticity" },
      { op: "say", text: "Why must living tissue both yield and hold shape?" },
    ]);
    expect(res.rejected).toHaveLength(2);
  });

  it("enforces question-mark rules including full-width question mark and exemptions", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    const ctx = { graph, session, action: "next_bottleneck" as const, nodeId: "n_plasticity" };

    // Zero question marks -> fallback.
    expect(gateScript("CIRCLE n_plasticity\nSAY Explain plasticity.", ctx).author).toBe("authored");

    // Two question marks -> fallback.
    expect(
      gateScript("CIRCLE n_plasticity\nSAY What yields? Why does it hold?", ctx).author
    ).toBe("authored");

    // Question mark in middle (not ending last SAY) -> fallback.
    expect(
      gateScript("CIRCLE n_plasticity\nSAY What yields? Think about tissue.", ctx).author
    ).toBe("authored");

    // Full-width question mark in Devanagari passes when single and ending last SAY.
    const hiGraph = createHindiGraph();
    const hiSession = newSession(hiGraph);
    const hiOk = gateScript("CIRCLE h_abhyas\nSAY निरंतर अभ्यास से क्या बदलता है？", {
      graph: hiGraph,
      session: hiSession,
      action: "next_bottleneck",
      nodeId: "h_abhyas",
    });
    expect(hiOk.author).toBe("planner");

    // Mixing ASCII ? and full-width ？ counts as 2 -> fallback.
    const hiTwo = gateScript("CIRCLE h_abhyas\nSAY क्या बदला? क्यों बदला？", {
      graph: hiGraph,
      session: hiSession,
      action: "next_bottleneck",
      nodeId: "h_abhyas",
    });
    expect(hiTwo.author).toBe("authored");

    // Complete and reveal_and_retest are exempt from the single-question rule.
    const doneOk = gateScript("SAY Every idea in this chapter is mastered.\nREST", {
      graph,
      session,
      action: "complete",
      nodeId: null,
    });
    expect(doneOk.author).toBe("planner");
  });

  it("rejects praise in English, Hinglish, and Devanagari, without false-positiving on 'greater'", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    const ctx = { graph, session, action: "next_bottleneck" as const, nodeId: "n_plasticity" };

    for (const praise of [
      "Great, now why does tissue yield?",
      "Awesome answer, what happens next?",
      "Good job on that, why does it hold?",
      "Well done, what changes in the nerve?",
      "Bahut badhiya, par aage kya hota hai?",
      "शाबाश, अब बताओ यह कैसे काम करता है?",
    ]) {
      const res = gateScript(`CIRCLE n_plasticity\nSAY ${praise}`, ctx);
      expect(res.author).toBe("authored");
      expect(res.rejected.length).toBeGreaterThan(0);
    }

    // "greater" is not the praise word "great".
    const ok = gateScript(
      "CIRCLE n_plasticity\nSAY Why does repetition produce greater stability?",
      ctx
    );
    expect(ok.author).toBe("planner");
  });

  it("rejects keyMechanism leakage (6-word run or >= 60% content overlap), excess words, and disallowed UNDERLINE", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    const ctx = { graph, session, action: "next_bottleneck" as const, nodeId: "n_plasticity" };

    // 6-content-word run lifted from keyMechanism.
    const runLeak = gateScript(
      "CIRCLE n_plasticity\nSAY Does repeated external impulses alter organic structure gradually here?",
      ctx
    );
    expect(runLeak.author).toBe("authored");

    // 60%+ distinct content words from keyMechanism even when reordered.
    const ratioLeak = gateScript(
      "CIRCLE n_plasticity\nSAY How do physical form, lasting changes, organic structure, repeated impulses, and breaking relate?",
      ctx
    );
    expect(ratioLeak.author).toBe("authored");

    // Same leak IS allowed on reveal_and_retest.
    const revealOk = gateScript(
      'CIRCLE n_plasticity\nUNDERLINE n_plasticity "organic materials"\nSAY Repeated external impulses alter organic structure gradually without breaking it, leaving lasting changes. How does a folded coat show this?',
      { graph, session, action: "reveal_and_retest", nodeId: "n_plasticity" }
    );
    expect(revealOk.author).toBe("planner");

    // Over 60 spoken words -> fallback.
    const longWords = Array.from({ length: 62 }, (_, i) => `term${i}`).join(" ");
    expect(gateScript(`CIRCLE n_plasticity\nSAY ${longWords}?`, ctx).author).toBe("authored");

    // UNDERLINE disallowed on next_bottleneck without misconception -> dropped on its own without failing the script.
    const illegalUnderline = gateScript(
      'CIRCLE n_plasticity\nUNDERLINE n_plasticity "organic materials"\nSAY Why does tissue hold shape?',
      ctx
    );
    expect(illegalUnderline.author).toBe("planner");
    expect(illegalUnderline.commands.some((c) => c.op === "underline")).toBe(false);
    expect(illegalUnderline.rejected).toHaveLength(1);

    // UNDERLINE allowed on point_to_passage and maps OCR line break to exact verbatim slice!
    const legalUnderline = gateScript(
      'CIRCLE n_plasticity\nUNDERLINE n_plasticity "plasticity of the organic materials"\nSAY What property does this line point to?',
      { graph, session, action: "point_to_passage", nodeId: "n_plasticity" }
    );
    expect(legalUnderline.author).toBe("planner");
    const ulCmd = legalUnderline.commands.find((c) => c.op === "underline");
    expect(ulCmd).toBeDefined();
    if (ulCmd && ulCmd.op === "underline") {
      expect(ulCmd.quote).toBe("plasti-\ncity of the organic materials");
    }

    // REDLINE allowed on misconception even during probe_narrower.
    const misSession = newSession(graph);
    misSession.beliefs.n_plasticity = {
      ...misSession.beliefs.n_plasticity,
      status: "misconception",
    };
    const misRedline = gateScript(
      'STRIKE n_plasticity\nREDLINE n_plasticity "organic materials"\nSAY Does this line treat habit as purely mental?',
      { graph, session: misSession, action: "probe_narrower", nodeId: "n_plasticity" }
    );
    expect(misRedline.author).toBe("planner");
  });

  it("drops disallowed OPEN on its own and allows OPEN only where UNDERLINE is allowed", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);

    // On next_bottleneck with no misconception, OPEN is dropped alone while the planner script still runs.
    const blockedOpen = gateScript(
      "OPEN n_plasticity\nSAY Why must living tissue both yield and hold shape?",
      { graph, session, action: "next_bottleneck", nodeId: "n_plasticity" }
    );
    expect(blockedOpen.author).toBe("planner");
    expect(blockedOpen.commands.some((c) => c.op === "open")).toBe(false);
    expect(blockedOpen.commands[0]).toEqual({ op: "circle", nodeId: "n_plasticity" });
    expect(blockedOpen.rejected).toHaveLength(1);

    // Allowed on point_to_passage, reveal_and_retest, misconception, and explain mode.
    const passageOpen = gateScript(
      "OPEN n_plasticity\nSAY What property does this line point to?",
      { graph, session, action: "point_to_passage", nodeId: "n_plasticity" }
    );
    expect(passageOpen.author).toBe("planner");
    expect(passageOpen.commands.some((c) => c.op === "open")).toBe(true);

    const explainOpen = gateScript(
      "OPEN n_plasticity\nSAY Plasticity means tissue yields gradually and keeps its new form.",
      { graph, session, action: "next_bottleneck", nodeId: "n_plasticity", mode: "explain" }
    );
    expect(explainOpen.author).toBe("planner");
    expect(explainOpen.commands.some((c) => c.op === "open")).toBe(true);
    expect(explainOpen.commands.some((c) => c.op === "circle")).toBe(false);
  });

  it("builds valid authoredScript fallbacks with fresh question after reveal and no em dashes", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    session.beliefs.n_plasticity = {
      ...session.beliefs.n_plasticity,
      lastRevealTurn: 2,
    };

    const afterReveal = authoredScript({
      graph,
      session,
      action: "next_bottleneck",
      nodeId: "n_plasticity",
    });
    const say = afterReveal.commands.find((c) => c.op === "say");
    expect(say && say.op === "say" ? say.text : "").toBe(graph.nodes[0].questions.fresh);

    for (const action of [
      "diagnostic",
      "next_bottleneck",
      "probe_narrower",
      "point_to_passage",
      "reveal_and_retest",
      "devils_advocate",
      "interleaved_review",
      "complete",
    ] as const) {
      const script = authoredScript({
        graph,
        session,
        action,
        nodeId: action === "diagnostic" || action === "complete" ? null : "n_plasticity",
      });
      expect(script.author).toBe("authored");
      for (const cmd of script.commands) {
        if (cmd.op === "say") {
          expect(cmd.text).not.toContain("\u2014");
        }
      }
    }
  });
});

describe("questions inside a topic", () => {
  it("never carry a point the reader has not said, even as a premise", () => {
    const sample = createSampleGraph();
    const node = {
      ...sample.nodes[0], title: "Living cells",
      keyMechanism: "Xylem: Vessels are dead and hollow at maturity. Phloem: Sieve tubes are alive but have no nucleus.",
      questions: { open: "If vessels are dead and sieve tubes lack nuclei, what limits transport?", narrower: "Why are dead hollow vessels useful?", fresh: "Which of the two tissues is alive?", devil: "Why?" },
    };
    const topic = { id: "t1", title: "Xylem vs phloem", question: "How do xylem and phloem differ?", fromBook: false, page: 1, nodeIds: [node.id] };
    const graph = { ...sample, nodes: [node], edges: [], topics: [topic] };
    const session = { ...newSession(graph), topicId: "t1", currentAction: "next_bottleneck" as const, currentNodeId: node.id };
    const ctx = { graph, session, action: session.currentAction, nodeId: node.id };
    const gated = gateScript(`CIRCLE ${node.id}\nSAY If vessels are dead and sieve tubes lack nuclei, what limits transport?`, ctx);
    expect(gated.author).toBe("authored");
    expect(gated.commands).toContainEqual({ op: "say", text: "Which of the two tissues is alive?" });
    expect(gateScript(`CIRCLE ${node.id}\nSAY What about the living cells in each?`, ctx).author).toBe("planner");
  });
});

describe("export: encodeState, decodeState, and toMarkdownNotes", () => {
  it("round-trips session state including Indic evidence spans and embeds resume code in markdown notes", () => {
    const graph = createSampleGraph();
    const session = newSession(graph);
    session.turn = 6;
    session.rigor = "harder";
    session.currentAction = "probe_narrower";
    session.currentNodeId = "n_pathways";
    session.turnsSinceReview = 2;
    session.beliefs.n_plasticity = {
      nodeId: "n_plasticity",
      belief: 0.8765,
      level: 5,
      status: "mastered",
      independentChecks: 3,
      passedDevilsAdvocate: true,
      attempts: 0,
      lastRevealTurn: null,
      lastCheckedTurn: 5,
      evidenceSpan: "Living tissue yields and holds new form (स्थायी रूप).",
    };
    session.beliefs.n_attention = {
      nodeId: "n_attention",
      belief: 0.1234,
      level: 1,
      status: "misconception",
      independentChecks: 0,
      passedDevilsAdvocate: false,
      attempts: 2,
      lastRevealTurn: 3,
      lastCheckedTurn: 6,
      misconceptionSpan: "Attention always increases with habit.",
    };

    const token = encodeState(session);
    const decoded = decodeState(`  ${token}\n`, graph);

    expect(decoded).not.toBeNull();
    expect(decoded?.bookId).toBe(graph.id);
    expect(decoded?.turn).toBe(6);
    expect(decoded?.rigor).toBe("harder");
    expect(decoded?.currentAction).toBe("probe_narrower");
    expect(decoded?.currentNodeId).toBe("n_pathways");
    expect(decoded?.turnsSinceReview).toBe(2);
    expect(decoded?.beliefs.n_plasticity).toEqual(session.beliefs.n_plasticity);
    expect(decoded?.beliefs.n_attention).toEqual(session.beliefs.n_attention);
    expect(decoded?.beliefs.n_flywheel.belief).toBe(0.1);

    const md = toMarkdownNotes(graph, session);
    expect(md).not.toContain("\u2014");
    expect(md).toContain("## Organic Plasticity (p. 1)");
    expect(md).toContain(`> ${graph.nodes[0].questions.open}`);
    expect(md).toContain("Living tissue yields and holds new form (स्थायी रूप).");
    expect(md).toContain("Attention always increases with habit.");
    expect(md).toContain("## Resume from");
    expect(md).toContain(token);
  });

  it("rejects damaged, tampered, mismatched, or out-of-range state tokens cleanly", () => {
    const graph = createSampleGraph();
    const otherGraph = createHindiGraph();
    const session = newSession(graph);
    session.turn = 3;
    session.currentAction = "next_bottleneck";
    session.currentNodeId = "n_plasticity";
    const valid = encodeState(session);

    // Wrong graph id.
    expect(decodeState(valid, otherGraph)).toBeNull();

    // Empty and garbage strings.
    expect(decodeState("", graph)).toBeNull();
    expect(decodeState("not a token", graph)).toBeNull();
    expect(decodeState("DR2.abc.00000000", graph)).toBeNull();

    // Truncated token.
    expect(decodeState(valid.slice(0, -3), graph)).toBeNull();

    // Single flipped character in payload (caught by checksum).
    const parts = valid.split(".");
    const flippedChar = parts[1][0] === "A" ? "B" : "A";
    const corruptedPayload = `${parts[0]}.${flippedChar}${parts[1].slice(1)}.${parts[2]}`;
    expect(decodeState(corruptedPayload, graph)).toBeNull();

    // Flipped checksum.
    const badHex = parts[2][0] === "0" ? "1" : "0";
    expect(decodeState(`${parts[0]}.${parts[1]}.${badHex}${parts[2].slice(1)}`, graph)).toBeNull();

    // Out-of-bounds belief or unknown nodeId inside a syntactically valid JSON payload with recomputed checksum.
    const forgeToken = (payloadObj: unknown): string => {
      const json = JSON.stringify(payloadObj);
      const bytes = new TextEncoder().encode(json);
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      let b64 = "";
      for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i];
        const h1 = i + 1 < bytes.length;
        const h2 = i + 2 < bytes.length;
        const triple = (b0 << 16) | ((h1 ? bytes[i + 1] : 0) << 8) | (h2 ? bytes[i + 2] : 0);
        b64 += alphabet[(triple >> 18) & 63];
        b64 += alphabet[(triple >> 12) & 63];
        if (h1) b64 += alphabet[(triple >> 6) & 63];
        if (h2) b64 += alphabet[triple & 63];
      }
      let hash = 0x811c9dc5;
      for (let i = 0; i < b64.length; i += 1) {
        hash ^= b64.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      return `DR1.${b64}.${hash.toString(16).padStart(8, "0")}`;
    };

    // Belief > 0.98.
    expect(
      decodeState(
        forgeToken({
          v: 1,
          b: graph.id,
          t: 2,
          r: "n",
          a: "b",
          c: "n_plasticity",
          w: 1,
          n: [["n_plasticity", 1.5, 4, "k", 2, 0, 0, null, 2, null, null]],
        }),
        graph
      )
    ).toBeNull();

    // Level out of range (6).
    expect(
      decodeState(
        forgeToken({
          v: 1,
          b: graph.id,
          t: 2,
          r: "n",
          a: "b",
          c: "n_plasticity",
          w: 1,
          n: [["n_plasticity", 0.8, 6, "k", 2, 0, 0, null, 2, null, null]],
        }),
        graph
      )
    ).toBeNull();

    // Unknown nodeId in currentNodeId.
    expect(
      decodeState(
        forgeToken({
          v: 1,
          b: graph.id,
          t: 2,
          r: "n",
          a: "b",
          c: "n_does_not_exist",
          w: 1,
          n: [],
        }),
        graph
      )
    ).toBeNull();

    // lastCheckedTurn > turn.
    expect(
      decodeState(
        forgeToken({
          v: 1,
          b: graph.id,
          t: 2,
          r: "n",
          a: "b",
          c: "n_plasticity",
          w: 1,
          n: [["n_plasticity", 0.5, 2, "p", 1, 0, 0, null, 9, null, null]],
        }),
        graph
      )
    ).toBeNull();

    // Prototype property names ("toString", "constructor") must be rejected.
    expect(
      decodeState(
        forgeToken({
          v: 1,
          b: graph.id,
          t: 2,
          r: "toString",
          a: "constructor",
          c: null,
          w: 0,
          n: [],
        }),
        graph
      )
    ).toBeNull();
  });
});
