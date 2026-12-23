import { useId } from "react";
import { clothOf } from "./Cover";

const LEAVES = [0, 1, 2, 3, 4];

/** Half of an open book seen from above, drawn for the right-hand side and mirrored for the left. */
export function OpenHalf({ side, bookId }: { side: "left" | "right"; bookId: string }) {
  const id = useId();
  const { cloth, deep } = clothOf(bookId);
  // The paper swells as it leaves the gutter, then lies flat to a square edge.
  const page = "M0 19C22 7 66 5 120 7.500L486 11Q490 11 490 15V605Q490 609 486 609L120 612.500C66 615 22 613 0 601Z";
  return (
    <svg viewBox="0 0 500 620" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}page`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#d9c8b2" /><stop offset="0.025" stopColor="#ebe0d0" /><stop offset="0.085" stopColor="#f8f2e9" />
          <stop offset="0.22" stopColor="#fffdf9" /><stop offset="0.9" stopColor="#fffefb" /><stop offset="1" stopColor="#fbf6ee" />
        </linearGradient>
        <linearGradient id={`${id}morning`} x1={side === "right" ? "0.2" : "0.8"} x2={side === "right" ? "0.8" : "0.2"} y1="0" y2="1">
          <stop offset="0" stopColor="#ff9a63" stopOpacity="0.09" /><stop offset="0.45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#8a5a38" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id={`${id}board`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.22" /><stop offset="0.06" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor={deep} stopOpacity="0.6" /></linearGradient>
      </defs>
      <g transform={side === "left" ? "translate(500 0) scale(-1 1)" : undefined}>
        <path d="M-2 1H495Q499 1 499 5V615Q499 619 495 619H-2Z" fill={cloth} />
        <path d="M-2 1H495Q499 1 499 5V615Q499 619 495 619H-2Z" fill={`url(#${id}board)`} />
        {LEAVES.map((i) => (
          <path key={i} d={page} transform={`translate(${4.6 - i * 1.150} ${1.4 - i * 0.35})`} fill={i % 2 ? "#f1e8da" : "#fdf9f2"} stroke="#cdbca4" strokeOpacity="0.5" strokeWidth="0.5" />
        ))}
        <path d={page} fill={`url(#${id}page)`} />
        <path d={page} fill={`url(#${id}morning)`} />
      </g>
    </svg>
  );
}
