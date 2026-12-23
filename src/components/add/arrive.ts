/**
 * Hands the keyboard to the heading of a new scene. If the last scene was taller, as it is on a phone, the new one
 * would begin above the screen, so it is brought into view.
 */
export function arrive(heading: HTMLElement | null) {
  if (!heading) return;
  heading.focus({ preventScroll: true });
  const { top } = heading.getBoundingClientRect();
  if (top < 0) window.scrollBy({ top: top - 96, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
