let keys = false;

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", () => (keys = false), { capture: true, passive: true });
  window.addEventListener("keydown", (e) => (keys ||= e.key === "Tab"), { capture: true, passive: true });
}

/** Somebody goes about the page with the keys, not with a mouse or a finger. Writing does not count. */
export const withKeys = () => keys;
