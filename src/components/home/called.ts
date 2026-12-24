/** Which books on the shelf are speaking: the one whose line is on the page, and any others that could. */
export type Called = "answer" | "also";

const listeners = new Set<() => void>();
let out: ReadonlyMap<string, Called> = new Map();

/** Brings books forward on the shelf. With nothing to call, every book goes back to its place. */
export function callOut(answer?: string, also: string[] = []) {
  out = new Map([...also.map((id) => [id, "also"] as const), ...(answer ? [[answer, "answer"] as const] : [])]);
  listeners.forEach((tell) => tell());
}

export const calledOut = (bookId: string) => out.get(bookId);
export function onCall(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
