import type { ConceptNode, ScoredNode } from "../types";
import { normalizeText } from "./grounding";
import { extractWords, isContentWord } from "./text";

export const CHEAT_THRESHOLD = 0.65;

const MOST_WORDS_NEEDED = 8;
const FEWEST_WORDS_NEEDED = 2;
const TITLE_ECHO_EXPLAINED_CAP = 0.25;

/** What the fact itself says beyond its title. */
function ownWords(node: ConceptNode, titleWords: Set<string>): Set<string> {
  return new Set(extractWords(normalizeText(node.keyMechanism)).filter((w) => !titleWords.has(w) && isContentWord(w)));
}

/** Half of the fact's own words. A short fact, as in exam notes, can be told in a few. */
function wordsNeeded(own: Set<string>): number {
  return Math.min(MOST_WORDS_NEEDED, Math.max(FEWEST_WORDS_NEEDED, Math.ceil(own.size / 2)));
}

export function applyTitleEcho(
  transcript: string,
  node: ConceptNode,
  s: ScoredNode
): ScoredNode {
  const titleWords = new Set<string>(extractWords(normalizeText(node.title)));
  const transcriptWords = extractWords(normalizeText(transcript));

  const nonTitleContentWords = new Set<string>();
  for (const word of transcriptWords) {
    if (titleWords.has(word)) continue;
    if (!isContentWord(word)) continue;
    nonTitleContentWords.add(word);
  }

  const own = ownWords(node, titleWords);
  // "Jupiter is the largest planet" has one word of its own, and an answer with that word has said all of it.
  const saidItAll = own.size > 0 && [...own].every((word) => nonTitleContentWords.has(word));
  if (!saidItAll && nonTitleContentWords.size < wordsNeeded(own) && s.explained > TITLE_ECHO_EXPLAINED_CAP) {
    const excess = s.explained - TITLE_ECHO_EXPLAINED_CAP;
    return {
      ...s,
      explained: TITLE_ECHO_EXPLAINED_CAP,
      mentioned: Math.min(1, s.mentioned + excess),
      capped: true,
    };
  }

  return { ...s };
}

/** A shorter run than this can be chance, or the only way to say a short fact. */
const COPIED_RUN = 8;
const COPIED_SHARE = 0.6;

/** True when the answer is mostly one unbroken run of the book's own words, as when it is typed from the open page. */
export function copiesTheLine(transcript: string, passage: string): boolean {
  const said = extractWords(normalizeText(transcript));
  const line = extractWords(normalizeText(passage));
  let longest = 0;
  let row = new Array<number>(line.length + 1).fill(0);
  for (const word of said) {
    const next = new Array<number>(line.length + 1).fill(0);
    line.forEach((other, i) => {
      if (word !== other) return;
      next[i + 1] = row[i] + 1;
      longest = Math.max(longest, next[i + 1]);
    });
    row = next;
  }
  return longest >= COPIED_RUN && longest >= COPIED_SHARE * Math.min(said.length, line.length);
}
