import type { ReactNode } from "react";
import r from "@/components/citadel/Room.module.css";
import w from "@/components/citadel/Walk.module.css";
import s from "./palace.module.css";

/** Words said over the place: a heading above it, and what can be done below it. */
export function Told({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={w.say}>
      <header className={r.where}><h1 className={s.heading} role="status">{title}</h1></header>
      <footer className={r.foot}>{children}</footer>
    </div>
  );
}
