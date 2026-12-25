import type { ReactNode } from "react";
import { shapeOf } from "../citadel/lanterns";
import s from "./together.module.css";

/** Somebody's name, with their lantern before it. The lantern has their colour and their own shape, the same as in the palace. */
export function Who({ tint, children }: { tint: number; children?: ReactNode }) {
  return <span className={s.who} data-who={tint % 4}><svg viewBox="-13 1 26 29" width="13" height="15" aria-hidden="true"><path d={shapeOf(tint)} /></svg>{children}</span>;
}
