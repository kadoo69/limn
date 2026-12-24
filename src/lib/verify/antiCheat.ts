import type { ConceptNode, ScoredNode } from "../types";
import { normalizeText } from "./grounding";
import { extractWords, isContentWord } from "./text";

export const CHEAT_THRESHOLD = 0.65;

const MOST_WORDS_NEEDED = 8;
const FEWEST_WORDS_NEEDED = 2;
const TITLE_ECHO_EXPLAINED_CAP = 0.25;

/** Half of what the fact itself says beyond its title. A short fact, as in exam notes, can be told in a few words. */
function wordsNeeded(node: ConceptNode, titleWords: Set<string>): number {
  const own = new Set(extractWords(normalizeText(node.keyMechanism)).filter((w) => !titleWords.has(w) && isContentWord(w)));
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

  if (nonTitleContentWords.size < wordsNeeded(node, titleWords) && s.explained > TITLE_ECHO_EXPLAINED_CAP) {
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
