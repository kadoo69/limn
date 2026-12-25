/** The printed words of the page as they stand on the screen, so they can go with the book when it closes. */
export function copyWords(root: HTMLElement): HTMLCanvasElement | null {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement("canvas");
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  canvas.style.cssText = `position:absolute;width:${window.innerWidth}px;height:${window.innerHeight}px`;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.scale(scale, scale);
  // The large first letter is set by the stylesheet, so it has to be asked for by name.
  const opening = root.dataset.initial === "true" ? root.querySelector(".chapter-text [data-block]") : null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let lettered = false;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    const around = parent?.getBoundingClientRect();
    // A note stuck to the page is paper of its own, so its words do not go with the book's.
    if (!parent || parent.closest("[data-slip], [data-aside]") || !around || around.bottom < 0 || around.top > window.innerHeight) continue;
    const style = getComputedStyle(parent);
    const print = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    context.fillStyle = style.color;
    const large = opening?.contains(node) && !lettered ? getComputedStyle(opening, "::first-letter") : null;
    if (large) lettered = true;
    for (const match of node.data.matchAll(large ? /^\S|\S+/g : /\S+/g)) {
      context.font = large && match.index === 0 ? `${large.fontWeight} ${large.fontSize} ${style.fontFamily}` : print;
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const box = range.getBoundingClientRect();
      if (box.width === 0 || box.bottom < 0 || box.top > window.innerHeight) continue;
      context.fillText(match[0], box.left, box.top + context.measureText(match[0]).fontBoundingBoxAscent);
    }
  }
  return canvas;
}
