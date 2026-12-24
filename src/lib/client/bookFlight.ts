import { animate } from "motion";
import { copyWords } from "./pageCopy";
import { TURN } from "./springs";

/**
 * There is one book. Between screens this stands in for it: the open page folds shut and shrinks into
 * the small closed book, or the closed book comes forward and opens into the page. It never holds the reader up.
 */
const OPEN = -178;
const spring = (seconds: number, delay = 0) => ({ type: "spring", visualDuration: seconds, bounce: 0, delay }) as const;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

let flying: (() => void) | null = null;

function standIn(page: DOMRect, words: HTMLCanvasElement | null = null): { shell: HTMLElement; board: HTMLElement; land: () => void } {
  flying?.();
  const shell = document.createElement("div");
  shell.className = "flight";
  shell.setAttribute("aria-hidden", "true");
  const top = Math.max(0, page.top);
  const height = Math.min(window.innerHeight, page.bottom) - top;
  shell.style.cssText = `left:${page.left}px;top:${top}px;width:${page.width}px;height:${Math.max(120, height)}px`;
  const board = document.createElement("i");
  shell.append(board);
  if (words) {
    words.style.left = `${-page.left}px`;
    words.style.top = `${-top}px`;
    const sheet = document.createElement("div");
    sheet.append(words);
    shell.prepend(sheet);
  }
  // It hangs outside the reader, so it is told the colour of the paper it stands for.
  const paper = pageNow();
  if (paper) shell.style.setProperty("--sheet", getComputedStyle(paper).getPropertyValue("--sheet"));
  const like = document.querySelector<HTMLElement>("[data-book]");
  if (like) shell.style.setProperty("--cloth", like.style.getPropertyValue("--cloth"));
  document.body.append(shell);
  document.documentElement.setAttribute("data-book-out", "");
  const land = () => {
    shell.remove();
    if (flying === land) {
      flying = null;
      document.documentElement.removeAttribute("data-book-out");
    }
  };
  flying = land;
  return { shell, board, land };
}

/** The closed book on the screen that has just appeared. */
async function findBook(): Promise<DOMRect | null> {
  for (let tries = 0; tries < 10; tries++) {
    await nextFrame();
    const box = document.querySelector("[data-book]")?.getBoundingClientRect();
    if (box && box.width > 0) return box;
  }
  return null;
}

const towards = (from: DOMRect, to: DOMRect) => ({
  x: to.left + to.width / 2 - (from.left + from.width / 2),
  y: to.top + to.height / 2 - (from.top + from.height / 2),
  scaleX: to.width / from.width,
  scaleY: to.height / from.height,
});

const pageNow = () => document.querySelector<HTMLElement>("[data-page]");

/** Call before the screen changes. The open page, if there is one, folds shut with its words in it. */
export async function closeOver(cloth: string): Promise<void> {
  const open = pageNow();
  if (!open || still()) return;
  const { shell, board, land } = standIn(open.getBoundingClientRect(), copyWords(open));
  shell.style.setProperty("--cloth", cloth);
  const box = shell.getBoundingClientRect();
  animate(board, { rotateY: [OPEN, 0] }, spring(0.6, 0.12));
  const book = await findBook();
  if (!book) return land();
  const there = towards(box, book);
  await animate(shell, { x: [0, there.x], y: [0, there.y], scaleX: [1, there.scaleX], scaleY: [1, there.scaleY] }, spring(0.62, 0.46));
  land();
}

/** Call before the screen changes. The closed book on it comes forward and opens, and the page inside it is the real one, with its words already printed. */
export async function openFrom(cloth: string): Promise<void> {
  const book = document.querySelector("[data-book]")?.getBoundingClientRect();
  if (!book?.width || still()) return;
  const html = document.documentElement;
  html.setAttribute("data-book-opening", "");
  let page: HTMLElement | null = null;
  for (let tries = 0; tries < 10 && !page; tries++) {
    await nextFrame();
    page = pageNow();
  }
  const box = page?.getBoundingClientRect();
  if (!page || !box?.width) return html.removeAttribute("data-book-opening");
  const { shell, board, land } = standIn(box);
  shell.style.setProperty("--cloth", cloth);
  shell.classList.add("cover");
  const seen = shell.getBoundingClientRect();
  const from = towards(seen, book);
  const forward = { x: [from.x, 0], y: [from.y, 0], scaleX: [from.scaleX, 1], scaleY: [from.scaleY, 1] };
  const glide = { duration: 0.85, ease: [0.3, 0.9, 0.3, 1] } as const;
  page.style.transformOrigin = `50% ${seen.top - box.top + seen.height / 2}px`;
  page.style.clipPath = `inset(0 0 ${Math.max(0, box.bottom - seen.bottom)}px)`;
  const sheet = animate(page, forward, glide);
  animate(board, { rotateY: [0, OPEN] }, { duration: 0.8, delay: 0.1, ease: [0.45, 0.05, 0.25, 1] });
  // The left page and the cloth come up as the cover passes over them.
  const under = setTimeout(() => html.removeAttribute("data-book-opening"), 300);
  await animate(shell, forward, glide);
  clearTimeout(under);
  html.removeAttribute("data-book-opening");
  sheet.cancel();
  for (const name of ["transform", "transform-origin", "clip-path"]) page.style.removeProperty(name);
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
  const column = document.querySelector(".facing");
  const twoPages = window.innerWidth > 1040;
  const was = twoPages && column ? leftOf(column, corner) : null;
  const stood = column?.querySelector(".facing-in")?.getBoundingClientRect().top ?? 0;
  const cast = shade("leaf-cast");
  cast.style.cssText = `left:0;top:0;width:${corner.width}px;height:${corner.height}px;opacity:0`;
  shell.append(...(was ? [was] : []), cast, board);
  document.querySelector(".reader")?.append(shell);
  document.documentElement.setAttribute("data-book-out", "");
  const land = () => {
    shell.remove();
    if (flying !== land) return;
    flying = null;
    document.documentElement.removeAttribute("data-book-out");
  };
  flying = land;
  await nextFrame();
  const beside = twoPages ? document.querySelector(".facing") : null;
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
  const under = document.querySelector<HTMLElement>("main .page");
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
