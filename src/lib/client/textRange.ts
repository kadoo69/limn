import { JOINER } from "./typeset";

interface Folded { text: string; at: { node: Text; offset: number }[] }

const QUOTES: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", [JOINER]: "-" };

const foldChar = (char: string) => (/\s/.test(char) ? " " : (QUOTES[char] ?? char.toLowerCase()));

/** The visible text with case, quotes and spacing evened out, remembering where each letter came from. */
function fold(root: Node): Folded {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out: Folded = { text: "", at: [] };
  const push = (char: string, node: Text, offset: number) => {
    const letter = foldChar(char);
    if (letter === " " && (out.text === "" || out.text.endsWith(" "))) return;
    // Lower-casing can change the length of a letter; keep one place per code unit.
    for (const unit of letter.split("")) {
      out.text += unit;
      out.at.push({ node, offset });
    }
  };
  let block: Element | null = null;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    // Notes stuck to the page are not the book's words.
    if (node.parentElement?.closest("[data-slip], [data-aside]")) continue;
    const parentBlock: Element | null = node.parentElement?.closest("p, div, blockquote, li, td, th") ?? null;
    if (block && parentBlock !== block) push(" ", node, 0);
    block = parentBlock;
    for (let i = 0; i < node.data.length; i++) push(node.data[i], node, i);
  }
  return out;
}

/** The exact words on the page, even when they wrap over lines or cross sentence elements. */
export function findRange(root: HTMLElement, quote: string): Range | null {
  const needle = Array.from(quote, foldChar).join("").replace(/ +/g, " ").trim();
  if (!needle) return null;
  const page = fold(root);
  const start = page.text.indexOf(needle);
  if (start < 0) return null;
  const first = page.at[start];
  const last = page.at[start + needle.length - 1];
  const range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
}

/** One box per printed line. A line made of several elements reports several rects, so merge them. */
export function lineBoxes(range: Range): DOMRect[] {
  const lines: DOMRect[] = [];
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width < 2) continue;
    const index = lines.findIndex((l) => Math.abs(l.bottom - rect.bottom) < rect.height / 2);
    if (index < 0) {
      lines.push(rect);
      continue;
    }
    const line = lines[index];
    const left = Math.min(line.left, rect.left);
    const top = Math.min(line.top, rect.top);
    lines[index] = new DOMRect(left, top, Math.max(line.right, rect.right) - left, Math.max(line.bottom, rect.bottom) - top);
  }
  return lines;
}
