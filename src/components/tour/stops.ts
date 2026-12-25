import type { SarvamModel } from "../By";
import type { Spot } from "./asked";

/** One thing worth knowing about a place. at: the control itself, and the first of these that is on the page is meant. */
export interface Stop { at: string[]; en: string; hi?: string; /** The model that does it, and the verb for that. */ by?: { model: SarvamModel; did: string } }
export interface Tour { stops: Stop[]; /** At the end, one quiet offer. */ next?: { spot: Spot; path: string; en: string; hi?: string } }

const at = (name: string) => `[data-tour="${name}"]`;

const withFriend: Stop = { at: [at("with")], en: "Read it with a friend, and leave each other notes on the page.", hi: "किसी दोस्त के साथ पढ़ें, और पन्ने पर एक-दूसरे के लिए पर्चियाँ छोड़ें।" };
const sentence: Stop = { at: ["[data-sentence]"], en: "Press any sentence to mark it, or to put a note beside it.", hi: "किसी भी वाक्य को दबाएँ, उस पर निशान लगाएँ या पर्ची रखें।" };
const word: Stop = { at: ["dfn[data-word]"], en: "A dotted line means an unusual word. Press it for the meaning.", hi: "बिंदुओं वाली रेखा कठिन शब्द के नीचे है। दबाएँ, अर्थ दिखेगा।" };
const look: Stop = { at: [at("look")], en: "Make the words larger here, or read by lamplight in the evening.", hi: "यहाँ अक्षर बड़े करें, या शाम को दीये की रोशनी में पढ़ें।" };

/** Every place and its stops, in the order they are shown. A new stop is one line here. What is not on the page is left out. */
export const TOURS: Record<Spot, Tour> = {
  home: {
    stops: [
      { at: [at("ask")], en: "Say something you believe. A real author answers you in their own words.", by: { model: "prism", did: "Matched" } },
      { at: ['[data-last="go"]'], en: "Press this to go on from the line where you stopped." },
      { at: ['#shelf a[href^="/read/"]'], en: "Press any book to take it off the shelf and open it." },
      { at: [at("places")], en: "Stories, your palace and this tour are always up here." },
      { at: [at("menu")], en: "Stories, your palace and this tour are always in this menu." },
    ],
    next: { spot: "book", path: "/read/seneca-shortness-of-life", en: "Look inside a book next" },
  },
  book: {
    stops: [
      { at: [at("read")], en: "This opens the book, and next time it opens where you stopped.", hi: "इससे किताब खुलती है। अगली बार वहीं खुलेगी जहाँ आप रुके थे।" },
      { at: [at("part")], en: "The book in short parts. Press one to read just that.", hi: "किताब छोटे भागों में है। जो भाग पढ़ना हो, उसे दबाएँ।" },
      { at: [at("know")], en: "Say what you know already. The book shows you what is new.", hi: "जो पहले से जानते हैं, वह बताएँ। किताब दिखाएगी कि नया क्या है।", by: { model: "prism", did: "Weighed" } },
      { at: [at("leaf")], en: "Every leaf is one idea. Press it for the author’s own line.", hi: "हर पत्ता एक विचार है। दबाएँ और लेखक की अपनी पंक्ति देखें।" },
      withFriend,
    ],
    next: { spot: "together", path: "/together", en: "See how reading together works", hi: "देखें कि साथ पढ़ना कैसा होता है" },
  },
  page: {
    stops: [
      { at: [at("listen")], en: "Press this to have the book read aloud to you.", hi: "इसे दबाएँ, और किताब आपको पढ़कर सुनाई जाएगी।", by: { model: "bulbul", did: "Read" } },
      sentence, word,
      look,
      { at: [at("contents")], en: "This takes you back to the parts. Your place is kept.", hi: "यहाँ से सभी भागों पर लौटें। आपकी जगह बनी रहेगी।" },
    ],
  },
  story: {
    stops: [
      { at: [at("read")], en: "This opens the story, and next time it opens where you stopped.", hi: "इससे कहानी खुलती है। अगली बार वहीं खुलेगी जहाँ आप रुके थे।" },
      { at: [at("part")], en: "The story in parts. Nothing that happens later is given away.", hi: "कहानी के सभी भाग। आगे क्या होगा, यह यहाँ नहीं बताया जाता।" },
      { at: [at("who")], en: "Everybody you have met so far, in case a name slips away.", hi: "अब तक मिले सभी लोग, ताकि कोई नाम भूलें तो यहाँ मिल जाए।" },
      withFriend,
    ],
  },
  storyPage: {
    stops: [
      { at: [at("so-far")], en: "Lost the thread? This tells you the story up to here.", hi: "कुछ छूट गया? यहाँ अब तक की कहानी मिल जाएगी।" },
      { at: [at("listen")], en: "Press this to have the story read aloud to you.", hi: "इसे दबाएँ, और कहानी आपको पढ़कर सुनाई जाएगी।", by: { model: "bulbul", did: "Read" } },
      sentence, word,
      look,
    ],
  },
  together: {
    stops: [
      { at: [at("pick")], en: "First choose the book you would like to read together." },
      { at: [`${at("send")} form`], en: "Then write your first name, and you get a link to send." },
      { at: [at("link")], en: "Send your friend this link. It opens the same book for them." },
      { at: [at("try")], en: "Nobody beside you yet? Try it with an example friend." },
    ],
    next: { spot: "palace", path: "/palace", en: "Look at the palace next" },
  },
  palace: {
    stops: [
      { at: ['[data-tour="about"][aria-expanded="false"]'], en: "New to this? Read what a memory palace is, in a few words." },
      { at: ['[data-book="seneca-shortness-of-life"]', "[data-book]"], en: "Every house is a book. Press one to go in." },
      { at: ['[data-room]:not([aria-disabled="true"])', "[data-room]"], en: "Each window is an idea, or a scene. Press one to look." },
      { at: [at("walk")], en: "Go from window to window, and find out what has stayed." },
      { at: [at("friends")], en: "A friend can join you here, with a lamp of their own." },
      { at: [at("pages")], en: "This takes you back to the pages of the book." },
      { at: [`${at("next")} .press`], en: "The next thing to do is always down here." },
      { at: [`${at("next")} a[href="/palace/example"]`], en: "This shows you a palace with its windows lit." },
    ],
  },
};

export const SAYS = {
  en: { name: "A look around", next: "Next", back: "Back", done: "Done", close: "Close", count: (n: number, all: number) => `${n} of ${all}` },
  hi: { name: "एक नज़र", next: "आगे", back: "पीछे", done: "हो गया", close: "बंद करें", count: (n: number, all: number) => `${all} में से ${n}` },
};

/** Whether the reader could press it now. A control further down the page counts, and one behind an open slip does not. */
export function isThere(el: Element): boolean {
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && !el.matches(":disabled") && el.closest("[inert]") === null && getComputedStyle(el).visibility !== "hidden";
}

/** The stops that can be shown on this page now, in order. */
export function present(stops: Stop[], find: (selector: string) => Element | null): Stop[] {
  return stops.filter((stop) => stop.at.some((selector) => find(selector) !== null));
}
/** Of many alike, the first that can be seen now, so that the page moves as little as it can. */
export function findOnPage(selector: string): Element | null {
  const there = [...document.querySelectorAll(selector)].filter(isThere);
  const seen = (el: Element) => { const { top, bottom } = el.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; };
  return there.find(seen) ?? there[0] ?? null;
}
export function controlOf(stop: Stop): Element | null {
  for (const selector of stop.at) {
    const el = findOnPage(selector);
    if (el) return el;
  }
  return null;
}
