import type { BookGraph, ConceptNode } from "@/lib/types";
import { nodeById } from "./levels";
import { blocksOfNode, type LaidBlock } from "./pageLayout";
import type { Part } from "./sittings";

/** A guess the reader makes before the line. says: one plain sentence. holds: whether the author's own line bears it out. */
export interface Guess {
  nodeId: string;
  says: string;
  holds: boolean;
  /** What the line says, in a few plain words. Null for a chapter the reader added, where nobody has written one. */
  because: string | null;
}

/** Where the note goes: the block it stands before, and the sentence the author's line starts in. */
export interface PlacedGuess extends Guess { block: string; at: string; page: number }

const yes = (nodeId: string, says: string, because: string): Guess => ({ nodeId, says, holds: true, because });
const no = (nodeId: string, says: string, because: string): Guess => ({ nodeId, says, holds: false, because });

/**
 * Written by hand and checked against each node's verbatimPassage: a sentence that holds says no more than the
 * passage does, and one that does not is answered by it. The words are Limn's. The author's are only on the page.
 */
export const GUESSES: Record<string, { who: string; notes: Guess[] }> = {
  "adam-smith-division-of-labour": {
    who: "Smith",
    notes: [
      yes("output", "Ten people can make 48,000 pins in one day.", "Even more than that, when each has one small job."),
      no("dexterity", "Changing jobs often is what makes a worker quick.", "One simple job, all your life, makes the hand quick."),
      yes("worker-invents", "A boy improved a machine so he could go and play.", "He tied on a string, and the valve worked itself."),
      no("self-interest", "The baker feeds you because he is kind.", "He does it for his own good, and so do the others."),
      yes("talent-effect", "Your job shapes your talent more than talent picks your job.", "Talent is more often the effect than the cause."),
      yes("market-extent", "The bigger the market, the further work can be split.", "The size of the market sets the limit."),
    ],
  },
  "bacon-essays": {
    who: "Bacon",
    notes: [
      no("some-books-chewed", "Every book should be read slowly, to the last page.", "Some are only for tasting. A few are to be chewed."),
      yes("talking-clears-thought", "An hour of talk beats a whole day of thinking alone.", "It makes you wiser than you were by yourself."),
      yes("scorners-of-money", "People who scorn money often just gave up on it.", "They scorn what they no longer hope to get."),
      no("limit-not-erase", "You can train yourself to never feel angry.", "He calls that an empty boast."),
      yes("forgiving-is-higher", "Letting a wrong go puts you above your enemy.", "Revenge only makes the two of you even."),
    ],
  },
  "emerson-self-reliance": {
    who: "Emerson",
    notes: [
      no("imitation-is-suicide", "The surest way up is to copy someone great.", "To copy, he says, is to put an end to yourself."),
      yes("conformity-against-self", "Society is quietly plotting against every one of us.", "Everywhere, and against every member."),
      yes("others-do-not-decide", "What people think of you is not your concern.", "What you must do is all that concerns you."),
      no("travel-cannot-escape", "A trip far away leaves your troubles behind.", "The giant inside you comes along."),
      yes("tools-weaken-us", "Building the coach cost us the use of our feet.", "We gained the ride and lost the walk."),
    ],
  },
  "franklin-autobiography": {
    who: "Franklin",
    notes: [
      no("speak-with-diffidence", "Sounding completely sure is how you win people over.", "It makes them argue, and stop listening."),
      yes("reason-serves-appetite", "We can find a reason for anything we want to do.", "That is the handy side of being reasonable."),
      no("industry-earns-credit", "It was luck that first earned Franklin a good name.", "His neighbours could see how hard he worked."),
      yes("luxury-creeps-in", "Luxury creeps into a home, even against its principles.", "It gets in, and then it grows."),
      no("one-habit-first", "To change your life, change everything at once.", "He fixed his mind on one thing at a time."),
      yes("pride-hides-everywhere", "Pride may be the hardest feeling of all to beat.", "Perhaps no other is so hard to hold down."),
    ],
  },
  "gandhi-hind-swaraj": {
    who: "Gandhi",
    notes: [
      no("defenders-in-a-dream", "You can tell when you are inside a dream.", "You believe in it until something wakes you."),
      yes("slaves-to-temptation", "People were once enslaved by force. Now money does it.", "Money, and the luxuries it can buy."),
      yes("machinery-impoverishes", "Gandhi called machinery a great sin.", "To him it was the chief sign of modern life."),
      no("lawyers-feed-quarrels", "A lawyer’s work brings quarrels to an end.", "As a rule, he says, it pushes them on."),
      no("unjust-laws", "People have always obeyed every law, good or bad.", "He says that is a new idea, unknown in the past."),
      yes("majority-can-be-wrong", "Every reform starts with the few, not the many.", "The few begin it, against the many."),
    ],
  },
  "marcus-aurelius-meditations": {
    who: "Aurelius",
    notes: [
      yes("difficult-people-ahead", "Start each day expecting to meet difficult people.", "They do not know good from evil, he says."),
      no("only-the-present", "Death takes away your whole past and future.", "The present is all that anyone can lose."),
      yes("thoughts-dye-the-mind", "What you think every day slowly colours your mind.", "The soul takes the dye of its thoughts."),
      no("revenge-by-difference", "The best revenge is to do the same back.", "The best revenge is not to become like them."),
    ],
  },
  "mill-on-liberty": {
    who: "Mill",
    notes: [
      yes("assuming-you-cannot-err", "Silencing someone means you think you cannot be wrong.", "Every silencing takes that for granted."),
      no("truth-can-be-crushed", "The truth always wins in the end.", "He calls that a pleasant falsehood."),
      yes("only-your-side", "If you only know your side, you barely know it.", "You know little even of that."),
      no("dead-beliefs", "A belief everyone shares stays alive and strong.", "Little by little, only the words are left."),
      no("silencing-half", "Loud argument is the worst danger to the truth.", "Worse is when half of it is quietly put away."),
      yes("errors-contain-truth", "A wrong opinion often holds a piece of the truth.", "That is very common, he says."),
    ],
  },
  "premchand-sahitya-ka-uddeshya": {
    who: "प्रेमचंद",
    notes: [
      no("bhasha-sadhan", "सुंदर भाषा ही साहित्य की मंज़िल है।", "भाषा रास्ता है, मंज़िल नहीं।"),
      yes("kaal-pratibimb", "साहित्य अपने समय का आईना होता है।", "जो लोगों के दिल में है, वही उसमें झलकता है।"),
      yes("neeti-bhaav", "नीति और साहित्य एक ही मंज़िल की ओर जाते हैं।", "फ़र्क़ सिर्फ़ कहने के ढंग में है।"),
      no("vakalat", "लेखक को किसी का पक्ष नहीं लेना चाहिए।", "दलित और पीड़ित की वकालत उसका फ़र्ज़ है।"),
      yes("kamzori-prem", "हमारी कमज़ोरियाँ प्रेम की कमी से पैदा होती हैं।", "प्रेम आत्मा का भोजन है।"),
      yes("kasauti", "सुंदरता को परखने का हमारा पैमाना बदलना चाहिए।", "अब तक वह अमीरी के ढंग का था।"),
      no("jagaye", "अच्छा साहित्य मन को चैन से सुला देता है।", "वह बेचैन करता है, सुलाता नहीं।"),
    ],
  },
  "seneca-shortness-of-life": {
    who: "Seneca",
    notes: [
      no("we-waste-it", "The life we are given is simply too short.", "It is not given short. We make it short."),
      yes("busy-for-others", "We all waste our time on somebody else.", "Every one of us does, he says."),
      yes("guarding-money-not-time", "We guard our money better than our time.", "With time, we give it away freely."),
      no("waiting-loses-today", "Good things come to those who wait.", "Nothing stands in the way of living more."),
      yes("books-lengthen-life", "A great writer can add his time to yours.", "And not one of them will waste it."),
    ],
  },
  "tagore-nationalism": {
    who: "Tagore",
    notes: [
      no("history-of-man", "Every country has a history all its own.", "They are only chapters of one larger history."),
      yes("humanity-above-country", "Humanity matters more than any country.", "He would fight a lesson that says otherwise."),
      no("borrowed-history-crushes", "Copying other countries is the fastest way forward.", "What does not belong to your life crushes it."),
      yes("nationalism-as-menace", "Tagore thought nationalism was a great menace.", "He saw it at the bottom of India’s troubles."),
      no("greed-never-finishes", "Sooner or later, the greedy have enough.", "Greed never comes to an end."),
    ],
  },
  "thoreau-walden": {
    who: "Thoreau",
    notes: [
      yes("possessions-enslave", "A farm is easier to get than to get rid of.", "So are houses, barns and cattle."),
      no("quiet-desperation", "Most people are quietly happy with their lives.", "What he saw was quiet desperation."),
      no("haste-without-content", "Faster messages give us better things to say.", "Maine and Texas may have nothing to tell each other."),
      yes("earning-to-live-later", "We spend our best years to enjoy our worst ones.", "The best part goes to earning money."),
      no("morning-is-wakefulness", "Morning is when the sun comes up.", "It is whenever you are awake."),
      yes("news-is-not-needed", "Thoreau never read anything memorable in a newspaper.", "He was sure of it."),
    ],
  },
  "william-james-habit": {
    who: "James",
    notes: [
      yes("nerve-paths", "Doing a thing once makes the second time easier.", "The current has already been down that path."),
      yes("simplifies", "Habit makes a movement simpler and less tiring.", "More accurate, too."),
      no("free-mind", "A habit keeps your whole mind busy.", "Habit sets most of the mind free."),
      yes("set-early", "By thirty, most of us have stopped changing.", "Character has set by then, like plaster."),
      no("no-exception", "Missing one day costs you just one day.", "One slip undoes many turns of the string."),
      yes("wasted-feeling", "A fine feeling you never act on does you harm.", "It gets in the way of the next one."),
    ],
  },
  "wollstonecraft-rights-of-woman": {
    who: "Wollstonecraft",
    notes: [
      yes("neglected-education", "Neglected schooling is a great source of misery.", "She calls it the grand source."),
      no("weakness-is-no-virtue", "Calling a grown woman innocent is a compliment.", "It is only a polite word for weak."),
      no("reason-makes-virtue", "A child who simply obeys the rules is already good.", "It is no virtue until your own reason finds it."),
      yes("one-rule-of-right", "Right and wrong are the same for everyone.", "There can be only one rule of right."),
      no("custom-proves-nothing", "It has always been so, so it must be right.", "She calls that false reasoning."),
      yes("independence-through-duty", "A woman’s first duty is to herself.", "As someone who can reason."),
    ],
  },
};

/** More than this in one part would be a quiz. */
const A_PART = 1;
/** A belief longer than this is an explanation, not something to guess at. */
const SHORT = 88;

const WORDS = (text: string) => text.trim().split(/\s+/);

/** The sentence a passage begins in, as the page numbers them. */
function sentenceAt(block: LaidBlock, passage: string): string | null {
  const loose = new RegExp(WORDS(passage).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"));
  for (const { key, sentences } of block.rows.flat()) {
    const at = loose.exec(sentences.join(""))?.index;
    if (at === undefined) continue;
    let end = 0;
    const nth = sentences.findIndex((s) => (end += s.length) > at);
    return `${key}/${Math.max(0, nth)}`;
  }
  return null;
}

function place(book: BookGraph, blocks: LaidBlock[], guess: Guess): PlacedGuess | null {
  const node = nodeById(book, guess.nodeId);
  const at = node && blocksOfNode(book, blocks, node);
  if (!node || !at) return null;
  const block = blocks[at[0]];
  return { ...guess, block: block.key, at: sentenceAt(block, node.verbatimPassage) ?? `${block.rows[0][0].key}/0`, page: block.page };
}

/** A chapter the reader added has no notes written for it, so a short belief that its author corrects stands in. */
const beliefOf = ({ id, commonMisconception: says }: ConceptNode): Guess[] =>
  says.trim() && says.length <= SHORT ? [{ nodeId: id, says: says.trim(), holds: false, because: null }] : [];

/** The guesses of one part, in the order of the page. Never two before the same paragraph. */
export function guessesIn(book: BookGraph, part: Part): PlacedGuess[] {
  const written = GUESSES[book.id]?.notes ?? (book.sourceType === "sample" ? [] : book.nodes.flatMap(beliefOf));
  const order = (g: PlacedGuess) => part.blocks.findIndex((b) => b.key === g.block);
  const placed = written.flatMap((g) => place(book, part.blocks, g) ?? []).sort((a, b) => order(a) - order(b));
  return placed.filter((g, i) => placed.findIndex((other) => other.block === g.block) === i).slice(0, A_PART);
}

/** Who the reader is guessing against. Null when nobody knows who wrote it. */
export const writerOf = (book: BookGraph): string | null => GUESSES[book.id]?.who ?? book.author ?? null;
