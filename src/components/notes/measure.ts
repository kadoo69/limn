/** From the left edge of the window, and from the top of the text, however the page is turning on the screen. */
export const leftOf = (el: Element | null) => {
  let left = 0;
  for (let at = el; at instanceof HTMLElement; at = at.offsetParent) left += at.offsetLeft;
  return left;
};
export const topIn = (el: Element | null | undefined, root: HTMLElement) => {
  let top = 0;
  for (let at: Element | null | undefined = el; at instanceof HTMLElement && at !== root; at = at.offsetParent) top += at.offsetTop;
  return top;
};
