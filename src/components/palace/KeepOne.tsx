"use client";

import Link from "next/link";
import { useCallback, useSyncExternalStore } from "react";
import { roomToFill, watchPassed } from "@/lib/client/passed";
import { roomPath } from "./way";
import { tell } from "./words";

/** One quiet line after a part: put one of its ideas in the palace. Nothing is shown before a line of it has been read, or once the part has a room. */
export function KeepOne({ bookId, nodeIds, lang }: { bookId: string; nodeIds: string[]; lang: "en" | "hi" }) {
  const nodeId = useSyncExternalStore(useCallback((tellMe: () => void) => watchPassed(tellMe), []), () => roomToFill(bookId, nodeIds), () => null);
  return nodeId && <Link className="link" lang={lang} href={`${roomPath(false, bookId, nodeId)}&from`}>{tell.offer[lang]}</Link>;
}
