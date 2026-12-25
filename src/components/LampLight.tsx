"use client";

import { useSyncExternalStore } from "react";
import { switchStore, turnLamp } from "@/lib/client/lamp";
import s from "./Lamp.module.css";

/** The lamp beside the book, partly out of the picture. All the light on the page comes from it. Pressing it lights it or puts it out. */
export function Lamp({ on: onLabel, off: offLabel }: { on: string; off: string }) {
  const on = useSyncExternalStore(switchStore.subscribe, switchStore.get, switchStore.getOnServer);
  const label = on ? offLabel : onLabel;
  return (
    <button type="button" className={s.lamp} data-lit-lamp={on} aria-label={label} title={label} onClick={(e) => turnLamp(e.currentTarget.querySelector("[data-bulb]") ?? e.currentTarget)}>
      <svg viewBox="0 0 190 230" width="190" height="230" aria-hidden="true">
        <g className={s.arm}>
          <path d="M118 48 L204 156" />
          <path d="M106 62 L192 170" />
          <circle cx="110" cy="56" r="11" />
        </g>
        <g transform="translate(110 56) rotate(38)">
          <ellipse className={s.bulb} data-bulb cx="0" cy="76" rx="19" ry="17" />
          <path className={s.inner} d="M-50 74 Q0 92 50 74 Q0 60 -50 74Z" />
          <path className={s.shade} d="M-15 -8 Q0 -14 15 -8 L50 74 Q0 60 -50 74Z" />
          <path className={s.lit} d="M-15 -8 Q-9 -11 -4 -11.5 L-24 66.5 Q-38 69 -50 74Z" />
          <path className={s.cap} d="M-11 -24 Q0 -29 11 -24 L15 -6 Q0 -12 -15 -6Z" />
        </g>
      </svg>
    </button>
  );
}

/** What the lamp does to the page: bright beside it, dusk at the far corner. Two still washes that nothing moves. */
export function LampLight() {
  return <div className="lamplight" aria-hidden="true" />;
}
