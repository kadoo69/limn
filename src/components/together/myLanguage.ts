import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client/api";
import { LANG_NAMES } from "@/lib/client/levels";
import type { Lang } from "@/lib/types";
import { exampleSaid } from "./exampleFriend";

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

/** A friend's words in the reader's language. null while they are on their way, or when they cannot be had. Asked for only once the note is open. */
export function useSaid(note: { id: string; text: string }, from: Lang, to: Lang, open: boolean): string | null {
  const key = `${SAID}${to}:${note.id}:${note.text.length}`;
  const [got, setGot] = useState<{ key: string; text: string } | null>(null);
  const known = open && from !== to ? (exampleSaid(note.id, to) ?? (got?.key === key ? got.text : null)) : null;
  useEffect(() => {
    if (!open || from === to || known !== null) return;
    const calls = new AbortController();
    const kept = read(key);
    const coming = kept === null ? api.translate({ text: note.text, from, to }, calls.signal).then(({ text }) => text) : Promise.resolve(kept);
    coming.then((text) => {
      if (calls.signal.aborted || !text.trim()) return;
      keep(key, text);
      setGot({ key, text });
    }, () => {});
    return () => calls.abort();
  }, [open, from, to, known, key, note.text]);
  return known;
}
