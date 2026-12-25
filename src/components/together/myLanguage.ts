import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client/api";
import { LANG_NAMES } from "@/lib/client/levels";
import type { Lang } from "@/lib/types";
import { exampleSaid } from "./exampleFriend";

/** One friend's note in another language. */
const askNote = (body: { text: string; line: string; to: Lang }, signal: AbortSignal) => (api as typeof api & { note: (b: typeof body, s: AbortSignal) => Promise<Said> }).note(body, signal);

const KEY = "limn:notes-in";
const SAID = "limn:note-in:";
const listeners = new Set<() => void>();

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const keep = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is blocked or full, so it is asked for again next time.
  }
};

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
const chosen = (): Lang | null => {
  const kept = read(KEY);
  return kept && kept in LANG_NAMES ? (kept as Lang) : null;
};

/** The language this reader wants friends' notes in. Until they choose, it is the language of the book. */
export function useMyLanguage(page: Lang): Lang {
  return useSyncExternalStore(subscribe, chosen, () => null) ?? page;
}
export function setMyLanguage(lang: Lang) {
  keep(KEY, lang);
  listeners.forEach((tell) => tell());
}

export interface Said { text: string; from: Lang }

const known = (kept: string | null): Said | null => {
  try {
    const { text, from } = JSON.parse(kept ?? "null") as Said;
    return text.trim() && from in LANG_NAMES ? { text, from } : null;
  } catch {
    return null;
  }
};

/**
 * A friend's words in the reader's language, and the language they were written in. null while they are on their way, when they
 * cannot be had, and when the friend writes the reader's language already. Asked for only once the note is open.
 */
export function useSaid(note: { id: string; text: string; line: string }, looks: Lang, to: Lang, open: boolean): Said | null {
  const key = `${SAID}${to}:${note.id}:${note.text.length}`;
  // Latin letters can also be Hindi or Tamil, so only another script is sure to need nothing.
  const same = looks === to && (note.id.startsWith("example-") || !/[a-z]/i.test(note.text));
  const example = exampleSaid(note.id, to);
  const [got, setGot] = useState<{ key: string; said: Said } | null>(null);
  const said = !open || same ? null : example !== null ? { text: example, from: looks } : got?.key === key ? got.said : null;
  const wanted = open && !same && example === null && said === null;
  useEffect(() => {
    if (!wanted) return;
    const calls = new AbortController();
    const kept = known(read(key));
    const coming = kept ? Promise.resolve(kept) : askNote({ text: note.text, line: note.line, to }, calls.signal);
    coming.then(({ text, from }) => {
      if (calls.signal.aborted || !text.trim()) return;
      keep(key, JSON.stringify({ text, from }));
      setGot({ key, said: { text, from } });
    }, () => {});
    return () => calls.abort();
  }, [wanted, to, key, note.text, note.line]);
  return said && said.from !== to ? said : null;
}
