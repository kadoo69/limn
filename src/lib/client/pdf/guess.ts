import type { Lang } from "@/lib/types";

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

/** The language of some text, by its letters, or null when there is too little to tell. */
export function guessLanguage(text: string): Lang | null {
  const counts = SCRIPTS.map(([lang, letters]) => ({ lang, n: text.match(letters)?.length ?? 0 }));
  const best = counts.reduce((a, b) => (b.n > a.n ? b : a));
  if (best.n < 40) return null;
  if (best.lang === "hi-IN" && (text.match(MARATHI)?.length ?? 0) > (text.match(HINDI)?.length ?? 0)) return "mr-IN";
  return best.lang;
}

const tidy = (s: string) => s.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, 140);

/** A file name as a person would write it. */
export function titleFromFile(name: string): string {
  const plain = tidy(name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/\s*\(\d+\)$/, "").replace(/[_+]+|(?<=\w)-(?=\w)/g, " "));
  return plain ? plain[0].toUpperCase() + plain.slice(1) : "";
}

/** The title inside a PDF is often left over from the program that made it. */
export function titleFromInfo(title: unknown): string {
  if (typeof title !== "string") return "";
  const plain = tidy(title);
  const leftover = plain.length < 4 || /^(about:|https?:|file:|microsoft|untitled|document\d*$|slide \d|print|scan)|\.(docx?|pdf|indd|tex|dvi|qxd|pptx?|rtf|html?)$/i.test(plain);
  return leftover ? "" : plain;
}

export const titleFromHeading = tidy;

/** Pasted text often opens with its own title. */
export function titleFromText(text: string): string {
  const first = tidy(text.trimStart().split("\n", 1)[0].replace(/^#+\s*/, ""));
  if (first.length <= 80) return first.replace(/[.:,;]$/, "");
  return first.split(" ").slice(0, 6).join(" ");
}
