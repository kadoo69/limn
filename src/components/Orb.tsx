import { useId } from "react";

/** A small sphere of the same warm light as the pen. Unlit it is a pearl. */
export function Orb({ lit }: { lit: boolean }) {
  const id = useId();
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <svg className="orb" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}body`} cx="0.5" cy="0.5" r="0.52" fx="0.5" fy="0.64">
          {lit ? (
            <>
              <stop offset="0" stopColor="#fffaf0" /><stop offset="0.2" stopColor="#ffeccf" /><stop offset="0.46" stopColor="#ffc496" />
              <stop offset="0.72" stopColor="#ff9058" /><stop offset="0.92" stopColor="#f26a35" /><stop offset="1" stopColor="#e25523" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#ffffff" /><stop offset="0.45" stopColor="#fbf7f1" /><stop offset="0.8" stopColor="#efe6db" /><stop offset="1" stopColor="#ddd0c1" />
            </>
          )}
        </radialGradient>
        <linearGradient id={`${id}rim`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" /><stop offset="0.35" stopColor="#fff" stopOpacity="0.1" /><stop offset="0.7" stopColor="#fff3e0" stopOpacity="0.1" /><stop offset="1" stopColor="#fff3e0" stopOpacity="0.8" />
        </linearGradient>
        <filter id={`${id}soft`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4.500" /></filter>
        <filter id={`${id}fine`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.700" /></filter>
        <filter id={`${id}cast`} x="-60%" y="-200%" width="220%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
        <clipPath id={`${id}ball`}><circle cx="60" cy="56" r="46" /></clipPath>
      </defs>
      <ellipse cx="60" cy="104" rx="33" ry="6" fill={lit ? "#e0551f" : "#6d5a4a"} opacity={lit ? 0.42 : 0.24} filter={url("cast")} />
      <circle cx="60" cy="56" r="46" fill={url("body")} />
      <g clipPath={url("ball")}>
        {/* Shade gathers under the crown, light pools at the foot, and the window sits high on the left. */}
        <path d="M12 52C16 26 36 11 60 11S104 26 108 52C98 34 80 25 60 25S22 34 12 52Z" fill={lit ? "#d9430f" : "#b9a895"} opacity={lit ? 0.4 : 0.35} filter={url("soft")} />
        <path d="M22 78C34 94 48 99 60 99S86 94 98 78C94 96 78 104 60 104S26 96 22 78Z" fill="#fff" opacity="0.85" filter={url("soft")} />
        <ellipse cx="46" cy="27" rx="17" ry="7" transform="rotate(-22 46 27)" fill="#fff" opacity="0.92" filter={url("fine")} />
      </g>
      <circle cx="60" cy="56" r="45.400" fill="none" stroke={url("rim")} strokeWidth="1.200" />
    </svg>
  );
}
