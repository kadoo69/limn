"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { PLACES, type Here } from "./places";
import s from "./SiteNav.module.css";
import { showAround, type Spot } from "./tour/asked";

export type { Here };

/** In view are the books, the place the reader is in, and a look around the page. All five places are behind one word, on every page outside a book and at every size. */
export function SiteNav({ here = null }: { here?: Here | null }) {
  const id = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const link = ({ id, href, name }: (typeof PLACES)[number]) => (
    <Link key={id} href={href} aria-current={id === here ? "page" : undefined} onClick={() => sheet.current?.matches(":popover-open") && sheet.current.hidePopover()}>{name}</Link>
  );
  const places = PLACES.map(link);
  const inView = PLACES.filter(({ id }) => id === "books" || id === here).map(link);
  const spot: Spot = here === "together" || here === "palace" ? here : "home";
  const around = (
    <button
      type="button" className={s.around} data-tour="around"
      onClick={(e) => {
        if (sheet.current?.matches(":popover-open")) sheet.current.hidePopover();
        showAround(spot, "en", e.currentTarget);
      }}
    >
      Show me around
    </button>
  );
  return (
    <nav className={s.nav} aria-label="Limn">
      <div className={s.row}>{inView}</div>
      {around}
      <button type="button" className={s.menu} data-tour="menu" popoverTarget={id}>Menu<i aria-hidden="true" /></button>
      <div ref={sheet} id={id} popover="auto" className={s.sheet}>
        {places}
        {around}
        <button type="button" className={s.close} popoverTarget={id} popoverTargetAction="hide">Close</button>
      </div>
    </nav>
  );
}