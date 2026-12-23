"use client";

import { animate, motionValue, press, styleEffect, transformValue } from "motion";
import { useEffect, useRef } from "react";
import type { Reader } from "@/lib/client/reader";
import { Orb } from "./Orb";

interface Props { reader: Reader; lit: boolean; listening: boolean; onPress: () => void }

/** Gives under the finger at once, and swells with the voice while it listens. */
export function TalkOrb({ reader, lit, listening, onPress }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = button.current;
    const [halo, ball] = Array.from(el?.children ?? []);
    if (!el || !halo || !ball) return;
    const give = motionValue(1);
    const spring = { type: "spring", stiffness: 520, damping: 24 } as const;
    const stops = [
      styleEffect(ball, { scale: transformValue(() => give.get() * (1 + 0.14 * reader.volume.get())) }),
      styleEffect(halo, { scale: transformValue(() => 0.86 + 0.62 * reader.volume.get()) }),
      press(el, () => {
        if (el.disabled) return;
        animate(give, 0.92, spring);
        return () => void animate(give, 1, spring);
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [reader]);
  return (
    <button ref={button} type="button" className="talk" disabled={!lit} data-listening={listening} onClick={onPress}>
      <i className="talk-halo" aria-hidden="true" />
      <Orb lit={lit} />
      <span>{listening ? "Done" : "Talk"}</span>
    </button>
  );
}
