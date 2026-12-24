import { useLayoutEffect, useRef, type RefObject } from "react";
import type { StageDef, StageState } from "@/lib/client/stage/stageTypes";
import s from "./stage.module.css";

interface Props {
  def: StageDef;
  state: StageState;
  speaker: string | null;
  /** The reader's line, while it is theirs to say. */
  line: RefObject<HTMLParagraphElement | null> | null;
  /** Which line it is, so the light looks again when the words change. */
  index: number;
  flat: boolean;
}
interface Pool { x: number; y: number; w: number; h: number }

/** Where a figure stands on the screen. The book is framed the way world.ts frames it. */
function onFigure(def: StageDef, state: StageState, speaker: string, wide: number, high: number): Pool | null {
  const stand = def.popUps[state.page].stands.find((one) => one.role === speaker && state.up.has(one.id));
  if (!stand) return null;
  const phone = wide < 760;
  const unit = phone ? Math.min(wide / 150, (high * 0.46) / 104) : Math.min((wide * 0.94) / 212, (high * 0.63) / 120);
  const pan = phone ? Math.max(-40, Math.min(40, stand.x * 0.62)) : stand.x * 0.07;
  const middle = (stand.y ?? 0) + 44 * (stand.scale ?? 1);
  return { x: wide / 2 + (stand.x - pan) * unit, y: high * (phone ? 0.3 : 0.345) - (middle - 33) * unit, w: 104 * unit, h: 98 * unit };
}

/** The evening, and the lamp in it. The light rests on whoever is speaking, or on the reader's own line. */
export function Evening({ def, state, speaker, line, index, flat }: Props) {
  const light = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = light.current!;
    const place = () => {
      const [wide, high] = [innerWidth, innerHeight];
      const all: Pool = { x: wide / 2, y: high * 0.36, w: Math.max(wide * 0.62, 420), h: high * 0.62 };
      const drawn = flat && speaker ? element.parentElement?.querySelector("[data-speaking='true']")?.getBoundingClientRect() : null;
      const figure = drawn
        ? { x: drawn.left + drawn.width / 2, y: drawn.top + drawn.height / 2, w: drawn.height * 1.3, h: drawn.height * 1.2 }
        : speaker && !flat ? onFigure(def, state, speaker, wide, high) : null;
      let words: Pool | null = null;
      if (line?.current) {
        const { offsetWidth, offsetHeight } = line.current;
        const top = line.current.getBoundingClientRect().top;
        // A little above the words, so its edge lies on the front of the book.
        words = { x: wide / 2, y: top + offsetHeight / 2 - high * 0.05, w: Math.max(offsetWidth, wide * 0.52), h: high * 0.5 };
      }
      // On the reader's turn the light is on their words and on their figure. Otherwise the two pools are one.
      const pools = { lamp: words ?? figure ?? all, also: figure ?? words ?? all };
      for (const [name, pool] of Object.entries(pools))
        for (const [side, value] of Object.entries(pool)) element.style.setProperty(`--${name}-${side}`, `${Math.round(value)}px`);
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [def, state, speaker, line, index, flat]);
  return <div ref={light} className={s.evening} aria-hidden="true" />;
}
