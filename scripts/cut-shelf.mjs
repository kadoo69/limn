// Cuts the shelf excerpts from Project Gutenberg plain text files, word for word.
// Usage: node scripts/cut-shelf.mjs <folder with the Gutenberg .txt files> <output folder>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Each entry is the opening words of one paragraph, in order. { h } marks a heading line.
const BOOKS = {
  "gandhi-hind-swaraj": { file: "gandhi.txt", paragraphs: [
    {"h":"CIVILIZATION"},
    "READER: Now you will have to",
    "EDITOR: It is not a question",
    "READER: Why do we not know",
    "EDITOR: The answer is very simple.",
    "READER: This seems to be very",
    "EDITOR: Let us first consider what",
    {"h":"MACHINERY"},
    "READER: When you speak of driving",
    "EDITOR: By raising this question, you",
    "But I make a mistake. How",
    "Machinery has begun to desolate Europe.",
    "The workers in the mills of",
    "READER: Are the mills, then, to",
    "EDITOR: That is difficult. It is",
    "EDITOR: Indeed, our gods even are",
    "It is not to be conceived",
    {"h":"LAWYERS"},
    "READER: You tell me that, when",
    "EDITOR: Whether you call it astonishing",
    "READER: It is easy enough to",
    "EDITOR: At one time I used",
    "The Hindus and the Mahomedans have",
    "But the greatest injury they have",
    {"h":"DOCTORS"},
    "READER: I now understand the lawyers;",
    "Doctors have almost unhinged us. Sometimes",
    "I have indulged in vice, I",
    {"h":"PASSIVE RESISTANCE"},
    "READER: According to what you say,",
    "EDITOR: Passive resistance is a method",
    "Everybody admits that sacrifice of self",
    "READER: You would then disregard laws--this",
    "EDITOR: Whether I go beyond them",
    "A man who has realised his",
    "It is a superstition and an",
    "READER: From what you say, I",
    "EDITOR: This is gross ignorance. Passive",
    "What do you think? Wherein is",
    "This, however, I will admit: that",
    "Passive resistance is an all-sided sword;",
    "Kings will always use their kingly",
    "Passive resistance cannot proceed a step",
  ] },
  "tagore-nationalism": { file: "tag-nat.txt", paragraphs: [
    "Our real problem in India is",
    "In finding the solution of our problem we",
    "Each individual has his self-love. Therefore",
    "In our early history, when the",
    "The most important fact of the",
    "I have no hesitation in saying",
    "During the evolution of the Nation",
    "If it is given at all to the",
    "In my country we have been seeking to",
    "India has never had a real",
    "The educated Indian at present is",
    "Europe has her past. Europe's strength",
    "And therefore I believe that it",
    "There are lessons which impart information",
    "Anyhow, our ideals have been evolved",
    "We must know for certain that",
    "We must recognize that it is",
    "I am not against one nation",
    "It is the aspect of a",
    "Nationalism is a great menace. It",
    "Not only in your relation with",
    "In all our physical appetites we",
    "The ideals that strive to take",
  ] },
  "emerson-self-reliance": { file: "emerson.txt", paragraphs: [
    "I read the other day some",
    "There is a time in every",
    "Trust thyself:[156] every heart vibrates to",
    "These are the voices which we",
    "Virtues are, in the popular estimate,",
    "What I must do is all",
    "For nonconformity the world whips you",
    "The other terror[181] that scares us",
    "But why should you keep your",
    "A foolish consistency is the hobgoblin",
    "I hope in these days we",
    "Our reading is mendicant and sycophantic.",
    "Another sort of false prayers are",
    "Traveling is a fool's paradise. Our",
    "Insist on yourself; never imitate.[249] Your",
    "4. As our Religion, our Education,",
    "Society never advances. It recedes as",
    "The civilized man has built a",
    "So use all that is called",
  ] },
  "thoreau-walden": { file: "thoreau.txt", paragraphs: [
    "I see young men, my townsmen,",
    "But men labor under a mistake.",
    "Most men, even in this comparatively",
    "The mass of men lead lives",
    "Most of the luxuries, and many",
    "A man who has at length",
    "As with our colleges, so with",
    "One says to me, “I wonder",
    "Such is the universal law, which",
    "Every morning was a cheerful invitation",
    "We must learn to reawaken and",
    "I went to the woods because",
    "Why should we live with such",
    "For my part, I could easily",
  ] },
  "mill-on-liberty": { file: "mill.txt", paragraphs: [
    "It is necessary to consider separately",
    "First: the opinion which it is",
    "I answer that it is assuming",
    "Strange it is, that men should",
    "But, indeed, the dictum that truth",
    "Let us now pass to the",
    "There is a class of persons",
    "If the intellect and judgment of",
    "It is illustrated in the experience",
    "I do not pretend that the",
    "We have now recognised the necessity",
    "First, if any opinion is compelled",
    "Secondly, though the silenced opinion be",
    "Thirdly, even if the received opinion",
  ] },
  "marcus-aurelius-meditations": { file: "pg15877.txt", paragraphs: [
    "Begin the morning by saying to",
    "4. Remember how long thou hast",
    "5. Every moment think steadily as",
    "14. Though thou shouldest be going",
    "15. Remember that all is opinion.",
    "17. Of human life the time",
    "3. Men seek retreats for themselves,",
    "7. Take away thy opinion, and",
    "19. He who has a vehement",
    "In the morning when thou risest",
    "3. Judge every word and deed",
    "5. Thou sayest, Men cannot admire",
    "6. One man, when he has",
    "16. Such as are thy habitual",
    "18. Nothing happens to any man",
    "19. Things themselves touch not the",
    "6. The best way of avenging",
    "21. If any man is able",
    "59. Look within. Within is the",
    "59. Men exist for the sake",
    "16. No longer talk at all",
    "4. I have often wondered how",
    "17. If it is not right,",
  ] },
  "wollstonecraft-rights-of-woman": { file: "woll.txt", paragraphs: [
    "After considering the historic page, and",
    "I am aware of an obvious",
    "My own sex, I hope, will",
    "Dismissing then those pretty feminine phrases,",
    "To account for, and excuse the",
    "If then women are not a",
    "How grossly do they insult us,",
    "Children, I grant, should be innocent;",
    "Consequently, the most perfect education, in",
    "This contempt of the understanding in",
    "As a philosopher, I read with",
    "But to view the subject in",
    "Surely there can be but one",
    "But should it be proved that",
    "Women are every where in this",
    "Let not men then in the",
    "The being who discharges the duties",
  ] },
  "seneca-shortness-of-life": { file: "seneca.txt", paragraphs: [
    "I. The greater part of mankind,",
    "II. Why do we complain of",
    "“We live a small part only",
    "But all duration is time, not",
    "III. Were all the brightest intellects",
    "VIII. I am filled with wonder",
    "IX. Can anything be mentioned which",
    "“The best of wretched mortals’ days",
    "Why do you hesitate, says he,",
    "XI. In a word, do you",
    "XV. None of these men will",
  ] },
  "bacon-essays": { file: "bacon.txt", paragraphs: [
    {"h":"Of Studies"},
    "STUDIES serve for delight, for ornament,",
    {"h":"Of Friendship"},
    "IT HAD been hard for him",
    "A principal fruit of friendship, is",
    "It is not to be forgotten,",
    "The second fruit of friendship, is",
    {"h":"Of Riches"},
    "I CANNOT call riches better than",
    {"h":"Of Anger"},
    "TO SEEK to extinguish anger utterly,",
    "For the first; there is no",
    "... animasque in vulnere ponunt.",
    "Anger is certainly a kind of",
    "For the second point; the causes",
    "To contain anger from mischief, though",
    {"h":"Of Revenge"},
    "REVENGE is a kind of wild",
  ] },
  "franklin-autobiography": { file: "franklin.txt", paragraphs: [
    "Hereby, too, I shall indulge the inclination so",
    "While I was intent on improving",
    "_\"Men should be taught as if",
    "farther recommending to us",
    "\"To speak, tho' sure, with seeming",
    "I believe I have omitted mentioning",
    "But my giving this account of",
    "I mention this industry the more",
    "This library afforded me the means",
    "We have an English proverb that",
    "In the various enumerations of the",
    "These names of virtues, with their",
    "1. Temperance.",
    "Eat not to dullness; drink not",
    "2. Silence.",
    "Speak not but what may benefit",
    "3. Order.",
    "Let all your things have their",
    "4. Resolution.",
    "Resolve to perform what you ought;",
    "5. Frugality.",
    "Make no expense but to do",
    "6. INDUSTRY.",
    "Lose no time; be always employ'd",
    "7. Sincerity.",
    "Use no hurtful deceit; think innocently",
    "8. Justice.",
    "Wrong none by doing injuries, or",
    "9. Moderation.",
    "Avoid extreams; forbear resenting injuries so",
    "10. Cleanliness.",
    "Tolerate no uncleanliness in body, cloaths,",
    "11. Tranquillity.",
    "Be not disturbed at trifles, or",
    "12. Chastity.",
    "Rarely use venery but for Health",
    "13. Humility.",
    "Imitate Jesus and Socrates.",
    "My intention being to acquire the",
    "I determined to give a week's",
    "My scheme of Order gave me",
    "In truth, I found myself incorrigible",
    "My list of virtues contain'd at",
    "I cannot boast of much success",
    "And this mode, which I at",
    "In reality, there is, perhaps, no",
  ] },
};

// These editions number their sections or paragraphs. The numbers are the editor's, so they are dropped.
const NUMBERED = new Set(["emerson-self-reliance", "marcus-aurelius-meditations", "seneca-shortness-of-life"]);
// Headings are set in capitals in the source files.
const HEADINGS = { CIVILIZATION: "Civilization", MACHINERY: "Machinery", LAWYERS: "Lawyers", DOCTORS: "Doctors", "PASSIVE RESISTANCE": "Passive Resistance" };
const TARGET_PAGES = 9;
const MAX_PAGES = 11;

const words = (s) => s.split(/\s+/).length;

function paragraphs(raw) {
  const text = raw.replace(/\r/g, "");
  const start = text.indexOf("\n", text.indexOf("*** START"));
  return text.slice(start, text.indexOf("*** END")).split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
}

function clean(id, paragraph) {
  let p = paragraph.replace(/\s?\[(?:\d+|[A-Z])\]|\{\d+\} ?/g, "").replaceAll("_", "");
  if (NUMBERED.has(id)) p = p.replace(/^(?:\d+|[IVXL]+)\. /, "");
  // George Long marks doubtful Greek with a plus sign.
  if (id === "marcus-aurelius-meditations") p = p.replaceAll("+", "");
  // The essays open in capitals, a printer's habit and not Bacon's.
  if (id === "bacon-essays") p = p.replace(/^(I CANNOT|[A-Z]{2,}(?: [A-Z]{2,})*)\b/, (w) => w[0] + w.slice(1).toLowerCase());
  return p.replace(/ {2,}/g, " ").trim();
}

function paginate(parts) {
  const target = parts.reduce((n, part) => n + words(part.text), 0) / TARGET_PAGES;
  const pages = [[]];
  let size = 0;
  for (const part of parts) {
    const page = pages.at(-1);
    const full = size >= target * (part.heading ? 0.6 : 1) || size + words(part.text) > target * 1.7;
    if (full && size > 0 && !page.at(-1).heading && pages.length < MAX_PAGES) {
      pages.push([]);
      size = 0;
    }
    pages.at(-1).push(part);
    size += words(part.text);
  }
  // A last page of a few lines reads as a mistake, so it joins the one before.
  if (pages.length > 1 && size < target * 0.4) pages.at(-2).push(...pages.pop());
  return pages.map(toPage);
}

function toPage(parts, i) {
  const text = parts.map((p) => p.text).join("\n\n");
  if (!parts.some((p) => p.heading)) return { page: i + 1, text };
  let at = 0;
  const blocks = parts.map((p) => {
    const range = [at, at + p.text.length];
    at = range[1] + 2;
    return p.heading ? { kind: "heading", range, level: 2 } : { kind: "text", range };
  });
  return { page: i + 1, text, blocks };
}

const [source, out] = process.argv.slice(2);
if (!source || !out) throw new Error("Usage: node scripts/cut-shelf.mjs <source folder> <output folder>");
mkdirSync(out, { recursive: true });
for (const [id, book] of Object.entries(BOOKS)) {
  const all = paragraphs(readFileSync(join(source, book.file), "utf8"));
  const parts = book.paragraphs.map((entry) => {
    const opening = entry.h ?? entry;
    // Headings repeat in contents lists, so the last one in the file is the heading itself.
    const at = entry.h ? all.lastIndexOf(opening) : all.findIndex((p) => p.startsWith(opening));
    if (at < 0) throw new Error(`${id}: no paragraph opens with "${opening}"`);
    const text = clean(id, all[at]);
    return entry.h ? { heading: true, text: HEADINGS[text] ?? text } : { heading: false, text };
  });
  const pages = paginate(parts);
  writeFileSync(join(out, `${id}.json`), JSON.stringify({ id, pages }, null, 2));
  console.log(id, parts.reduce((n, p) => n + words(p.text), 0), "words", pages.length, "pages", pages.map((p) => words(p.text)).join(" "));
}
