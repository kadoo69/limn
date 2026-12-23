import type { ConceptNode, ScoredNode } from "../types";
import { normalizeText } from "./grounding";
import { extractWords, isContentWord } from "./text";

export const CHEAT_THRESHOLD = 0.65;

const MIN_NON_TITLE_CONTENT_WORDS = 8;
const TITLE_ECHO_EXPLAINED_CAP = 0.25;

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

  if (nonTitleContentWords.size < MIN_NON_TITLE_CONTENT_WORDS && s.explained > TITLE_ECHO_EXPLAINED_CAP) {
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
