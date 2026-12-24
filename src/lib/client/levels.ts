import type { BookGraph, ConceptNode, Lang, MasteryLevel, SessionState, SpeechLang } from "@/lib/types";
import { wordsFor, type Words } from "./words";

/** From here the card is dark and its words are light. */
export const SOAKED = 4;
/** From here the reader has explained the idea, and not only named it. */
export const EXPLAINED = 2;

export const LANG_NAMES: Record<Lang, string> = {
  "en-IN": "English",
  "hi-IN": "हिन्दी",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "ml-IN": "മലയാളം",
  "kn-IN": "ಕನ್ನಡ",
  "bn-IN": "বাংলা",
  "mr-IN": "मराठी",
  "gu-IN": "ગુજરાતી",
  "pa-IN": "ਪੰਜਾਬੀ",
  "od-IN": "ଓଡ଼ିଆ",
};

export const LANGS = Object.keys(LANG_NAMES) as Lang[];

export const SPEECH_LANGS: { value: SpeechLang; label: string }[] = [
  { value: "en-IN", label: "English" },
  { value: "hinglish", label: "Hinglish" },
  ...LANGS.filter((l) => l !== "en-IN").map((l) => ({ value: l, label: LANG_NAMES[l] })),
];

/** Hindi words in Latin letters that are not also English words. */
const HINGLISH = new Set("hai hain tha thi hota hoti hote karta karti karte karna kar ka ki ke ko se mein nahi nahin aur toh jab tab woh wo yeh ye kya kyunki kyun jaise matlab phir bhi hi ek usse isse jaata jata baar apne".split(" "));
const FEW_WORDS = 4;

/**
 * The language to ask the next question in. "Hinglish" lets the reader mix, so their own last full sentence decides:
 * Hindi is met with Hindi, and plain English with the language of the book.
 */
export function replyLang(lang: SpeechLang, said: readonly string[], bookLang: Lang): Lang {
  if (lang !== "hinglish") return lang;
  const words = said.map((s) => s.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean)).findLast((w) => w.length >= FEW_WORDS);
  if (!words) return bookLang;
  if (DEVANAGARI.test(words.join(" "))) return "hi-IN";
  return words.filter((w) => HINGLISH.has(w)).length >= 2 ? "hi-IN" : bookLang;
}

const inScript = (name: string) => new RegExp("\\p{Script=" + name + "}", "u");
const DEVANAGARI = inScript("Devanagari");
const SCRIPTS: [RegExp, Lang][] = [
  [inScript("Tamil"), "ta-IN"],
  [inScript("Telugu"), "te-IN"],
  [inScript("Malayalam"), "ml-IN"],
  [inScript("Kannada"), "kn-IN"],
  [inScript("Bengali"), "bn-IN"],
  [inScript("Gujarati"), "gu-IN"],
  [inScript("Gurmukhi"), "pa-IN"],
  [inScript("Oriya"), "od-IN"],
];

/** The voice has to match the script of the words, not the language the reader chose. */
export function langOfText(text: string, preferred: Lang): Lang {
  if (DEVANAGARI.test(text)) return preferred === "mr-IN" ? "mr-IN" : "hi-IN";
  return SCRIPTS.find(([script]) => script.test(text))?.[1] ?? "en-IN";
}

export function levelOf(session: SessionState | null, nodeId: string): MasteryLevel {
  return session?.beliefs[nodeId]?.level ?? 0;
}

export function nodeById(book: BookGraph, id: string | null): ConceptNode | null {
  return id ? (book.nodes.find((n) => n.id === id) ?? null) : null;
}

export function pageLabel(node: ConceptNode, t: Words = wordsFor("en-IN")): string {
  return node.pageNumber === null ? "" : t.page(node.pageNumber);
}

/** The page disagreed with what the reader said, and they have not put it right since. */
export function isDisputed(session: SessionState | null, nodeId: string): boolean {
  return session?.beliefs[nodeId]?.status === "misconception";
}

/** True once an answer has touched this idea. Read from its standing, because a saved session keeps no history. */
export function wasAsked(session: SessionState | null, nodeId: string): boolean {
  const belief = session?.beliefs[nodeId];
  if (!belief) return false;
  return belief.level > 0 || belief.attempts > 0 || belief.status !== "unknown" || belief.lastCheckedTurn !== null || belief.lastRevealTurn !== null;
}

/** The one label for an idea after the book is closed. The map, the detail and Finish all use it. */
export function standing(session: SessionState | null, node: ConceptNode, t: Words): string {
  if (!isDisputed(session, node.id)) return t.levels[levelOf(session, node.id)];
  return [t.lookAgain, pageLabel(node, t)].filter(Boolean).join(", ");
}

/** The ideas most worth another look: what the page disputed first, then the least explained, foundations first. */
export function weakest(book: BookGraph, session: SessionState, count = 3): ConceptNode[] {
  return book.nodes
    .filter((n) => isDisputed(session, n.id) || levelOf(session, n.id) < SOAKED)
    .sort((a, b) => {
      const byDispute = Number(isDisputed(session, b.id)) - Number(isDisputed(session, a.id));
      const byLevel = levelOf(session, a.id) - levelOf(session, b.id);
      return byDispute || byLevel || session.beliefs[a.id].belief - session.beliefs[b.id].belief || a.depth - b.depth;
    })
    .slice(0, count);
}
