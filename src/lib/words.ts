import type { HardWord, Lang } from "./types";

export const MAX_HARD_WORDS = 8;
export const MAX_MEANING_WORDS = 6;
const MAX_TERM_WORDS = 4;
const MAX_TERM_CHARS = 60;
const MAX_MEANING_CHARS = 80;

const LETTER = /[\p{L}\p{M}]/u;
const HTML_RE = /<\/?[a-z][\w:-]*(?:[\s/][^>]*)?>|<!--|<\s*script\b/i;

/** Places, people, languages, days and plain everyday words an ordinary reader already knows. */
const KNOWN_NAMES = new Set([
  "africa", "antarctica", "asia", "europe", "america", "north america", "south america", "australia",
  "atlantic", "pacific", "indian ocean",
  "india", "indian", "china", "chinese", "england", "english", "britain", "british", "france", "french",
  "germany", "german", "spain", "spanish", "italy", "italian", "russia", "russian", "japan", "japanese",
  "greece", "greek", "rome", "roman", "egypt", "egyptian", "persia", "persian", "turkey", "turkish",
  "arabia", "arabic", "pakistan", "bangladesh", "nepal", "sri lanka", "united states", "usa", "uk",
  "canada", "brazil", "mexico", "ireland", "irish", "scotland", "scottish", "holland", "dutch",
  "sweden", "switzerland", "portugal", "poland", "ukraine", "israel", "iran", "iraq", "korea", "vietnam",
  "thailand", "indonesia", "hindi", "tamil", "telugu", "bengali", "marathi", "gujarati", "punjabi", "urdu",
  "sanskrit", "latin", "hebrew", "hindoo",
  "london", "paris", "new york", "washington", "boston", "chicago", "tokyo", "beijing", "delhi", "new delhi",
  "mumbai", "bombay", "calcutta", "kolkata", "madras", "chennai", "bangalore", "bengaluru", "hyderabad",
  "berlin", "moscow", "athens", "jerusalem", "mecca", "cairo", "sydney", "san francisco", "los angeles",
  "california", "texas", "florida", "virginia", "maine", "massachusetts", "oxford", "cambridge", "harvard",
  "god", "lord", "jesus", "christ", "buddha", "krishna", "rama", "shiva", "allah", "mohammed", "muhammad",
  "moses", "adam", "eve", "bible", "quran", "gita", "vedas", "christian", "hindu", "muslim", "islam",
  "jewish", "buddhist", "shakespeare", "newton", "einstein", "darwin", "gandhi", "nehru", "tagore",
  "lincoln", "napoleon", "caesar", "alexander", "plato", "aristotle", "socrates", "homer", "marx",
  "freud", "mozart", "beethoven", "picasso",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december",
  "spring", "summer", "autumn", "winter", "north", "south", "east", "west",
  "earth", "sun", "moon", "world", "human", "people", "person", "man", "men", "woman", "women", "child",
  "life", "time", "work", "money", "house", "home", "water", "food", "book", "word", "day", "night",
  "year", "today", "tomorrow", "yesterday",
  "भारत", "इंग्लैंड", "फ्रांस", "स्पेन", "अमेरिका", "चीन", "रूस", "जापान", "लंदन", "पेरिस", "दिल्ली", "मुंबई",
  "भगवान", "ईश्वर", "गांधी", "अंग्रेज़ी", "हिंदी", "हिन्दी",
]);

/** Where a term first stands as whole words, using the same boundary rule as the page placer. */
export function wholeWordIndex(text: string, term: string): number {
  for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1)) {
    if (!LETTER.test(text[at - 1] ?? "") && !LETTER.test(text[at + term.length] ?? "")) return at;
  }
  return -1;
}

function normTerm(term: string): string {
  return term
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/['’\-–]+/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Light stemmer so inflected forms of the same English word count as twins. */
function stemAscii(word: string): string {
  if (word.length < 4) return word;
  if (word.endsWith("ies") && word.length >= 5) return `${word.slice(0, -3)}y`;
  for (const suffix of ["ation", "ment", "ness", "ing", "ed", "es", "ly", "er", "est", "s"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 4) {
      const base = word.slice(0, -suffix.length);
      return base.endsWith("e") && base.length >= 5 ? base.slice(0, -1) : base;
    }
  }
  return word.endsWith("e") && word.length >= 5 ? word.slice(0, -1) : word;
}

export function isKnownName(term: string): boolean {
  const norm = normTerm(term);
  if (norm.length < 2 || !LETTER.test(norm)) return true;
  return KNOWN_NAMES.has(norm);
}

/** True when two terms are the same word, one wraps the other, or they are inflected forms of one word. */
export function areTwins(a: string, b: string): boolean {
  const na = normTerm(a);
  const nb = normTerm(b);
  if (!na || !nb || na === nb) return true;
  if (` ${na} `.includes(` ${nb} `) || ` ${nb} `.includes(` ${na} `)) return true;
  const wa = na.split(" ");
  const wb = nb.split(" ");
  if (wa.length === 1 && wb.length === 1 && /^[a-z]{4,}$/.test(wa[0]) && /^[a-z]{4,}$/.test(wb[0])) {
    return stemAscii(wa[0]) === stemAscii(wb[0]);
  }
  return false;
}

function cleanMeaning(raw: string | undefined): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text || text.length > MAX_MEANING_CHARS || HTML_RE.test(text) || text.includes("\u2014")) return null;
  const words = text.split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= MAX_MEANING_WORDS ? text : null;
}

export interface RawHardWord { page: number; term: string; en?: string; hi?: string; local?: string }

/** Keeps only verified hard words: verbatim on their page, plain short meaning, no known names, no twins, no HTML. */
export function checkHardWords(
  pages: { page: number; text: string }[],
  raw: RawHardWord[],
  language: Lang,
): HardWord[] {
  const enAndHi = language === "en-IN" || language === "hi-IN";
  const kept: HardWord[] = [];

  for (const item of raw) {
    if (kept.length >= MAX_HARD_WORDS) break;
    const term = item.term.trim();
    if (term.length < 2 || term.length > MAX_TERM_CHARS) continue;
    if (/[\r\n]/.test(term) || HTML_RE.test(term) || !LETTER.test(term)) continue;
    if (term.split(/\s+/).length > MAX_TERM_WORDS) continue;
    if (isKnownName(term)) continue;
    const onPage = pages.some((p) => p.page === item.page && wholeWordIndex(p.text, term) >= 0);
    if (!onPage) continue;
    if (kept.some((prev) => areTwins(prev.term, term))) continue;

    const en = cleanMeaning(item.en);
    if (!en) continue;
    if (enAndHi) {
      const hi = cleanMeaning(item.hi);
      if (!hi) continue;
      kept.push({ page: item.page, term, en, hi });
    } else {
      const local = cleanMeaning(item.local);
      if (!local) continue;
      kept.push({ page: item.page, term, en, hi: "", local });
    }
  }

  return kept;
}
