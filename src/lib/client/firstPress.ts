/** Whether this reader has ever pressed a sentence. Until then the left page says in one line what a press does, and after that it never does again. */
const KEY = "limn:pressed";
const listeners = new Set<() => void>();
let pressed: boolean | null = null;

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export const firstPress = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => (pressed ??= read()),
  /** The line is not in the page that is sent, so whoever knows it already never sees it come and go. */
  getOnServer: () => true,
  done() {
    if (firstPress.get()) return;
    pressed = true;
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // It is known until the page is closed.
    }
    listeners.forEach((tell) => tell());
  },
};
