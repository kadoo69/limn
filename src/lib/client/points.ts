import type { BookGraph, Command, ConceptNode, SessionState, TurnRecord } from "@/lib/types";
import { findTopic } from "@/lib/graph/topics";
import { disagrees } from "@/lib/verify/marks";
import { EXPLAINED, isDisputed, levelOf, nodeById } from "./levels";
import type { ReaderState } from "./readerState";
import type { Words } from "./words";

/**
 * One line under "Listening for".
 * blank: nothing said yet, and the list does not say what it is.
 * partly: some of it was explained. named: it was only mentioned.
 * heard: comes up while the reader is still talking. fading: did not hold when the answer was judged.
 */
export type PointState = "blank" | "heard" | "fading" | "partly" | "named" | "earned" | "disputed" | "shown";
/** righted: the book disagreed first, and the reader has put it right since. */
export interface Point { node: ConceptNode; state: PointState; said: string | null; righted?: boolean }

const TOUCHED = 0.5;
/** Enough explained to say so. Home uses the same bar. */
const PARTLY = 0.2;

/** Requests are kept in the history under these names. They are not the reader's words. */
const REQUESTS = new Set<string>(["just_tell_me", "harder", "easier", "save_state", "show_progress"] satisfies Command[]);

/** The answers given since this question was opened. */
export function answersSince(session: SessionState | null, start: number): TurnRecord[] {
  return session?.history.filter((r) => r.turn > start && !r.cheatBlocked && !REQUESTS.has(r.transcript)) ?? [];
}

export function pointsOf(book: BookGraph, state: ReaderState): Point[] {
  const { session, provisional, fading, topicStart, reviewing } = state;
  const ids = reviewing ? [reviewing] : (findTopic(book, session?.topicId)?.nodeIds ?? []);
  const answers = answersSince(session, topicStart);
  return ids.flatMap((id): Point[] => {
    const node = nodeById(book, id);
    if (!node) return [];
    const scores = answers.flatMap((a) => a.scored.filter((s) => s.nodeId === id)).reverse();
    const touched = scores.find((s) => s.explained + s.mentioned >= TOUCHED);
    const against = scores.find(disagrees);
    const level = levelOf(session, id);
    if (against && isDisputed(session, id)) {
      return [{ node, state: "disputed", said: against.evidence ?? session?.beliefs[id]?.misconceptionSpan ?? null }];
    }
    if (touched && level > 0) {
      const partly = scores.some((s) => s.explained >= PARTLY && !s.capped);
      return [{ node, state: level >= EXPLAINED ? "earned" : partly ? "partly" : "named", said: touched.evidence ?? null, righted: level >= EXPLAINED && Boolean(against) }];
    }
    if ((session?.beliefs[id]?.lastRevealTurn ?? -1) > topicStart) return [{ node, state: "shown", said: null }];
    if (provisional.includes(id)) return [{ node, state: "heard", said: null }];
    return [{ node, state: fading.includes(id) ? "fading" : "blank", said: null }];
  });
}

/** What to say about a point that is not fully there yet. */
export function noteFor(state: PointState, t: Words): string | null {
  const notes: Partial<Record<PointState, string>> = { partly: t.partlyNote, named: t.namedNote, shown: t.shownYou, blank: t.leftOut, fading: t.leftOut };
  return notes[state] ?? null;
}
