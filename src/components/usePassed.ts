import { useMemo, useSyncExternalStore } from "react";
import { passedIn, watchPassed } from "@/lib/client/passed";

const BETWEEN = "\n";

/** What has been read of a book so far. Nothing on the server and in the first drawing. */
export function usePassed(bookId: string): string[] {
  const all = useSyncExternalStore(watchPassed, () => passedIn(bookId).join(BETWEEN), () => "");
  return useMemo(() => (all ? all.split(BETWEEN) : []), [all]);
}
