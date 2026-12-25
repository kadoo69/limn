"use client";

import { useSyncExternalStore } from "react";
import { switchStore, turnLamp } from "@/lib/client/lamp";
import { LampIcon } from "./icons";

/** Daylight or lamplight. One press, and the light spreads from here. */
export function LampButton({ on: onLabel, off: offLabel }: { on: string; off: string }) {
  const on = useSyncExternalStore(switchStore.subscribe, switchStore.get, switchStore.getOnServer);
  const label = on ? offLabel : onLabel;
  return (
    <button type="button" className="round" data-lit-lamp={on} aria-label={label} title={label} onClick={(e) => turnLamp(e.currentTarget)}>
      <LampIcon on={on} />
    </button>
  );
}
