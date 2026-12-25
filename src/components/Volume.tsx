import type { CSSProperties } from "react";
import { clothOf, Cover, type CoverProps } from "./Cover";
import s from "./Volume.module.css";

const FACETS = 11;
const u = (n: number) => `calc(${n.toFixed(2)} * var(--u))`;
const bulgeOf = (thick: number) => thick * 0.16;

/** The rounded back of a hardback, as narrow strips of cloth standing around a shallow curve. */
function curve(thick: number) {
  const at = (i: number) => {
    const angle = Math.PI / 2 - (i / FACETS) * Math.PI;
    return { x: -bulgeOf(thick) * Math.cos(angle), z: (thick / 2) * Math.sin(angle) };
  };
  return Array.from({ length: FACETS }, (_, i) => {
    const [a, b] = [at(i), at(i + 1)];
    // A strip runs from the front of the book to the back, turned to face out along the curve.
    const turn = (Math.atan2(a.x - b.x, a.z - b.z) * 180) / Math.PI - 90;
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, wide: Math.hypot(b.x - a.x, b.z - a.z) + 0.6, turn, shade: 0.04 + 0.78 * Math.abs((i + 0.5) / FACETS - 0.32) ** 1.25 };
  });
}

export interface VolumeProps extends Omit<CoverProps, "width" | "height"> {
  /** Height of a board 100 wide, and how thick the book is. */
  tall: number;
  thick: number;
  /** The title and the writer as they are set down the spine. */
  back: string;
  by: string;
}

/** A hardback standing with its spine to you. It is built in depth, so when it comes out and turns, its cover is really there. */
export function Volume({ tall, thick, back, by, ...cover }: VolumeProps) {
  const { cloth, deep, line } = clothOf(cover.bookId);
  return (
    <span className={s.volume} style={{ "--cloth": cloth, "--deep": deep, "--line": line, "--tall": tall, "--thick": thick.toFixed(1) } as CSSProperties} aria-hidden="true">
      <span className={s.ground} data-ground />
      <span className={s.turn} data-turn>
        <span className={s.behind} data-behind />
        {curve(thick).map((f, i) => (
          <i
            key={i} className={s.facet}
            style={{ width: u(f.wide), marginLeft: u(-f.wide / 2), "--dark": `${(f.shade * 100).toFixed(1)}%`, transform: `translate3d(${u(f.x)}, 0, ${u(f.z)}) rotateY(${f.turn.toFixed(1)}deg)` } as CSSProperties}
          />
        ))}
        <span className={s.board} data-cover><Cover {...cover} width={400} height={4 * tall} /></span>
        <span className={s.back} lang={cover.lang} style={{ transform: `translateX(${u(-bulgeOf(thick) - 0.4)}) rotateY(-90deg)` }}><b>{back}</b><span>{by}</span></span>
      </span>
    </span>
  );
}