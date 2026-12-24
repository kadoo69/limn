"use client";

import { styleEffect, transformValue } from "motion";
import { useEffect, useRef } from "react";
import type { Reader } from "@/lib/client/reader";
import type { Words } from "@/lib/client/words";

interface Props { reader: Reader; words: Words; ready: boolean; listening: boolean; next: boolean; onPress: () => void }

/** The lamp from Home. The light rests here until the pen takes it, and a thin ring follows the voice. */
export function TalkButton({ reader, words, ready, listening, next, onPress }: Props) {
  const lamp = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ring.current) return;
    return styleEffect(ring.current, { scale: transformValue(() => 1 + 0.4 * reader.volume.get()) });
  }, [reader]);
  useEffect(() => {
    reader.placeTalk(lamp.current);
    return () => reader.placeTalk(null);
  }, [reader]);
  return (
    <button type="button" className="talk" disabled={!ready} data-act="talk" data-listening={listening} data-next={next} onClick={onPress}>
      <span className="lamp" ref={lamp} aria-hidden="true"><i ref={ring} /><b /></span>
      <span className="talk-word">{listening ? words.done : words.talk}</span>
    </button>
  );
}
