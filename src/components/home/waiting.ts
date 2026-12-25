import type { Waiting } from "@/lib/client/together";

const NUMBERS = ["", "a note", "two notes", "three notes", "four notes", "five notes", "six notes", "seven notes", "eight notes", "nine notes"];
const listed = (names: string[]) => (names.length < 3 ? names.join(" and ") : `${names[0]} and ${names.length - 1} friends`);

/** What friends left on the pages ahead, in one line. Empty when there is nothing. */
export function waitingWords({ count, names }: Pick<Waiting, "count" | "names">): string {
  if (count < 1 || names.length === 0) return "";
  return `${listed(names)} left you ${NUMBERS[count] ?? `${count} notes`} ahead.`;
}

/** Asks the part of the app that reads with friends, and only once somebody has a book open. Nothing waits while that part cannot say. */
export async function whatWaits(bookId: string): Promise<string> {
  try {
    const together: { waitingIn?: (bookId: string) => Promise<Waiting | null> } = await import("@/lib/client/together");
    const waiting = await together.waitingIn?.(bookId);
    return waiting ? waitingWords(waiting) : "";
  } catch {
    return "";
  }
}
