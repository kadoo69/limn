import { useId } from "react";
import { clothOf } from "./Cover";

const EDGES = [0, 1, 2, 3, 4, 5, 6];

/** Half of an open book seen from above, drawn for the right-hand side and mirrored for the left. */
export function OpenHalf({ side, bookId }: { side: "left" | "right"; bookId: string }) {
  const id = useId();
  const { cloth, deep } = clothOf(bookId);
  const page = "M0 34C20 16 62 12 118 14L494 20Q500 20 500 26V772Q500 778 494 778L118 783C62 785 20 782 0 766Z";
  return (
    <svg className="open-half" viewBox="0 0 540 800" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}page`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#cdb89c" /><stop offset="0.035" stopColor="#e6d8c3" /><stop offset="0.11" stopColor="#f8f1e5" />
          <stop offset="0.3" stopColor="#fffdf8" /><stop offset="0.8" stopColor="#fffcf6" /><stop offset="1" stopColor="#f7efe2" />
        </linearGradient>
        <linearGradient id={`${id}morning`} x1={side === "right" ? "0" : "1"} x2={side === "right" ? "1" : "0"} y1="0" y2="1">
          <stop offset="0" stopColor="#ff9a63" stopOpacity="0.16" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#8a5a38" stopOpacity="0.09" />
        </linearGradient>
        <linearGradient id={`${id}board`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.3" /><stop offset="0.08" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor={deep} stopOpacity="0.7" /></linearGradient>
      </defs>
      <g transform={side === "left" ? "translate(540 0) scale(-1 1)" : undefined}>
        <rect x="-4" y="4" width="526" height="792" rx="7" fill={cloth} />
        <rect x="-4" y="4" width="526" height="792" rx="7" fill={`url(#${id}board)`} />
        {EDGES.map((i) => (
          <path key={i} d={page} transform={`translate(${13 - i * 2} ${3 - i * 0.45})`} fill={i % 2 ? "#efe3d1" : "#fbf4e8"} stroke="#c9b496" strokeOpacity="0.55" strokeWidth="0.6" />
        ))}
        <path d={page} fill={`url(#${id}page)`} />
        <path d={page} fill={`url(#${id}morning)`} />
      </g>
    </svg>
  );
}
