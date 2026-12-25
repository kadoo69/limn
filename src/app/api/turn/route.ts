import { pickCandidates } from "@/lib/graph/candidates";
import { findTopic } from "@/lib/graph/topics";
import { scoreTurn } from "@/lib/sarvam/prism";
import { advance, detectCommand } from "@/lib/socratic/engine";
import { handleRouteError, HttpError, jsonOk, readJsonBody } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { resolveBook } from "@/lib/server/resolveBook";
import { parseOrThrow, TurnRequestSchema } from "@/lib/server/validate";
import type { ScoredNode, TurnRequest, TurnResponse } from "@/lib/types";
import { applyTitleEcho } from "@/lib/verify/antiCheat";
import { isVerbatim } from "@/lib/verify/quotes";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_TOPIC_POINTS = 8;

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await assertRateLimit(req, "turn");
    const raw = await readJsonBody(req, MAX_BODY_BYTES);
    const body: TurnRequest = parseOrThrow(TurnRequestSchema, raw);
    const book = resolveBook(body.ref);

    if (body.session.bookId !== book.id) {
      throw new HttpError(400, "BOOK_MISMATCH", "Session state does not match the selected book.");
    }

    const command = detectCommand(body.transcript);
    if (command !== null) {
      const result = advance(book, body.session, {
        transcript: body.transcript,
        source: body.source,
        scored: [],
        cheat: 0,
        command,
        prismMs: null,
      });
      const response: TurnResponse = {
        session: result.session,
        scored: [],
        cheatBlocked: result.cheatBlocked,
        command,
        levelChanges: result.levelChanges,
        unlocked: result.unlocked,
        next: result.next,
        trace: [],
      };
      return jsonOk(response);
    }

    // Inside a topic, score all of its points at once (capped at 8) rather than lexical candidates.
    const activeTopic = body.session.topicId ? findTopic(book, body.session.topicId) : null;
    const candidateIds = activeTopic
      ? activeTopic.nodeIds.slice(0, MAX_TOPIC_POINTS)
      : pickCandidates(book, body.session, body.transcript);
    if (candidateIds.length === 0) {
      const result = advance(book, body.session, {
        transcript: body.transcript,
        source: body.source,
        scored: [],
        cheat: 0,
        command: null,
        prismMs: null,
      });
      const response: TurnResponse = {
        session: result.session,
        scored: [],
        cheatBlocked: result.cheatBlocked,
        command: null,
        levelChanges: result.levelChanges,
        unlocked: result.unlocked,
        next: result.next,
        trace: [],
      };
      return jsonOk(response);
    }

    const { scored, cheat, trace } = await scoreTurn({
      book,
      session: body.session,
      candidateIds,
      transcript: body.transcript,
      signal: req.signal,
    });

    const nodeById = new Map(book.nodes.map((node) => [node.id, node]));
    const checked: ScoredNode[] = scored.map((entry) => {
      const node = nodeById.get(entry.nodeId);
      const afterEcho = node ? applyTitleEcho(body.transcript, node, entry) : entry;
      if (afterEcho.evidence && !isVerbatim(afterEcho.evidence, body.transcript)) {
        const rest = { ...afterEcho };
        delete rest.evidence;
        return rest;
      }
      return afterEcho;
    });

    const result = advance(book, body.session, {
      transcript: body.transcript,
      source: body.source,
      scored: checked,
      cheat,
      command: null,
      prismMs: trace.ms,
    });

    const response: TurnResponse = {
      session: result.session,
      scored: checked,
      cheatBlocked: result.cheatBlocked,
      command: null,
      levelChanges: result.levelChanges,
      unlocked: result.unlocked,
      next: result.next,
      trace: [trace],
    };
    return jsonOk(response);
  } catch (err) {
    return handleRouteError(err);
  }
}
