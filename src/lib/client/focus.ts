const FARTHEST = 4;

/**
 * Focus by light: the words in the range keep their full ink, and everything else on the page
 * recedes a little more with each paragraph away from them. A null range brings the page back.
 */
export function recede(root: Element, range: Range | null) {
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-block]"));
  const near = blocks.map((block) => range?.intersectsNode(block) ?? false);
  const [first, last] = [near.indexOf(true), near.lastIndexOf(true)];
  root.toggleAttribute("data-focus", first >= 0);
  blocks.forEach((block, i) => {
    const far = first < 0 ? 0 : i < first ? first - i : i > last ? i - last : 0;
    if (first < 0) delete block.dataset.far;
    else block.dataset.far = String(Math.min(FARTHEST, far));
  });
  for (const part of root.querySelectorAll("[data-part]")) part.toggleAttribute("data-lit", range?.intersectsNode(part) ?? false);
}
