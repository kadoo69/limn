import { animate } from "motion";
import { copyWords } from "./pageCopy";
import { TURN } from "./springs";
import { turnOf } from "./taken";

/**
 * There is one book. Between screens this stands in for it: the open page folds shut and shrinks into the
 * book on the next screen, or that book comes forward and opens into the page. It is a copy of the very book that is
 * seen, so its title and its drawing never leave the screen. It never holds the reader up.
 */
const OPEN = -178;
/** The eye stands this far from a book, for each hundredth of its width. The same as in Volume.module.css. */
const EYE = 980;
const FORWARD = { duration: 880, easing: "cubic-bezier(0.32, 0.06, 0.16, 1)", fill: "both" } as const;
const HOME = { duration: 860, delay: 170, easing: "cubic-bezier(0.5, 0.04, 0.18, 1)", fill: "both" } as const;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Other pages of the app stay in the document, hidden, so only what is really on the screen counts. */
const onScreen = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.getClientRects().length > 0) ?? null;
const pageNow = () => onScreen("[data-page]");
const bookNow = () => onScreen("[data-book]");

/** The book lies shut on this screen, so a page opens out of it. */
export const isShut = () => bookNow() !== null;

/** A page is still turning or opening, so its boxes on the screen are not where they will rest. */
export const isFlying = () => flying !== null;

let flying: (() => void) | null = null;

/** A shut book taken from the screen: a copy of it, and how the real one stands. */
interface Shut {
  copy: HTMLElement;
  /** The cover, which turns on its left edge, and what lies between it and the spine. */
  board: HTMLElement;
  sides: HTMLElement[];
  /** The foot of the spine, the size of the cover, how far it leans and is turned, and how thick the book is. */
  x: number;
  y: number;
  width: number;
  height: number;
  lean: number;
  turned: number;
  thick: number;
  /** Lays the copy out so many times larger, so it is still sharp when it fills the window. */
  enlarge: (times: number) => void;
}

const div = (className: string) => Object.assign(document.createElement("div"), { className });

function shut(cloth: string): Shut | null {
  const book = bookNow();
  if (!book) return null;
  const turn = book.querySelector<HTMLElement>("[data-turn]");
  const volume = turn?.parentElement;
  if (!turn || !volume) {
    const box = book.getBoundingClientRect();
    const [width, height] = [book.offsetWidth, book.offsetHeight];
    if (!box.width || !width) return null;
    const printed = book.matches(".closed-book");
    const board = printed ? (book.cloneNode(true) as HTMLElement) : div("flight-cloth");
    // The copy hangs in another place, so what the stylesheet gave the book where it lies is set on it by hand.
    if (printed) {
      const { padding, textAlign } = getComputedStyle(book);
      Object.assign(board.style, { padding, textAlign });
      const own = [...book.querySelectorAll("b, small")].map((el) => getComputedStyle(el).fontSize);
      board.querySelectorAll<HTMLElement>("b, small").forEach((el, i) => (el.style.fontSize = own[i]));
    }
    // It may lean. The box around it keeps its middle, and from there the foot of its spine is found.
    const { a, b } = new DOMMatrixReadOnly(getComputedStyle(book).transform);
    const lean = Math.atan2(b, a);
    const x = box.left + box.width / 2 - (width / 2) * Math.cos(lean) - (height / 2) * Math.sin(lean);
    const y = box.top + box.height / 2 - (width / 2) * Math.sin(lean) + (height / 2) * Math.cos(lean);
    board.removeAttribute("data-book");
    board.classList.add("flight-board");
    if (!printed) board.style.setProperty("--cloth", cloth);
    return { copy: board, board, sides: [], x, y, width, height, lean: (lean * 180) / Math.PI, turned: 0, thick: 0, enlarge: (times) => void (board.style.zoom = String(times)) };
  }
  // It may still be turning to the reader. It is taken from where it comes to rest, or from where it is now.
  const at = volume.getBoundingClientRect();
  const width = turn.offsetWidth;
  if (!at.width || !width) return null;
  const copy = book.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-book");
  copy.classList.add("flight-volume");
  copy.querySelector("[data-ground]")?.remove();
  copy.querySelector("[data-behind]")?.remove();
  const board = copy.querySelector<HTMLElement>("[data-cover]");
  if (!board) return null;
  board.classList.add("flight-board");
  const sides = [...copy.querySelectorAll<HTMLElement>("[data-turn] > :not([data-cover])")];
  return { copy, board, sides, x: at.left + turn.offsetLeft, y: at.bottom, width, height: volume.offsetHeight, lean: 0, turned: turnOf(turn), thick: volume.offsetWidth, enlarge: (times) => copy.style.setProperty("--book-height", `${width * 1.5 * times}px`) };
}

interface Flight { shell: HTMLElement; land: () => void; go: (to: "page" | "book", book: Shut) => Moving }
/** The cover on its way. */
interface Moving {
  /** Lays the paper under the cover, where the cover is by now. at: where the paper really lies, if it was only guessed before. */
  lay: (sheet: HTMLElement, at?: DOMRect) => void;
  /** Turns the board. An opening cover waits for this, so it never opens on nothing. */
  turn: () => void;
  /** Counts from this frame on. Left alone the clock starts only once the page has been drawn, and then the cover would go back to where it was. */
  start: () => void;
  done: () => Promise<unknown>;
}

/** The part of the open page that is in the window. */
function seenOf(page: HTMLElement): DOMRect {
  const { left, top, width, bottom } = page.getBoundingClientRect();
  const from = Math.max(0, top);
  return new DOMRect(left, from, width, Math.max(120, Math.min(window.innerHeight, bottom) - from));
}

/** page: where the open page is seen. */
function flight(page: DOMRect): Flight {
  flying?.();
  const shell = div("flight booked");
  shell.setAttribute("aria-hidden", "true");
  shell.inert = true;
  // Everything turns about the foot of the spine, which is this corner.
  shell.style.cssText = `left:${page.left}px;top:${page.bottom}px`;
  onScreen(".reader")?.append(shell);
  document.documentElement.setAttribute("data-book-out", "");
  const land = () => {
    shell.remove();
    if (flying !== land) return;
    flying = null;
    document.documentElement.removeAttribute("data-book-out");
  };
  flying = land;
  const go = (to: "page" | "book", book: Shut) => {
    const { width, height, thick } = book;
    const eye = (EYE * (thick ? width : 232)) / 100;
    // On one page the text begins under the title, so the cover, which keeps its shape, is taller than the text.
    const tallOf = (at: DOMRect) => (window.innerWidth > 1040 ? at.height : Math.max(at.height, (at.width / width) * height));
    const times = Math.max(1, Math.min(6, Math.max(page.width / width, tallOf(page) / height)));
    book.enlarge(times);
    const cover = div("flight-cover");
    cover.style.cssText = `width:${width * times}px;height:${height * times}px`;
    cover.append(book.copy);
    shell.append(cover);
    // Everything is placed from the corner the flight was given, also when the page turns out to lie a little elsewhere.
    const from = (at: DOMRect, sx: number, sy: number) => `translate(${book.x - at.left}px, ${book.y - at.bottom}px) perspective(${eye}px) rotateZ(${book.lean}deg) rotateY(${book.turned}deg) scale3d(${sx}, ${sy}, ${1 / times})`;
    const here = (at: DOMRect, sx: number, sy: number) => `translate(${at.left - page.left}px, ${at.bottom - page.bottom}px) perspective(${eye}px) rotateZ(0deg) rotateY(0deg) scale3d(${sx}, ${sy}, ${1 / times})`;
    const lies = (angle: number) => `translateZ(${(thick / 2) * times}px) rotateY(${angle}deg)`;
    const opens = to === "page";
    const way = (atBook: Keyframe, atPage: Keyframe) => (opens ? [atBook, atPage] : [atPage, atBook]);
    const how = opens ? FORWARD : HOME;
    const over = (at: DOMRect) => way({ transform: from(page, 1 / times, 1 / times) }, { transform: here(at, at.width / width / times, tallOf(at) / height / times) });
    const forward = cover.animate(over(page), how);
    const moving = [forward];
    const same = (at: DOMRect) => at === page || (["left", "bottom", "width", "height"] as const).every((side) => Math.abs(at[side] - page[side]) < 0.5);
    return {
      start: () => void (forward.startTime = document.timeline.currentTime),
      lay(sheet: HTMLElement, at = page) {
        if (!same(at)) (forward.effect as KeyframeEffect).setKeyframes(over(at));
        const own = sheet.animate(way({ transform: from(at, width / at.width, height / at.height) }, { transform: `translate(0px, 0px) perspective(${eye}px) rotateZ(0deg) rotateY(0deg) scale3d(1, 1, ${1 / times})` }), how);
        if (forward.startTime !== null) own.startTime = forward.startTime;
        moving.push(own);
      },
      turn() {
        const gone = Number(forward.currentTime ?? 0);
        moving.push(book.board.animate(way({ transform: lies(0) }, { transform: lies(OPEN) }), { duration: opens ? 800 : 640, delay: opens ? Math.max(0, 110 - gone) : 0, easing: "cubic-bezier(0.45, 0.05, 0.25, 1)", fill: "both" }));
        // The spine has no width on an open page, so it goes as the cover lifts and is back before it lies down.
        for (const side of book.sides) side.animate(way({ opacity: 1 }, { opacity: 0 }), { duration: 220, delay: opens ? Math.max(60, 170 - gone) : 380, fill: "both" });
      },
      done: () => Promise.all(moving.map((one) => one.finished)).catch(() => {}),
    };
  };
  return { shell, land, go };
}

/** The paper of the doorstep comes up as the book is shut, and sinks as it is opened, so the place is never bare and never cut. */
const doorstep = () => onScreen("[data-doorstep]");
const SINK = { duration: 440, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)", fill: "both" } as const;
const RISE = { duration: 780, delay: 140, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" } as const;

/** What can be seen of the doorstep, without the book that stands on it. */
function doorstepNow(): { around: HTMLElement; copy: HTMLElement } | null {
  const paper = doorstep();
  if (!paper?.parentElement) return null;
  const { left, top, width } = paper.getBoundingClientRect();
  const copy = paper.cloneNode(false) as HTMLElement;
  copy.removeAttribute("data-doorstep");
  for (const part of paper.children) if (part.getBoundingClientRect().top < window.innerHeight && part.getBoundingClientRect().bottom > 0) copy.append(part.cloneNode(true));
  copy.querySelector("[data-book]")?.remove();
  copy.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${width}px;height:${window.innerHeight - top + 40}px;margin:0;overflow:visible;pointer-events:none`;
  // Its measures come from what it lies in.
  const around = paper.parentElement.cloneNode(false) as HTMLElement;
  around.style.display = "contents";
  around.inert = true;
  around.setAttribute("aria-hidden", "true");
  around.append(copy);
  return { around, copy };
}

/** The boards and the left page, as they lie under the page that is folding shut. */
function boardsNow(corner: DOMRect): HTMLElement | null {
  const boards = onScreen(".open-book");
  if (!boards) return null;
  const box = boards.getBoundingClientRect();
  const [top, bottom] = [Math.max(-30, box.top), Math.min(window.innerHeight + 30, box.bottom)];
  const seen = new DOMRect(box.left, top, box.width, bottom - top);
  const copy = laid(boards, new DOMRect(corner.left, corner.bottom), false, seen);
  copy.style.height = `${seen.height}px`;
  const column = boards.querySelector(".facing");
  const left = column && leftOf(column, seen);
  if (left) copy.append(left);
  return copy;
}

/** A shut book has just set off, and its page is being drawn for the first time. */
export const setsOff = () => document.documentElement.hasAttribute("data-book-opening");

/** Call before the screen changes. The open page, if there is one, folds shut with its words in it. */
export async function closeOver(cloth: string): Promise<void> {
  const open = pageNow();
  if (!open || still()) return;
  const page = seenOf(open);
  const words = copyWords(open);
  const sheet = div("flight-sheet");
  sheet.style.cssText = `width:${page.width}px;height:${page.height}px`;
  if (words) {
    words.style.left = `${-page.left}px`;
    words.style.top = `${-page.top}px`;
    sheet.append(words);
  }
  const boards = boardsNow(page);
  const { shell, land, go } = flight(page);
  // On two pages the boards lie under the sheet. On one, what stands over its first lines lies on it.
  shell.append(...(boards ? (window.innerWidth > 1040 ? [boards, sheet] : [sheet, boards]) : [sheet]));
  boards?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 40, fill: "both", easing: "ease-in-out" });
  let book: Shut | null = null;
  for (let tries = 0; tries < 10 && !book; tries++) {
    await nextFrame();
    // It lands on a book that has come to rest.
    for (const turning of bookNow()?.getAnimations({ subtree: true }) ?? []) if (turning.effect?.getComputedTiming().endTime !== Infinity) turning.finish();
    book = shut(cloth);
  }
  const paper = doorstep();
  if (paper) paper.animate([{ transform: `translateY(${window.innerHeight - paper.getBoundingClientRect().top + 30}px)` }, { transform: "none" }], RISE);
  if (book) {
    const home = go("book", book);
    home.lay(sheet);
    home.turn();
    await home.done();
  }
  land();
}

let foreseen: { for: string; page: DOMRect } | null = null;

/** Where the open page is going to lie, asked of the stylesheet with an empty one. How far down it begins on a narrow screen is only guessed. Asked while nothing else happens, so a press does not have to wait for it. */
export function whereItWillLie(): DOMRect {
  const reader = onScreen(".reader");
  const now = [window.innerWidth, window.innerHeight, reader?.dataset.textSize].join();
  if (foreseen?.for === now) return foreseen.page;
  const probe = div("reader");
  Object.assign(probe.dataset, { phase: "reading", textSize: reader?.dataset.textSize });
  probe.style.cssText = "position:absolute;top:0;left:0;right:0;min-height:0;height:0;overflow:hidden;visibility:hidden";
  probe.innerHTML = '<div class="desk"><div class="open-book"><header class="facing"><div class="facing-hole"></div></header><article class="page"></article></div></div>';
  document.body.append(probe);
  const { left, top, width } = probe.querySelector(".page")!.getBoundingClientRect();
  const under = probe.getBoundingClientRect().top;
  probe.remove();
  const from = Math.min(top - under + (onScreen(".bar")?.offsetHeight ?? 0), window.innerHeight - 120);
  foreseen = { for: now, page: new DOMRect(left, from, width, window.innerHeight - from) };
  return foreseen.page;
}

/**
 * Call before the screen changes. The closed book on it comes forward and opens, and the page inside it is the real one, with its words already printed.
 * draw: changes the screen. It is called two frames later, when the book is already on its way, and the cover stays shut until the page lies under it.
 * Without it the screen changes at once.
 */
export async function openFrom(cloth: string, draw?: () => void): Promise<void> {
  const book = still() ? null : shut(cloth);
  if (!book) return draw?.();
  const html = document.documentElement;
  const early = draw ? flight(whereItWillLie()) : null;
  const ahead = early?.go("page", book);
  if (draw) await nextFrame();
  ahead?.start();
  const paper = doorstepNow();
  if (draw) {
    // The pressed control goes with its screen. Left in focus, it would have the whole page measured in the middle of the drawing.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await nextFrame();
  }
  // Told first, while nothing on the screen has changed yet. React draws right after this function lets go.
  draw?.();
  html.setAttribute("data-book-opening", "");
  if (paper) {
    const { around, copy } = paper;
    // In front of the place and behind the book.
    onScreen("main")?.before(around);
    void copy.animate([{ transform: "none" }, { transform: `translateY(${window.innerHeight - parseFloat(copy.style.top) + 30}px)` }], SINK).finished.catch(() => {}).then(() => around.remove());
  }
  let page: HTMLElement | null = null;
  for (let tries = 0; tries < 10 && !page; tries++) {
    // What was just drawn is there before this frame is shown.
    await (draw && tries === 0 ? Promise.resolve() : nextFrame());
    page = pageNow();
  }
  const box = page?.getBoundingClientRect();
  if (!page || !box?.width) {
    early?.land();
    return html.removeAttribute("data-book-opening");
  }
  const seen = seenOf(page);
  page.style.transformOrigin = `0 ${seen.bottom - box.top}px`;
  // Counted from the top, because the page grows below the window while it is still on its way.
  const cut = `${seen.bottom - box.top}px`;
  page.style.clipPath = `polygon(0 0, 100% 0, 100% ${cut}, 0 ${cut})`;
  const { land, go } = early ?? flight(seen);
  const way = ahead ?? go("page", book);
  way.lay(page, seen);
  way.turn();
  // The left page and the cloth come up as the cover passes over them.
  const under = setTimeout(() => html.removeAttribute("data-book-opening"), 300);
  await way.done();
  clearTimeout(under);
  html.removeAttribute("data-book-opening");
  for (const moved of page.getAnimations()) moved.cancel();
  for (const name of ["transform-origin", "clip-path"]) page.style.removeProperty(name);
  land();
}

/** A copy of one piece of paper, laid where it is now. */
function laid(el: Element, corner: DOMRect, deep: boolean, box = el.getBoundingClientRect()): HTMLElement {
  const copy = el.cloneNode(deep) as HTMLElement;
  copy.style.cssText = `position:absolute;margin:0;animation:none;left:${box.left - corner.left}px;top:${box.top - corner.top}px;width:${box.width}px`;
  return copy;
}

/** What can be seen of the open page. Only the paragraphs in the window are copied, so a long part turns as easily as a short one. */
function frontOf(page: HTMLElement, corner: DOMRect): HTMLElement {
  const front = document.createElement("div");
  front.className = "leaf-side page";
  front.style.cssText = `width:${corner.width}px;height:${window.innerHeight}px`;
  const seen = (box: DOMRect) => box.bottom > 0 && box.top < window.innerHeight && box.height > 0;
  const paper = page.querySelector(".page-paper");
  const text = page.querySelector(".chapter-text");
  const around = paper?.getBoundingClientRect();
  if (paper && text && around && seen(around)) {
    const [top, bottom] = [Math.max(-30, around.top), Math.min(window.innerHeight + 30, around.bottom)];
    const sheet = laid(paper, corner, false, new DOMRect(around.left, top, around.width, bottom - top));
    sheet.style.height = `${bottom - top}px`;
    const words = laid(text, corner, false, new DOMRect(corner.left, corner.top, around.width, 0));
    for (const block of text.querySelectorAll(":scope > section > *")) if (seen(block.getBoundingClientRect())) words.append(laid(block, corner, true));
    front.append(sheet, words);
  }
  const end = page.querySelector(".page-end");
  if (end && seen(end.getBoundingClientRect())) front.append(laid(end, corner, true));
  return front;
}

/** The left page as it stands, with its opening still open. */
function leftOf(column: Element, corner: DOMRect): HTMLElement | null {
  const inside = column.querySelector(".facing-in");
  if (!inside) return null;
  const box = column.getBoundingClientRect();
  const [top, bottom] = [Math.max(-30, box.top), Math.min(window.innerHeight + 30, box.bottom)];
  const seen = new DOMRect(box.left, top, box.width, bottom - top);
  const left = laid(column, corner, false, seen);
  left.style.height = `${seen.height}px`;
  const copy = laid(inside, seen, true);
  copy.style.height = `${inside.clientHeight}px`;
  copy.querySelectorAll(".more-ways, .dive").forEach((slip) => slip.remove());
  copy.dataset.diving = copy.dataset.more = "false";
  left.append(copy);
  return left;
}

const shade = (name: string) => Object.assign(document.createElement("div"), { className: name });

/**
 * Call before the next page is shown. The page on the screen turns over, with the next one already under it, and on its
 * back is the new left page, which comes down over the old one. Both openings stay open on the place, which moves on behind them.
 */
export async function turnOver(): Promise<void> {
  const open = pageNow();
  if (!open || still()) return;
  flying?.();
  const corner = new DOMRect(open.getBoundingClientRect().left, 0, open.offsetWidth, window.innerHeight);
  const shell = document.createElement("div");
  shell.className = "flight turning";
  shell.inert = true;
  shell.setAttribute("aria-hidden", "true");
  shell.style.cssText = `left:${corner.left}px;top:0;width:${corner.width}px;height:${corner.height}px`;
  shell.style.setProperty("--side", getComputedStyle(open).getPropertyValue("--side"));
  const board = document.createElement("i");
  const front = frontOf(open, corner);
  // Only paper darkens as it turns. The opening in it stays clear.
  const dark = [...front.querySelectorAll(":scope > .page-paper, .page-last")].map((paper) => {
    const own = shade("leaf-shade");
    paper.append(own);
    return own;
  });
  board.append(front);
  const column = onScreen(".facing");
  const twoPages = window.innerWidth > 1040;
  const was = twoPages && column ? leftOf(column, corner) : null;
  const stood = column?.querySelector(".facing-in")?.getBoundingClientRect().top ?? 0;
  const cast = shade("leaf-cast");
  cast.style.cssText = `left:0;top:0;width:${corner.width}px;height:${corner.height}px;opacity:0`;
  shell.append(...(was ? [was] : []), cast, board);
  onScreen(".reader")?.append(shell);
  document.documentElement.setAttribute("data-book-out", "");
  const land = () => {
    shell.remove();
    if (flying !== land) return;
    flying = null;
    document.documentElement.removeAttribute("data-book-out");
  };
  flying = land;
  await nextFrame();
  const beside = twoPages ? onScreen(".facing") : null;
  const back = beside && leftOf(beside, corner);
  const drop = (beside?.querySelector(".facing-in")?.getBoundingClientRect().top ?? stood) - stood;
  if (back) {
    const { width, height, top } = beside.getBoundingClientRect();
    back.classList.add("leaf-side", "leaf-back");
    Object.assign(back.style, { left: "0", top: `${Math.max(-30, top) - drop}px`, width: `${width}px`, height: `${Math.min(height, window.innerHeight + 60)}px` });
    board.append(back);
  }
  // The old page also settles to where the new one lies, so nothing jumps as they change places.
  // The new page comes up under the old one while it still lies there, so the opening never cuts from the evening to words.
  const under = onScreen("main .page");
  if (under) void animate(under, { opacity: [0, 1] }, { duration: 0.34, ease: "easeOut" }).finished.then(() => under.style.removeProperty("opacity"));
  animate(shell, { y: [0, drop] }, TURN);
  if (dark.length > 0) animate(dark, { opacity: [0, 1] }, { ...TURN, duration: TURN.duration * 0.6 });
  animate(cast, { opacity: [0, 0.8, 0] }, { duration: TURN.duration, times: [0, 0.3, 0.75] });
  const turned = animate(board, { rotateY: [0, -180] }, TURN);
  // Where there is no left page the leaf has gone once it stands on its edge, and nothing waits for the rest.
  if (!back) setTimeout(land, TURN.duration * 480);
  await turned;
  land();
}