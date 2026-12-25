"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { lightOf } from "@/lib/citadel/lamps";
import type { Plan } from "@/lib/citadel/types";
import { changeCount, readKept, watchKept } from "@/lib/client/citadelKept";
import places from "./art/city.json";
import s from "./End.module.css";

/** How many windows this reader has lit in the books of the shelf, read from this browser only. */
function countLit(now: number): number {
  return Object.entries(places).reduce((sum, [bookId, { windows }]) => {
    const plan: Plan = { bookId, joins: [], towers: [{ topicId: bookId, title: "", rooms: Object.keys(windows).map((nodeId) => ({ nodeId, title: "" })) }] };
    return sum + Object.entries(readKept(plan).lamps).filter(([id, lamp]) => id in windows && lightOf(lamp, now) !== "out").length;
  }, 0);
}

let seen: { at: number; lit: number } | null = null;
/** Counted again only when something kept has changed. */
function look(): number {
  const at = changeCount();
  if (seen?.at !== at) seen = { at, lit: countLit(Date.now()) };
  return seen.lit;
}

const WORDS = ["", "One window is", "Two windows are", "Three windows are", "Four windows are", "Five windows are", "Six windows are", "Seven windows are", "Eight windows are", "Nine windows are"];

/** The last thing on the page, at night: what makes this one different, and the way to the reader's own city. */
export function End() {
  const lit = useSyncExternalStore(watchKept, look, () => 0);
  return (
    <section className={s.end} aria-labelledby="end-title">
      <h2 id="end-title">Every other app reads you a book. <em>This one reads you back.</em></h2>
      <p>{lit > 0 ? `${WORDS[lit] ?? `${lit} windows are`} lit in your city by what you remember.` : "Every idea you can still say in your own words keeps a window lit in your city."}</p>
      <Link className="press" href="/palace" prefetch={false}>Your palace</Link>
    </section>
  );
}
