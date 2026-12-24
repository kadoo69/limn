import { animate } from "motion";
import { copyWords } from "./pageCopy";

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

/** Call before the next page is shown. The page on the screen turns over, and the next one is already under it. */
export async function turnOver(): Promise<void> {
  const open = pageNow();
  if (!open || still()) return;
  const { shell, board, land } = standIn(open.getBoundingClientRect(), copyWords(open));
  shell.classList.add("leaf");
  const sheet = shell.querySelector("div");
  if (sheet) board.append(sheet);
  await animate(board, { rotateY: [0, OPEN] }, spring(0.75));
  land();
}
