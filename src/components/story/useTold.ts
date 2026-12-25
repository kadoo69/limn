import { useMemo } from "react";
import type { Reader } from "@/lib/client/reader";
import type { Part } from "@/lib/client/sittings";
import { isStory, nameOf, toldSoFar } from "@/lib/client/story";
import type { Words } from "@/lib/client/words";
import { usePassed } from "../usePassed";

const NOTHING = { recaps: [], people: [] };

/** What may be told of a story by now, and what its parts are called. In a book of ideas nothing is told and every part has its name. */
export function useTold(reader: Reader, words: Words) {
  const { book, parts } = reader;
  const passed = usePassed(book.id);
  return useMemo(() => {
    const story = isStory(book);
    return { ...(story ? toldSoFar(book, parts, passed) : NOTHING), story, passed, named: (part: Part) => (story ? nameOf(parts, part, passed, words.part) : part.topic.title) };
  }, [book, parts, passed, words]);
}
