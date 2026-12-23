// Shared Unicode-aware text helpers. Uses new RegExp for \p{...} so tsc with target ES2017 accepts it.

const WORD_PATTERN = "[\\p{L}\\p{M}\\p{N}]+";
const COMBINING_MARK_RE = new RegExp("^\\p{M}$", "u");
const WORD_CHAR_RE = new RegExp("^[\\p{L}\\p{M}\\p{N}]$", "u");

const SINGLE_ASCII_LETTER_RE = /^[a-z]$/;

export const STOPWORDS = new Set<string>([
  // English
  "a", "an", "the", "is", "am", "are", "was", "were", "be", "been", "being",
  "to", "of", "in", "on", "at", "by", "for", "with", "about", "as", "into",
  "like", "through", "after", "over", "between", "out", "against", "during",
  "without", "before", "under", "around", "among", "and", "or", "but", "if",
  "then", "so", "than", "that", "this", "these", "those", "it", "its", "they",
  "them", "their", "we", "us", "our", "you", "your", "i", "me", "my", "he",
  "him", "his", "she", "her", "do", "does", "did", "have", "has", "had",
  "will", "would", "can", "could", "should", "may", "might", "must", "just",
  "very", "really", "also", "not", "no", "yes", "from", "up", "down", "here",
  "there", "when", "where", "why", "how", "what", "which", "who", "all", "any",
  "some", "more", "most", "other", "such", "only", "same", "too", "much",
  "many", "uh", "um", "well", "okay", "ok", "yeah",
  // Hinglish
  "hai", "hain", "tha", "thi", "ka", "ki", "ke", "ko", "se", "me", "mein",
  "par", "pe", "aur", "ya", "toh", "hi", "bhi", "ek", "ye", "yeh", "woh",
  "wo", "jo", "kya", "kyu", "kyun", "nahi", "nahin", "na", "haan", "bas",
  "matlab", "jaise", "wala", "wali", "wale", "hota", "hoti", "hote", "kar",
  "karna", "karta", "karti", "karte", "isliye", "kyunki", "lekin", "magar",
  // Devanagari Hindi
  "है", "हैं", "था", "थी", "थे", "का", "की", "के", "को", "से", "में", "पर",
  "और", "या", "तो", "ही", "भी", "एक", "यह", "वह", "ये", "वे", "जो", "कि",
  "क्या", "नहीं", "ना", "हाँ", "बस", "होता", "होती", "होते", "कर", "करना",
  "करता", "करती", "करते", "इस", "उस", "इन", "उन", "तथा", "एवं", "क्योंकि",
  "इसलिए", "लेकिन", "मगर", "जैसे", "वाला", "वाली", "वाले",
]);

export function isCombiningMark(char: string): boolean {
  return COMBINING_MARK_RE.test(char);
}

export function isWordChar(char: string): boolean {
  return WORD_CHAR_RE.test(char);
}

export function createWordRegExp(): RegExp {
  return new RegExp(WORD_PATTERN, "gu");
}

export interface WordSpan {
  word: string;
  start: number;
  end: number;
}

export function extractWordSpans(text: string): WordSpan[] {
  const re = createWordRegExp();
  const spans: WordSpan[] = [];
  let match = re.exec(text);
  while (match !== null) {
    spans.push({
      word: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
    match = re.exec(text);
  }
  return spans;
}

export function extractWords(text: string): string[] {
  const normalized = text.normalize("NFC").toLowerCase();
  const re = createWordRegExp();
  const words: string[] = [];
  let match = re.exec(normalized);
  while (match !== null) {
    words.push(match[0]);
    match = re.exec(normalized);
  }
  return words;
}

export function isContentWord(word: string): boolean {
  if (word.length === 0) return false;
  if (SINGLE_ASCII_LETTER_RE.test(word)) return false;
  return !STOPWORDS.has(word);
}

export function extractContentWords(text: string): string[] {
  return extractWords(text).filter(isContentWord);
}
