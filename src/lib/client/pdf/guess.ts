import { isPageNumberLine } from "@/lib/flow";
import type { BookPage, Lang } from "@/lib/types";

const SCRIPTS: [Lang, RegExp][] = [
  ["hi-IN", /\p{Script=Devanagari}/gu],
  ["bn-IN", /\p{Script=Bengali}/gu],
  ["pa-IN", /\p{Script=Gurmukhi}/gu],
  ["gu-IN", /\p{Script=Gujarati}/gu],
  ["od-IN", /\p{Script=Oriya}/gu],
  ["ta-IN", /\p{Script=Tamil}/gu],
  ["te-IN", /\p{Script=Telugu}/gu],
  ["kn-IN", /\p{Script=Kannada}/gu],
  ["ml-IN", /\p{Script=Malayalam}/gu],
  ["en-IN", /[a-z]/gi],
];
// Hindi and Marathi share a script, so the everyday words that only one of them uses decide between them.
const MARATHI = /(?:^|\s)(?:आहे|आहेत|आणि|नाही|म्हणून|त्यांच्या|मध्ये|असे|हे|ते)(?=\s|[।.,]|$)/g;
const HINDI = /(?:^|\s)(?:है|हैं|और|नहीं|में|से|का|की|के|था|थे)(?=\s|[।.,]|$)/g;

const FILE_EXT_END = /\.(?:docx?|pdf|pptx?|xlsx?|rtf|txt|html?|indd|tex|dvi|qxd|odt|pages|jpe?g|png|webp|tiff?|heic)$/i;
const URL_OR_PATH = /^(?:about:|https?:|file:|[a-z]:\\|\/(?:users|home|var|tmp|mnt|volumes)\/)/i;
const APP_EXPORT_PREFIX = /^(?:microsoft\s+(?:word|powerpoint|excel|office)|word\s*[-:]|google\s+docs|libreoffice|apple\s+pages|keynote\b|wps\b|adobe\s+(?:scan|acrobat|indesign)|camscanner|scanner\b|tex\s+output\b)/i;
const APP_EXPORT_SUFFIX = /\s*[-–—|]\s*(?:microsoft\s+(?:word|powerpoint|excel|office)|google\s+docs|libreoffice|apple\s+pages|camscanner|adobe\s+scan)$/i;
const GENERIC_STUB =
  /^(?:scan|scanned(?:\s+(?:doc(?:ument)?|file|pages?|book))?|img|image|dsc|pxl|photo|pic|picture|doc|document|pdf\s+doc(?:ument)?|word\s+document|powerpoint\s+presentation|presentation|untitled(?:\s+(?:doc(?:ument)?|presentation|spreadsheet|file|book|chapter|page))?|draft|final|copy|file|download|attachment|output|export|new\s+doc(?:ument)?|slide|print|page|pages|book|chapter|temp|tmp|capture|screenshot)[\s_.-]*\d*(?:[\s_.-]*(?:v\d+|final|draft|copy|rev\d*|\d+))*$/i;
const DATE_STUB = /^\d{4}[-_.]\d{2}[-_.]\d{2}[\s_.-]*(?:scan|scanned|img|image|photo|doc|document|file|page|pages|capture|screenshot|\d+)*$/i;
const NUMERIC_OR_HEX = /^(?:\d[\d\s_.-]*|[0-9a-f]{8,})$/i;
const JUNK_AUTHOR =
  /^(?:user|admin|administrator|owner|author|unknown|none|anonymous|default|guest|microsoft(?:\s+office)?\s*user|windows\s*user|mac\s*user|macbook|iphone|ipad|hp|dell|lenovo|apple|canon|epson|brother|xerox|scanner|camscanner|adobe|latex|tex|word|google|libreoffice|pc\d*)$/i;
const EXPLICIT_BYLINE =
  /^(?:by|author\s*:|written\s+by|translated\s+by|\u0932\u0947\u0916\u0915\s*[:\-]?|\u0930\u091A\u0928\u093E\u0915\u093E\u0930\s*[:\-]?)\s+(.+)$/iu;
const NAME_PARTICLES = new Set(["de", "del", "della", "van", "von", "der", "den", "la", "le", "da", "di", "du", "al", "bin", "ibn"]);
const NON_AUTHOR_WORDS = new Set([
  "copy", "test", "edition", "chapter", "section", "part", "volume", "vol", "introduction", "preface",
  "prologue", "epilogue", "notes", "summary", "guide", "draft", "book", "paper", "essay", "essays",
  "story", "poem", "tale", "report", "study", "review", "selected", "selections", "complete", "revised",
  "first", "second", "third", "columns", "column", "table", "figure", "appendix", "index", "contents",
  "where", "what", "why", "how", "the", "a", "an", "my", "our", "your",
]);
const SENTENCE_END = /[.!?\u0964\u0965]["'\u201D\u2019)\]]*$/;

/** The language of some text, by its letters, or null when there is too little to tell. */
export function guessLanguage(text: string): Lang | null {
  const counts = SCRIPTS.map(([lang, letters]) => ({ lang, n: text.match(letters)?.length ?? 0 }));
  const best = counts.reduce((a, b) => (b.n > a.n ? b : a));
  if (best.n < 40) return null;
  if (best.lang === "hi-IN" && (text.match(MARATHI)?.length ?? 0) > (text.match(HINDI)?.length ?? 0)) return "mr-IN";
  return best.lang;
}

const tidy = (s: string) => s.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, 140);

/** True when a file name or PDF title looks like an export stub or scanner name. */
export function isJunkTitle(raw: string): boolean {
  const s = tidy(raw);
  if (s.length < 2 || !/\p{L}/u.test(s)) return true;
  if (FILE_EXT_END.test(s) || URL_OR_PATH.test(s) || APP_EXPORT_PREFIX.test(s) || APP_EXPORT_SUFFIX.test(s)) return true;
  const base = tidy(s.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/\s*\(\d+\)$/, ""));
  if (!base || base.length < 2) return true;
  if (GENERIC_STUB.test(base) || DATE_STUB.test(base) || NUMERIC_OR_HEX.test(base)) return true;
  if (/^copy\s+of\s+/i.test(base) && isJunkTitle(base.replace(/^copy\s+of\s+/i, ""))) return true;
  return false;
}

/** True when an author field looks like an OS account, device, or program name. */
export function isJunkAuthor(raw: string): boolean {
  const s = tidy(raw);
  if (s.length < 2 || s.length > 90 || !/\p{L}/u.test(s)) return true;
  if (/@|https?:|\.(?:com|org|net|edu|pdf|docx?)$/i.test(s)) return true;
  if (JUNK_AUTHOR.test(s)) return true;
  if (!/\s/.test(s) && /[\d_]/.test(s)) return true;
  return false;
}

/** A file name as a person would write it. */
export function titleFromFile(name: string): string {
  const plain = tidy(name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/\s*\(\d+\)$/, "").replace(/[_+]+|(?<=\w)-(?=\w)/g, " "));
  return plain ? plain[0].toUpperCase() + plain.slice(1) : "";
}

/** The title inside a PDF is often left over from the program that made it. */
export function titleFromInfo(title: unknown): string {
  if (typeof title !== "string") return "";
  const plain = tidy(title);
  if (plain.length < 4 || isJunkTitle(plain)) return "";
  return plain;
}

/** The author inside a PDF, unless it is a program or account name. */
export function authorFromInfo(author: unknown): string {
  if (typeof author !== "string") return "";
  const plain = tidy(author);
  return isJunkAuthor(plain) ? "" : plain;
}

export const titleFromHeading = tidy;

/** Pasted text often opens with its own title. */
export function titleFromText(text: string): string {
  const first = tidy(text.trimStart().split("\n", 1)[0].replace(/^#+\s*/, ""));
  if (first.length <= 80) return first.replace(/[.:,;]$/, "");
  return first.split(" ").slice(0, 6).join(" ");
}

/** Extracts an author name from a byline or standalone proper-name line, or returns "". */
export function authorFromLine(line: string): string {
  const clean = tidy(line);
  if (!clean || clean.length > 90) return "";
  const explicit = EXPLICIT_BYLINE.exec(clean);
  if (explicit) {
    const name = tidy(explicit[1]).replace(/[.,;:]+$/, "");
    const words = name.split(/\s+/).filter(Boolean);
    return words.length >= 1 && words.length <= 6 && !isJunkAuthor(name) ? name : "";
  }
  if (/[!?\u0964\u0965:;0-9]/.test(clean)) return "";
  // Ignore ALL CAPS lines so shouted titles are not taken for author names.
  if (!/\p{Ll}/u.test(clean)) return "";
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return "";
  let properCount = 0;
  let fullWordCount = 0;
  for (const word of words) {
    const lower = word.toLowerCase();
    if (NON_AUTHOR_WORDS.has(lower)) return "";
    if (NAME_PARTICLES.has(lower)) continue;
    if (/^\p{Lu}\.$/u.test(word)) {
      properCount += 1;
      continue;
    }
    if (/^\p{Lu}\p{Ll}[\p{L}'’-]*$/u.test(word)) {
      properCount += 1;
      fullWordCount += 1;
      continue;
    }
    return "";
  }
  return properCount >= 2 && fullWordCount >= 1 && !isJunkAuthor(clean) ? clean : "";
}

function isBodyProse(text: string): boolean {
  const words = text.split(/\s+/).filter(Boolean).length;
  return words >= 16 || text.length >= 110 || (words >= 5 && SENTENCE_END.test(text));
}

/** Reads a title and optional author from the opening lines of the first page. */
export function titleAndAuthorFromPage(page: BookPage | undefined): { title: string; author: string } {
  if (!page || !page.text.trim()) return { title: "", author: "" };
  const rawBlocks =
    page.blocks && page.blocks.length > 0
      ? page.blocks.map((b) => ({ kind: b.kind, level: b.kind === "heading" ? b.level : 0, text: page.text.slice(b.range[0], b.range[1]).trim() }))
      : page.text
          .split(/\n\s*\n/)
          .map((t) => ({ kind: "text" as const, level: 0, text: t.trim() }));

  const items = rawBlocks.filter((b) => b.text && !isPageNumberLine(b.text));
  let title = "";
  let titleIdx = -1;

  for (let i = 0; i < items.length && i < 4; i += 1) {
    const item = items[i];
    if (item.kind === "list" || item.kind === "table" || item.kind === "note") break;
    const firstLine = tidy(item.text.split("\n", 1)[0]);
    if (item.kind === "heading" && item.level <= 2) {
      const cand = tidy(item.text).replace(/[.:,;]$/, "");
      if (cand && !isJunkTitle(cand)) {
        title = cand;
        titleIdx = i;
        break;
      }
    }
    if (isBodyProse(item.text)) break;
    if (!item.text.includes("\n") && firstLine.length <= 100 && firstLine.split(/\s+/).length <= 14 && !EXPLICIT_BYLINE.test(firstLine) && !isJunkTitle(firstLine)) {
      title = firstLine.replace(/[.:,;]$/, "");
      titleIdx = i;
      break;
    }
  }

  let author = "";
  if (titleIdx >= 0) {
    for (let i = titleIdx + 1; i < items.length && i <= titleIdx + 3; i += 1) {
      const item = items[i];
      if (item.kind === "list" || item.kind === "table" || item.kind === "note") break;
      if (item.kind === "heading" && item.level <= 2) break;
      if (isBodyProse(item.text)) break;
      const found = authorFromLine(item.text.split("\n", 1)[0]);
      if (found) {
        author = found;
        break;
      }
    }
  }

  return { title, author };
}

export interface TitleAuthorInput {
  pageTitle?: string;
  pageAuthor?: string;
  metaTitle?: unknown;
  metaAuthor?: unknown;
  fileName?: string;
}

/**
 * Picks title and author, preferring what stands on the first page over junk PDF metadata
 * or scanner/export file names such as "Microsoft Word - final2.docx" or "scan0012".
 */
export function pickTitleAndAuthor(input: TitleAuthorInput): { title: string; author: string; fromJunk: boolean } {
  const cleanPageTitle =
    input.pageTitle && !isJunkTitle(input.pageTitle) && !isPageNumberLine(input.pageTitle)
      ? tidy(input.pageTitle)
      : "";
  const cleanMetaTitle = titleFromInfo(input.metaTitle);
  const rawFileTitle = input.fileName ? titleFromFile(input.fileName) : "";
  const fileIsJunk = !input.fileName || isJunkTitle(input.fileName) || isJunkTitle(rawFileTitle);
  const cleanFileTitle = fileIsJunk ? "" : rawFileTitle;

  let title = "";
  let fromJunk = false;
  if (cleanMetaTitle) {
    title = cleanMetaTitle;
  } else if (cleanPageTitle) {
    title = cleanPageTitle;
  } else if (cleanFileTitle) {
    title = cleanFileTitle;
  } else if (rawFileTitle) {
    title = rawFileTitle;
    fromJunk = true;
  }

  const cleanPageAuthor = input.pageAuthor && !isJunkAuthor(input.pageAuthor) ? tidy(input.pageAuthor) : "";
  const cleanMetaAuthor = authorFromInfo(input.metaAuthor);
  const author = cleanPageAuthor || cleanMetaAuthor;

  return { title, author, fromJunk };
}
