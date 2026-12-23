import { gateScript } from "@/lib/pen/script";
import { hasApiKey, NoKeyError } from "@/lib/sarvam/client";
import { explainPassage } from "@/lib/sarvam/llm";
import { matchPassageNode } from "@/lib/sarvam/prism";
import { newSession } from "@/lib/socratic/engine";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { ExplainRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { BookGraph, ExplainResponse, PenCommand, PenScript } from "@/lib/types";

const MAX_BODY_BYTES = 1024 * 1024;

function findNodeByQuote(book: BookGraph, quote: string): string | null {
  const lowerQuote = quote.toLowerCase();
  for (const node of book.nodes) {
    const lowerPassage = node.verbatimPassage.toLowerCase();
    if (lowerPassage.includes(lowerQuote) || lowerQuote.includes(lowerPassage)) {
      return node.id;
    }
  }
  const words = lowerQuote.split(/\s+/).filter((w) => w.length >= 4);
  let bestId: string | null = null;
  let bestHits = 0;
  for (const node of book.nodes) {
    const haystack = `${node.title} ${node.summary} ${node.verbatimPassage}`.toLowerCase();
    let hits = 0;
    for (const word of words) {
      if (haystack.includes(word)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestId = node.id;
    }
  }
  return bestHits >= 2 ? bestId : null;
}

function buildDirectFallbackScript(
  book: BookGraph,
  relatedNodeId: string | null,
  rejected: { line: string; reason: string }[] = [],
): PenScript {
  const node = relatedNodeId ? book.nodes.find((n) => n.id === relatedNodeId) ?? null : null;
  if (!node) {
    return {
      commands: [
        { op: "say", text: "Live explanation is off right now. Re-read the linked idea in the map." },
        { op: "rest" },
      ],
      rejected,
      author: "authored",
    };
  }

  const commands: PenCommand[] = [];
  const prereqEdge = book.edges.find((e) => e.to === node.id);
  if (prereqEdge) {
    commands.push({ op: "trace", from: prereqEdge.from, to: node.id });
  }
  commands.push({ op: "circle", nodeId: node.id });
  commands.push({ op: "open", nodeId: node.id });
  commands.push({ op: "underline", nodeId: node.id, quote: node.verbatimPassage, tone: "ink" });
  commands.push({ op: "say", text: node.summary });
  commands.push({ op: "rest" });

  return { commands, rejected, author: "authored" };
}

export async function POST(req: Request) {
  try {
    assertRateLimit(req, "explain");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(ExplainRequestSchema, raw);
    const book = resolveBook(body.ref);

    if (!hasApiKey()) {
      const relatedNodeId = findNodeByQuote(book, body.quote);
      const response: ExplainResponse = {
        script: buildDirectFallbackScript(book, relatedNodeId),
        relatedNodeId,
        wantsQuiz: false,
        trace: [],
      };
      return jsonOk(response);
    }

    try {
      const match = await matchPassageNode({
        book,
        quote: body.quote,
        question: body.question,
      });
      const explained = await explainPassage({
        book,
        quote: body.quote,
        question: body.question,
        lang: body.lang,
        relatedNodeId: match.relatedNodeId,
        wantsQuiz: match.wantsQuiz,
      });

      const session = newSession(book);
      // reveal_and_retest lets gateScript allow UNDERLINE and a direct statement when wantsQuiz is false.
      const gated = gateScript(explained.raw, {
        graph: book,
        session,
        action: match.wantsQuiz ? "next_bottleneck" : "reveal_and_retest",
        nodeId: match.relatedNodeId,
      });

      const script =
        !match.wantsQuiz && gated.author === "authored"
          ? buildDirectFallbackScript(book, match.relatedNodeId, gated.rejected)
          : gated;

      const response: ExplainResponse = {
        script,
        relatedNodeId: match.relatedNodeId,
        wantsQuiz: match.wantsQuiz,
        trace: [match.trace, explained.trace],
      };
      return jsonOk(response);
    } catch (err) {
      if (err instanceof NoKeyError) {
        const relatedNodeId = findNodeByQuote(book, body.quote);
        return jsonOk<ExplainResponse>({
          script: buildDirectFallbackScript(book, relatedNodeId),
          relatedNodeId,
          wantsQuiz: false,
          trace: [],
        });
      }
      throw err;
    }
  } catch (err) {
    return handleRouteError(err);
  }
}
