"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { PLACES, type Here } from "./places";
import s from "./SiteNav.module.css";

export type { Here };

/** The same five places, in the same order and with the same names, on every page outside a book. A phone has them on a sheet behind one word. */
export function SiteNav({ here = null }: { here?: Here | null }) {
  const id = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const places = PLACES.map(({ id, href, name }) => (
    <Link key={id} href={href} aria-current={id === here ? "page" : undefined} onClick={() => sheet.current?.matches(":popover-open") && sheet.current.hidePopover()}>{name}</Link>
  ));
  return (
    <nav className={s.nav} aria-label="Limn">
      <div className={s.row}>{places}</div>
      <button type="button" className={s.menu} popoverTarget={id}>Menu<i aria-hidden="true" /></button>
      <div ref={sheet} id={id} popover="auto" className={s.sheet}>
        {places}
        <button type="button" className={s.close} popoverTarget={id} popoverTargetAction="hide">Close</button>
      </div>
    </nav>
  );
}