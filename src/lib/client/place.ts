const PLACE = "deepread:place:";
const TEXT_SIZE = "deepread:text-size";
const SPEED = "limn:speed";
/** How fast the book can be read aloud. A press goes to the next one, and from the last back to the first. */
export const SPEEDS = [1, 1.25, 1.5, 2];

/** Which part the reader had open last, kept in this browser. */
export function keepPlace(bookId: string, topicId: string) {
  try {
    localStorage.setItem(PLACE + bookId, topicId);
  } catch {
    // Storage is blocked. The chapter then opens at its first unread part.
  }
}

export function readPlace(bookId: string): string | null {
  try {
    return localStorage.getItem(PLACE + bookId);
  } catch {
    return null;
  }
}

export function keepTextSize(size: number) {
  try {
    localStorage.setItem(TEXT_SIZE, String(size));
  } catch {
    // Storage is blocked. The size then lasts for this visit.
  }
}

export function readTextSize(): number {
  try {
    const size = Number(localStorage.getItem(TEXT_SIZE));
    return size === 1 || size === 2 ? size : 0;
  } catch {
    return 0;
  }
}

export function keepSpeed(speed: number) {
  try {
    localStorage.setItem(SPEED, String(speed));
  } catch {
    // Storage is blocked. The speed then lasts for this visit.
  }
}

export function readSpeed(): number {
  try {
    const speed = Number(localStorage.getItem(SPEED));
    return SPEEDS.includes(speed) ? speed : 1;
  } catch {
    return 1;
  }
}
