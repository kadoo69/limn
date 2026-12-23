import type { BookGraph, Lang, ReaderAct, SessionState } from "@/lib/types";
import { nextTopic, topicsOf } from "@/lib/graph/topics";
import { detectCommand, newSession } from "@/lib/socratic/engine";
import { normalizeText } from "@/lib/verify/grounding";
import { extractWords } from "@/lib/verify/text";

export const MAX_ACT_WORDS = 25;
export const ACT_KIND_THRESHOLD = 0.8;
export const ACT_ARG_THRESHOLD = 0.6;

export const ACT_LANG_VALUES: readonly Lang[] = [
  "en-IN",
  "hi-IN",
  "ta-IN",
  "te-IN",
  "ml-IN",
  "kn-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "pa-IN",
  "od-IN",
];

const LANG_SET = new Set<string>(ACT_LANG_VALUES);

export type ActKind =
  | "answer_about_chapter"
  | "show_idea"
  | "open_page"
  | "open_topic"
  | "what_comes_before"
  | "read_in"
  | "none";

export interface PrismActDecision {
  kind: ActKind;
  kindProbability: number;
  idea: string; // nodeId, "current", or "none"
  ideaProbability: number;
  language: string; // Lang value or "none"
  languageProbability: number;
  topic?: string; // topicId or "none"
  topicProbability?: number;
}

export type DirectActResult =
  | { handled: true; act: ReaderAct | null; probability: number }
  | { handled: false };

const PAGE_KEYWORDS = new Set<string>([
  "page",
  "p.",
  "panna",
  "prishth",
  "पेज",
  "पन्ना",
  "पृष्ठ",
]);

const PAGE_BRIDGES = new Set<string>([
  "number",
  "no",
  "no.",
  "नंबर",
  "संख्या",
]);

const ENGLISH_UNITS = new Map<string, number>([
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
  ["eleven", 11],
  ["twelve", 12],
  ["thirteen", 13],
  ["fourteen", 14],
  ["fifteen", 15],
  ["sixteen", 16],
  ["seventeen", 17],
  ["eighteen", 18],
  ["nineteen", 19],
]);

const ENGLISH_TENS = new Map<string, number>([
  ["twenty", 20],
  ["thirty", 30],
  ["forty", 40],
  ["fifty", 50],
  ["sixty", 60],
]);

const HINDI_NUMBERS = new Map<string, number>([
  ["एक", 1], ["ek", 1],
  ["दो", 2], ["do", 2],
  ["तीन", 3], ["teen", 3], ["tin", 3],
  ["चार", 4], ["chaar", 4], ["char", 4],
  ["पांच", 5], ["पाँच", 5], ["paanch", 5], ["panch", 5],
  ["छह", 6], ["छः", 6], ["छे", 6], ["chhah", 6], ["chhe", 6], ["che", 6], ["cheh", 6],
  ["सात", 7], ["saat", 7], ["sat", 7],
  ["आठ", 8], ["aath", 8], ["ath", 8],
  ["नौ", 9], ["nau", 9], ["naw", 9],
  ["दस", 10], ["das", 10], ["dus", 10],
  ["ग्यारह", 11], ["gyarah", 11], ["gyara", 11], ["gyaarah", 11],
  ["बारह", 12], ["barah", 12], ["baara", 12], ["bara", 12], ["baarah", 12],
  ["तेरह", 13], ["terah", 13], ["tera", 13], ["teerah", 13],
  ["चौदह", 14], ["chaudah", 14], ["chauda", 14], ["choda", 14], ["chodah", 14],
  ["पंद्रह", 15], ["पन्द्रह", 15], ["pandrah", 15], ["pandra", 15],
  ["सोलह", 16], ["solah", 16], ["sola", 16],
  ["सत्रह", 17], ["satrah", 17], ["satra", 17],
  ["अठारह", 18], ["atharah", 18], ["athara", 18], ["attharah", 18],
  ["उन्नीस", 19], ["unnees", 19], ["unnis", 19], ["unees", 19],
  ["बीस", 20], ["bees", 20], ["bis", 20],
]);

// Uses new RegExp for \p{...} so tsc with target ES2017 accepts it.
const PAGE_TOKEN_PATTERN = "[\\p{L}\\p{M}\\p{N}]+\\.?";
const ASCII_DIGITS_RE = /^[0-9]+$/;
const DEVANAGARI_DIGITS_RE = /^[\u0966-\u096f]+$/;

function stripTrailingDot(token: string): string {
  return token.endsWith(".") ? token.slice(0, -1) : token;
}

function isPageKeyword(token: string): boolean {
  if (token === "p.") return true;
  const bare = stripTrailingDot(token);
  return bare !== "p" && PAGE_KEYWORDS.has(bare);
}

function parseSingleNumber(rawToken: string): number | null {
  const token = stripTrailingDot(rawToken);
  if (token.length === 0) return null;

  if (ASCII_DIGITS_RE.test(token)) {
    const n = Number.parseInt(token, 10);
    return Number.isSafeInteger(n) && n >= 1 ? n : null;
  }

  if (DEVANAGARI_DIGITS_RE.test(token)) {
    let ascii = "";
    for (let i = 0; i < token.length; i += 1) {
      ascii += String(token.charCodeAt(i) - 0x0966);
    }
    const n = Number.parseInt(ascii, 10);
    return Number.isSafeInteger(n) && n >= 1 ? n : null;
  }

  const enUnit = ENGLISH_UNITS.get(token);
  if (enUnit !== undefined) return enUnit;

  const enTen = ENGLISH_TENS.get(token);
  if (enTen !== undefined) return enTen;

  const hiNum = HINDI_NUMBERS.get(token);
  if (hiNum !== undefined) return hiNum;

  return null;
}

function parseCompoundEnglish(firstRaw: string, secondRaw: string): number | null {
  const first = stripTrailingDot(firstRaw);
  const second = stripTrailingDot(secondRaw);
  const ten = ENGLISH_TENS.get(first);
  const unit = ENGLISH_UNITS.get(second);
  // Only 21 to 59 form two-word compounds within the 1 to 60 range.
  if (ten !== undefined && ten < 60 && unit !== undefined && unit >= 1 && unit <= 9) {
    return ten + unit;
  }
  return null;
}

/** Extracts a page number only when it sits next to a page keyword. */
export function extractPageNumber(text: string): number | null {
  const normalized = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/([a-z])-([a-z])/g, "$1 $2");

  const re = new RegExp(PAGE_TOKEN_PATTERN, "gu");
  const tokens: string[] = [];
  let match = re.exec(normalized);
  while (match !== null) {
    tokens.push(match[0]);
    match = re.exec(normalized);
  }

  for (let i = 0; i < tokens.length; i += 1) {
    if (!isPageKeyword(tokens[i])) continue;

    // Look immediately after the keyword, allowing one optional "number" / "no." bridge word,
    // unless a non-"p." keyword ended a sentence with a period.
    const endsSentence = tokens[i].endsWith(".") && tokens[i] !== "p.";
    if (!endsSentence) {
      let nextIdx = i + 1;
      if (nextIdx < tokens.length && PAGE_BRIDGES.has(tokens[nextIdx])) {
        nextIdx += 1;
      }
      if (nextIdx < tokens.length) {
        if (nextIdx + 1 < tokens.length) {
          const compound = parseCompoundEnglish(tokens[nextIdx], tokens[nextIdx + 1]);
          if (compound !== null) return compound;
        }
        const after = parseSingleNumber(tokens[nextIdx]);
        if (after !== null) return after;
      }
    }

    // Look immediately before the keyword for Hindi/Hinglish word order (e.g. "3 page", "३ पन्ना").
    if (i >= 2) {
      const compoundBefore = parseCompoundEnglish(tokens[i - 2], tokens[i - 1]);
      if (compoundBefore !== null) return compoundBefore;
    }
    if (i >= 1) {
      const before = parseSingleNumber(tokens[i - 1]);
      if (before !== null) return before;
    }
  }

  return null;
}

const OPEN_VERBS = new Set<string>([
  "open", "show", "go", "turn", "see",
  "kholo", "kholiye", "khol", "dikhao", "dikhaiye", "chalo",
  "खोलो", "खोलिए", "खोल", "दिखाओ", "दिखाइए", "चलो",
]);

/** "page 3 kholo", "open page 3", "page 3": short, about a page, and nothing else. */
function directPage(text: string): number | null {
  const words = extractWords(text).map((word) => word.toLowerCase());
  if (words.length > 6) return null;
  const asksToOpen = words.some((word) => OPEN_VERBS.has(word));
  if (!asksToOpen && words.length > 3) return null;
  return extractPageNumber(text);
}

const NEXT_TOPIC_EDGE_PUNCT_RE = /^[.,!?？！।॥'"`\-:;()[\]]+|[.,!?？！।॥'"`\-:;()[\]]+$/g;

const NEXT_TOPIC_FILLERS = new Set<string>([
  "please",
  "pls",
  "ok",
  "okay",
  "yaar",
  "bhai",
  "ji",
  "कृपया",
  "प्लीज",
  "प्लीज़",
  "यार",
  "जी",
]);

const NEXT_TOPIC_PHRASES = new Set<string>(
  [
    "next question",
    "next topic",
    "next",
    "skip",
    "skip this",
    "skip question",
    "skip topic",
    "move on",
    "agla sawaal",
    "agla sawal",
    "agla topic",
    "agla",
    "aage badho",
    "skip karo",
    "अगला सवाल",
    "अगला प्रश्न",
    "अगला विषय",
    "अगला टॉपिक",
    "आगे बढ़ो",
    "स्किप करो",
  ].map((phrase) => normalizeText(phrase))
);

function isNextTopicPhrase(text: string): boolean {
  const cleaned = normalizeText(text).replace(NEXT_TOPIC_EDGE_PUNCT_RE, "").trim();
  if (cleaned.length === 0) return false;
  if (NEXT_TOPIC_PHRASES.has(cleaned)) return true;

  const parts = cleaned.split(" ").filter((p) => p.length > 0);
  if (parts.length <= 1) return false;

  let start = 0;
  let end = parts.length;
  if (start < end && NEXT_TOPIC_FILLERS.has(parts[start])) start += 1;
  if (end > start && NEXT_TOPIC_FILLERS.has(parts[end - 1])) end -= 1;
  if (start === 0 && end === parts.length) return false;

  const trimmed = parts.slice(start, end).join(" ").replace(NEXT_TOPIC_EDGE_PUNCT_RE, "").trim();
  return NEXT_TOPIC_PHRASES.has(trimmed);
}

export function resolveDirectAct(
  text: string,
  opts?: {
    book?: BookGraph;
    topicId?: string | null;
    session?: SessionState;
  }
): DirectActResult {
  const words = extractWords(text);
  if (words.length === 0 || words.length > MAX_ACT_WORDS) {
    return { handled: true, act: null, probability: 0 };
  }

  const command = detectCommand(text);
  if (command !== null) {
    switch (command) {
      case "just_tell_me":
        return { handled: true, act: { op: "just_tell_me" }, probability: 1 };
      case "harder":
        return { handled: true, act: { op: "harder" }, probability: 1 };
      case "easier":
        return { handled: true, act: { op: "easier" }, probability: 1 };
      case "show_progress":
        return { handled: true, act: { op: "finish" }, probability: 1 };
      case "save_state":
        return { handled: true, act: null, probability: 0 };
    }
  }

  const page = directPage(text);
  if (page !== null && opts?.book?.pages.some((p) => p.page === page)) {
    return { handled: true, act: { op: "open_page", page }, probability: 1 };
  }

  if (isNextTopicPhrase(text)) {
    if (!opts?.book) {
      return { handled: true, act: null, probability: 0 };
    }
    const effectiveSession: SessionState = opts.session ?? {
      ...newSession(opts.book),
      topicId: opts.topicId ?? null,
    };
    const next = nextTopic(opts.book, effectiveSession);
    if (!next) {
      return { handled: true, act: null, probability: 0 };
    }
    return {
      handled: true,
      act: { op: "open_topic", topicId: next.id },
      probability: 1,
    };
  }

  return { handled: false };
}

export function resolvePrismAct(input: {
  text: string;
  book: BookGraph;
  currentNodeId: string | null;
  decision: PrismActDecision;
}): { act: ReaderAct | null; probability: number } {
  const { text, book, currentNodeId, decision } = input;

  if (decision.kindProbability < ACT_KIND_THRESHOLD) {
    return { act: null, probability: 0 };
  }

  switch (decision.kind) {
    case "answer_about_chapter":
    case "none":
      return { act: null, probability: 0 };

    case "open_page": {
      const page = extractPageNumber(text);
      if (page === null || !book.pages.some((p) => p.page === page)) {
        return { act: null, probability: 0 };
      }
      return {
        act: { op: "open_page", page },
        probability: decision.kindProbability,
      };
    }

    case "open_topic": {
      const topicProb = decision.topicProbability ?? 0;
      const topicChoice = decision.topic ?? "none";
      if (topicProb < ACT_ARG_THRESHOLD || topicChoice === "none") {
        return { act: null, probability: 0 };
      }
      if (!topicsOf(book).some((t) => t.id === topicChoice)) {
        return { act: null, probability: 0 };
      }
      return {
        act: { op: "open_topic", topicId: topicChoice },
        probability: decision.kindProbability,
      };
    }

    case "show_idea":
    case "what_comes_before": {
      if (decision.ideaProbability < ACT_ARG_THRESHOLD || decision.idea === "none") {
        return { act: null, probability: 0 };
      }
      const resolvedId = decision.idea === "current" ? currentNodeId : decision.idea;
      if (resolvedId === null || !book.nodes.some((n) => n.id === resolvedId)) {
        return { act: null, probability: 0 };
      }
      return {
        act: { op: decision.kind, nodeId: resolvedId },
        probability: decision.kindProbability,
      };
    }

    case "read_in": {
      if (
        decision.languageProbability < ACT_ARG_THRESHOLD ||
        decision.language === "none" ||
        !LANG_SET.has(decision.language)
      ) {
        return { act: null, probability: 0 };
      }
      return {
        act: { op: "read_in", lang: decision.language as Lang },
        probability: decision.kindProbability,
      };
    }
  }
}
