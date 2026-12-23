import { useId } from "react";
import { Cover, clothOf, type CoverProps } from "./Cover";

const LEAVES = Array.from({ length: 13 }, (_, i) => i);

/** A closed book standing a little turned, so its spine and the top of its pages show. The board is its own group so it can open. */
export function Volume(props: CoverProps) {
  const id = useId();
  const { cloth, deep, line } = clothOf(props.bookId);
  return (
    <svg className="volume" viewBox="0 0 500 720" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}spine`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#1a0f09" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#1a0f09" stopOpacity="0.16" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#1a0f09" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id={`${id}leaf`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#d9c9b4" /><stop offset="0.25" stopColor="#fbf5ea" /><stop offset="1" stopColor="#fffdf8" />
        </linearGradient>
        <filter id={`${id}far`} x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="16" /></filter>
        <filter id={`${id}near`} x="-10%" y="-300%" width="120%" height="700%"><feGaussianBlur stdDeviation="4" /></filter>
      </defs>
      <g className="volume-shadow">
        <path d="M24 652L68 676H486L470 690H90Z" fill="#6b3a1e" opacity="0.34" filter={`url(#${id}far)`} />
        <path d="M22 646L62 668H462V674H62Z" fill="#3a2012" opacity="0.5" filter={`url(#${id}near)`} />
      </g>
      <g className="volume-body">
        {/* Back board, then the block of pages seen from above */}
        <path d="M18 40L418 40L462 66L62 66Z" fill={deep} />
        <path d="M24 44H414L454 66H64Z" fill={`url(#${id}leaf)`} />
        {LEAVES.map((i) => <path key={i} d={`M${26 + i * 3} ${45.500 + i * 1.600}H${416 + i * 3}`} stroke="#b79f83" strokeOpacity="0.5" strokeWidth="0.7" />)}
        <path d="M18 40L62 66V666L18 636Q15 633 15 628V46Q15 41 18 40Z" fill={cloth} />
        <path d="M18 40L62 66V666L18 636Q15 633 15 628V46Q15 41 18 40Z" fill={`url(#${id}spine)`} />
        <path d="M17 96L62 124M17 100L62 128M17 566L62 594M17 570L62 598" stroke={line} strokeOpacity="0.55" strokeWidth="1" />
        <rect x="62" y="69" width="393" height="594" fill={`url(#${id}leaf)`} />
        <path d="M449 70V662M452 70V662M446.500 70V662" stroke="#cdb99e" strokeWidth="0.7" />
        <g className="volume-board"><g transform="translate(62 66)"><Cover {...props} /></g></g>
      </g>
    </svg>
  );
}
