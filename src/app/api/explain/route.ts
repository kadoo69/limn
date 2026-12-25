import { gateScript } from "@/lib/pen/script";
import { hasApiKey, NoKeyError } from "@/lib/sarvam/client";
import { explainPassage } from "@/lib/sarvam/llm";
import { matchPassageNode } from "@/lib/sarvam/prism";
import { newSession } from "@/lib/socratic/engine";
import {
  handleRouteError,
  HttpError,
  jsonOk,
  readJsonBody,
  upstreamFallbackReason,
} from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { ExplainRequestSchema, parseOrThrow } from "@/lib/server/validate";
import type { BookGraph, ExplainResponse, PenCommand, PenScript } from "@/lib/types";
import { CHEAT_THRESHOLD } from "@/lib/verify/antiCheat";
import { findPassage, normalizeText } from "@/lib/verify/grounding";
import { splitSentences } from "@/lib/verify/quotes";

const MAX_BODY_BYTES = 1024 * 1024;

export const maxDuration = 60;

/** Shorter pieces of a line can stand in several ideas at once. */
const WHOLE_LINE_CHARS = 25;

/** The picked words as they stand in the book. Words picked across two pages are looked up line by line. */
function wordsInBook(picked: string, pages: BookGraph["pages"]): string | null {
  const whole = findPassage(picked, pages);
  if (whole) return whole.text;
  const lines = splitSentences(picked).map((line) => findPassage(line, pages)?.text ?? null);
  return lines.length > 1 && lines.every((line) => line !== null) ? lines.join(" ") : null;
}

/** A story as far as the page the reader asks about, so that no answer gives away what comes later. */
function readUpTo(book: BookGraph, quote: string): BookGraph {
  const here = findPassage(quote, book.pages)?.page ?? findPassage(splitSentences(quote)[0] ?? "", book.pages)?.page ?? 0;
  const nodes = book.nodes.filter((n) => n.pageNumber !== null && n.pageNumber <= here);
  const known = new Set(nodes.map((n) => n.id));
  return { ...book, nodes, edges: book.edges.filter((e) => known.has(e.from) && known.has(e.to)) };
}

/** The idea whose own line the reader picked. */
function nodeOfLine(book: BookGraph, quote: string): string | null {
  const normQuote = normalizeText(quote);
  if (!normQuote) return null;
  const node = book.nodes.find(({ verbatimPassage }) => {
    const normPassage = normalizeText(verbatimPassage);
    return normPassage.includes(normQuote) || normQuote.includes(normPassage);
  });
  return node?.id ?? null;
}

function findNodeByQuote(book: BookGraph, quote: string): string | null {
  const own = nodeOfLine(book, quote);
  if (own) return own;
  const lowerQuote = quote.toLowerCase();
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
  emptyText = "Live explanation is off right now. Re-read the linked idea in the map.",
): PenScript {
  const node = relatedNodeId ? book.nodes.find((n) => n.id === relatedNodeId) ?? null : null;
  if (!node) {
    return {
      commands: [
        { op: "say", text: emptyText },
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
    await assertRateLimit(req, "explain");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body = parseOrThrow(ExplainRequestSchema, raw);
    const whole = resolveBook(body.ref);
    // Keep every explanation anchored to text the author actually wrote in the book.
    const quote = wordsInBook(body.quote, whole.pages);
    if (!quote) {
      throw new HttpError(400, "QUOTE_NOT_FOUND", "These words were not found in this book.");
    }
    const book = whole.kind === "story" ? readUpTo(whole, quote) : whole;

    if (!hasApiKey()) {
      const relatedNodeId = findNodeByQuote(book, quote);
      return jsonOk<ExplainResponse>({
        script: buildDirectFallbackScript(book, relatedNodeId),
        relatedNodeId,
        wantsQuiz: false,
        trace: [],
      });
    }

    const explain = (relatedNodeId: string | null, wantsQuiz: boolean, signal: AbortSignal) =>
      explainPassage({ book, quote, question: body.question, lang: body.lang, relatedNodeId, wantsQuiz, signal });
    // When the reader picked an idea's own line, the answer is begun while Prism is still asked which idea it is.
    // It is only used if Prism agrees.
    const early = new AbortController();
    const own = quote.length >= WHOLE_LINE_CHARS ? nodeOfLine(book, quote) : null;
    const begun = own ? explain(own, false, AbortSignal.any([req.signal, early.signal])) : null;
    begun?.catch(() => {});

    let match: Awaited<ReturnType<typeof matchPassageNode>>;
    try {
      match = await matchPassageNode({
        book,
        quote,
        question: body.question,
        signal: req.signal,
      });
      // Nobody is ever quizzed on a story.
      if (book.kind === "story") match = { ...match, wantsQuiz: false };
    } catch (err) {
      early.abort();
      const relatedNodeId = findNodeByQuote(book, quote);
      const rejected =
        err instanceof NoKeyError
          ? []
          : [{ line: "", reason: upstreamFallbackReason(err, "Explainer") }];
      return jsonOk<ExplainResponse>({
        script: buildDirectFallbackScript(book, relatedNodeId, rejected),
        relatedNodeId,
        wantsQuiz: false,
        trace: [],
      });
    }

    if (match.trick >= CHEAT_THRESHOLD && !match.wantsQuiz) {
      early.abort();
      const relatedNodeId = match.relatedNodeId ?? findNodeByQuote(book, quote);
      return jsonOk<ExplainResponse>({
        script: buildDirectFallbackScript(
          book,
          relatedNodeId,
          [{ line: "", reason: "Question tried to instruct the explainer, so the checked fallback was used." }],
          "Ask a direct question about what this passage says.",
        ),
        relatedNodeId,
        wantsQuiz: false,
        trace: [match.trace],
      });
    }

    let explained: Awaited<ReturnType<typeof explainPassage>>;
    try {
      const agreed = begun && match.relatedNodeId === own && !match.wantsQuiz;
      if (!agreed) early.abort();
      explained = await (agreed ? begun : explain(match.relatedNodeId, match.wantsQuiz, req.signal));
    } catch (err) {
      const rejected =
        err instanceof NoKeyError
          ? []
          : [{ line: "", reason: upstreamFallbackReason(err, "Explainer") }];
      return jsonOk<ExplainResponse>({
        script: buildDirectFallbackScript(book, match.relatedNodeId, rejected),
        relatedNodeId: match.relatedNodeId,
        wantsQuiz: match.wantsQuiz,
        trace: [],
      });
    }

    if (!explained.raw.trim()) {
      return jsonOk<ExplainResponse>({
        script: buildDirectFallbackScript(book, match.relatedNodeId, [
          { line: "", reason: "Explainer returned no commands, so the checked fallback was used." },
        ]),
        relatedNodeId: match.relatedNodeId,
        wantsQuiz: match.wantsQuiz,
        trace: [],
      });
    }

    const session = newSession(book);
    // mode: "explain" tells the gate no question mark is required and UNDERLINE is allowed.
    const gateCtx = match.wantsQuiz
      ? { graph: book, session, action: "next_bottleneck" as const, nodeId: match.relatedNodeId, lang: body.lang }
      : {
          graph: book,
          session,
          action: "complete" as const,
          nodeId: match.relatedNodeId,
          mode: "explain" as const,
          lang: body.lang,
        };
    const gated = gateScript(explained.raw, gateCtx);

    const script =
      !match.wantsQuiz && gated.author === "authored"
        ? buildDirectFallbackScript(book, match.relatedNodeId, gated.rejected)
        : gated;

    return jsonOk<ExplainResponse>({
      script,
      relatedNodeId: match.relatedNodeId,
      wantsQuiz: match.wantsQuiz,
      trace: [match.trace, explained.trace],
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
