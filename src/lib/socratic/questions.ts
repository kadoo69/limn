import type { ConceptNode, ConceptQuestions, Lang } from "@/lib/types";
import { extractContentWords } from "@/lib/verify/text";

const YES_NO_EN = /^(?:so,?\s+|and\s+|but\s+)?(?:is|are|was|were|am|do|does|did|can|could|would|will|shall|should|has|have|had|may|might|must|isn't|aren't|doesn't|don't|can't)\b/i;
const ASKS_HOW = /^(?:so,?\s+|and\s+|but\s+)?(?:how|why|what|which|when|where|who|whose)\b/i;
const THEN_YES_NO_EN = /,\s*(?:then\s+)?(?:is|are|was|were|do|does|did|can|could|would|will|should|has|have)\s/i;
/** At the start of a clause क्या asks for a yes or a no. Before the verb it asks what. */
const YES_NO_HI = /(?:^|[,;:]\s*|(?:^|\s)(?:तो|लेकिन|परंतु|और)\s+)क्या\s/;
const TOLD_WORDS = 2;
const TOLD_SHARE = 0.4;

const stems = (text: string) => new Set(extractContentWords(text).map((word) => word.slice(0, 5)));
const lastSentence = (text: string) => text.trim().split(/(?<=[.!।॥])\s+/).pop() ?? "";

/** A question that only wants a yes or a no hands the reader the fact and asks them to nod. */
export function wantsYesOrNo(question: string): boolean {
  const asked = lastSentence(question).replace(/^["'“‘(]+/, "");
  return YES_NO_EN.test(asked) || (!ASKS_HOW.test(asked) && THEN_YES_NO_EN.test(asked)) || YES_NO_HI.test(asked);
}

/** True when the question carries the fact it is meant to ask for. The point's name is free. */
export function tellsTheFact(question: string, node: Pick<ConceptNode, "title" | "keyMechanism">): boolean {
  const name = stems(node.title);
  const hidden = [...stems(node.keyMechanism)].filter((word) => !name.has(word));
  const said = stems(question);
  const told = hidden.filter((word) => said.has(word)).length;
  // A fact with one word of its own is told by that word.
  return hidden.length > 0 && (told === hidden.length || (told >= TOLD_WORDS && told / hidden.length >= TOLD_SHARE));
}

/** The question a topic opens with, unless it tells one of its points. Words that several points share are its subject. */
export function askingTopic(topic: { title: string; question: string }, points: Pick<ConceptNode, "title" | "keyMechanism">[], language: Lang): string {
  const seen = new Map<string, number>();
  for (const point of points) for (const word of stems(`${point.title} ${point.keyMechanism}`)) seen.set(word, (seen.get(word) ?? 0) + 1);
  const subject = [...stems(topic.question)].filter((word) => (seen.get(word) ?? 0) > 1).join(" ");
  const tells = points.some((point) => tellsTheFact(topic.question, { ...point, title: `${point.title} ${topic.title} ${subject}` }));
  if (!tells && !wantsYesOrNo(topic.question)) return topic.question;
  const title = topic.title.trim().replace(/[?.!।]+$/g, "");
  return language === "hi-IN" ? `किताब इस बारे में क्या कहती है: ${title}?` : `What does the text say about ${title}?`;
}

/** Questions that name a point and give nothing away, for when Sarvam's own cannot be used. */
export function plainQuestions(node: Pick<ConceptNode, "title" | "keyMechanism">, language: Lang): ConceptQuestions {
  const title = node.title.trim().replace(/[?.!।]+$/g, "") || (language === "hi-IN" ? "यह बात" : "this point");
  if (language === "hi-IN") {
    return {
      open: `किताब इस बारे में क्या कहती है: ${title}?`,
      narrower: `इसमें सबसे ज़रूरी बात क्या है: ${title}?`,
      devil: `यह बात कब लागू नहीं होगी: ${title}?`,
      fresh: `किसी दोस्त को आप यह कैसे समझाएँगे: ${title}?`,
    };
  }
  // A capital that is only there because the name starts a line is dropped inside a sentence.
  const first = title.split(/\s/, 1)[0];
  const name = /^[A-Z][a-z]+$/.test(first) && node.keyMechanism.includes(` ${first.toLowerCase()}`) ? title[0].toLowerCase() + title.slice(1) : title;
  return {
    open: `What does the book say about this: ${name}?`,
    narrower: `What matters most about this: ${name}?`,
    devil: `When would this not hold: ${name}?`,
    fresh: `How would you explain this to a friend: ${name}?`,
  };
}

/** Keeps each written question that really asks, and replaces the ones that tell or only want a nod. */
export function askingOnly(node: ConceptNode, written: ConceptQuestions | undefined, language: Lang): ConceptQuestions {
  const plain = plainQuestions(node, language);
  if (!written) return plain;
  const keep = (kind: keyof ConceptQuestions) => {
    const question = written[kind].trim();
    const usable = /[?？]$/.test(question) && !tellsTheFact(question, node) && (kind === "devil" || !wantsYesOrNo(question));
    return usable ? question : plain[kind];
  };
  return { open: keep("open"), narrower: keep("narrower"), devil: keep("devil"), fresh: keep("fresh") };
}
