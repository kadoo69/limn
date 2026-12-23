import type { CSSProperties } from "react";
import { clothOf, Cover, type CoverProps } from "./Cover";
import s from "./Volume.module.css";

const FACETS = 9;
const u = (n: number) => `calc(${n.toFixed(2)} * var(--u))`;

/** The rounded back of a hardback, as narrow strips of cloth standing around a shallow curve. */
function spine(thick: number) {
  const bulge = thick * 0.2;
  const at = (i: number) => {
    const angle = Math.PI / 2 - (i / FACETS) * Math.PI;
    return { x: -bulge * Math.cos(angle), z: (thick / 2) * Math.sin(angle) };
  };
  return Array.from({ length: FACETS }, (_, i) => {
    const [a, b] = [at(i), at(i + 1)];
    // A strip runs from the front of the book to the back, turned to face out along the curve.
    const turn = (Math.atan2(a.x - b.x, a.z - b.z) * 180) / Math.PI - 90;
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, wide: Math.hypot(b.x - a.x, b.z - a.z) + 0.9, turn, shade: 0.06 + 0.62 * Math.abs((i + 0.5) / FACETS - 0.26) };
  });
}

export interface VolumeProps extends Omit<CoverProps, "width" | "height"> {
  /** Height of a board 100 wide, and how thick the book is. */
  tall: number;
  thick: number;
}

/** A hardback standing on the shelf, turned a little so its rounded spine shows. It is built in depth, so its angles are true. */
export function Volume({ tall, thick, ...cover }: VolumeProps) {
  const { cloth, deep, line } = clothOf(cover.bookId);
  return (
    <span className={s.volume} style={{ "--cloth": cloth, "--deep": deep, "--line": line, "--tall": tall, "--thick": thick } as CSSProperties} data-volume aria-hidden="true">
      <span className={s.ground} />
      <span className={s.turn}>
        <span className={s.behind} />
        {spine(thick).map((f, i) => (
          <i
            key={i} className={s.facet}
            style={{ width: u(f.wide), marginLeft: u(-f.wide / 2), "--dark": `${(f.shade * 100).toFixed(1)}%`, transform: `translate3d(${u(f.x)}, 0, ${u(f.z)}) rotateY(${f.turn.toFixed(1)}deg)` } as CSSProperties}
          />
        ))}
        <span className={s.board}><Cover {...cover} width={400} height={4 * tall} /></span>
      </span>
    </span>
  );
}
