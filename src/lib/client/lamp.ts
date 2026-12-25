const KEY = "limn:lamp";
const listeners = new Set<() => void>();
const pressing = new Set<() => void>();
const isOn = () => document.documentElement.dataset.lamp === "on";
/** What a lamp has just been set to, until the page has followed. */
let pressed: boolean | null = null;

/** Whether the page is read by lamplight. Kept in this browser, and set before the first paint by the layout. */
export const lampStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: isOn,
  getOnServer: () => false,
};

/** For the lamp itself and every switch: it answers a press at once, a few frames before the light reaches the page. */
export const switchStore = {
  subscribe(listener: () => void) {
    pressing.add(listener);
    const left = lampStore.subscribe(listener);
    return () => {
      pressing.delete(listener);
      left();
    };
  },
  get: () => pressed ?? isOn(),
  getOnServer: () => false,
};

function set(on: boolean) {
  pressed = null;
  if (on) document.documentElement.dataset.lamp = "on";
  else delete document.documentElement.dataset.lamp;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // A private window may refuse. The light still changes for this visit.
  }
  listeners.forEach((tell) => tell());
}

/** Lamplight for one page, whatever the reader reads by. Gives back the way to their own light. */
export function lampHere(): () => void {
  document.documentElement.dataset.lamp = "on";
  listeners.forEach((tell) => tell());
  return () => {
    let own: string | null = null;
    try {
      own = localStorage.getItem(KEY);
    } catch {
      // Storage is blocked, so no choice was kept.
    }
    if (own !== "on") delete document.documentElement.dataset.lamp;
    listeners.forEach((tell) => tell());
  };
}

/** The new light spreads from the lamp that was pressed. */
export function turnLamp(from: Element) {
  if (pressed !== null) return;
  const next = !isOn();
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return set(next);
  pressed = next;
  pressing.forEach((tell) => tell());
  // The browser holds the screen still for some 50 ms while it takes its picture of the page, so the lamp is shown lit first.
  requestAnimationFrame(() => requestAnimationFrame(() => spread(from, next)));
}

let latest: ViewTransition | null = null;

function spread(from: Element, next: boolean) {
  const box = from.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.dataset.lighting = "";
  const change = document.startViewTransition(() => set(next));
  latest = change;
  change.ready.then(
    () => root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 560, easing: "cubic-bezier(0.32, 0.02, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
    ),
    () => {},
  );
  void change.finished.finally(() => latest === change && delete root.dataset.lighting);
}
