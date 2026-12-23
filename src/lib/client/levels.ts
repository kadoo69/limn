import type { BookGraph, ConceptNode, Lang, MasteryLevel, SessionState, SpeechLang } from "@/lib/types";

export const LEVEL_WORDS: Record<MasteryLevel, string> = {
  0: "Not yet",
  1: "Heard of it",
  2: "Can follow",
  3: "With help",
  4: "On your own",
  5: "Can teach it",
};

/** How far the watercolour has spread over an idea, and how deep it is. From level 4 the paper is soaked through. */
export const WASH: Record<MasteryLevel, { scale: number; opacity: number }> = {
  0: { scale: 0, opacity: 0 },
  1: { scale: 0.5, opacity: 0.36 },
  2: { scale: 0.86, opacity: 0.52 },
  3: { scale: 1.3, opacity: 0.66 },
  4: { scale: 2.2, opacity: 0.9 },
  5: { scale: 2.2, opacity: 0.9 },
};
export const SOAKED = 4;
/** An idea counts as "in ink" once the reader can follow it. */
export const IN_INK = 2;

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

/** The pen asks in a real language; Hinglish speakers get Hindi. */
export function penLang(lang: SpeechLang): Lang {
  return lang === "hinglish" ? "hi-IN" : lang;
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

export function pageLabel(node: ConceptNode): string {
  return node.pageNumber === null ? "" : `p. ${node.pageNumber}`;
}

/** The three ideas with the least ink, foundations first when levels tie. */
export function weakest(book: BookGraph, session: SessionState, count = 3): ConceptNode[] {
  return book.nodes
    .filter((n) => levelOf(session, n.id) < 5)
    .sort((a, b) => {
      const byLevel = levelOf(session, a.id) - levelOf(session, b.id);
      return byLevel || session.beliefs[a.id].belief - session.beliefs[b.id].belief || a.depth - b.depth;
    })
    .slice(0, count);
}
