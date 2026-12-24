"use client";
/* eslint-disable @next/next/no-img-element -- A still picture that is already the right size. */

import Link from "next/link";
import { useSyncExternalStore, type CSSProperties } from "react";
import { lightOf } from "@/lib/citadel/lamps";
import type { Plan } from "@/lib/citadel/types";
import { changeCount, readKept, watchKept } from "@/lib/client/citadelKept";
import dark from "./art/city-dark.webp";
import lit from "./art/city-lit.webp";
import places from "./art/windows.json";
import s from "./City.module.css";

type Box = [left: number, top: number, width: number, height: number];
/** Where the window of every idea is in the picture, as a share of it. */
const WINDOWS = places as unknown as Record<string, Record<string, Box>>;
/** The idea whose line stands on the first page. Its window waits for somebody who has not read anything yet. */
const WAITING = { bookId: "emerson-self-reliance", nodeId: "travel-cannot-escape" };
const GLOW = { bright: 1, dim: 0.5, out: 0 };

interface Lit { box: Box; glow: number }

/** Every lamp this reader has lit in the books of the shelf, read from this browser only. */
function lamps(now: number): Lit[] {
  return Object.entries(WINDOWS).flatMap(([bookId, rooms]) => {
    const plan: Plan = { bookId, joins: [], towers: [{ topicId: bookId, title: "", rooms: Object.keys(rooms).map((nodeId) => ({ nodeId, title: "" })) }] };
    const kept = readKept(plan);
    return Object.entries(kept.lamps).flatMap(([id, lamp]) => {
      const glow = GLOW[lightOf(lamp, now)];
      return glow > 0 && rooms[id] ? [{ box: rooms[id], glow }] : [];
    });
  });
}

const NONE: Lit[] = [];
let seen: { count: number; lit: Lit[] } | null = null;
/** Looked up again only when something kept has changed. */
function look(): Lit[] {
  const count = changeCount();
  if (seen?.count !== count) {
    const lit = lamps(Date.now());
    seen = { count, lit: lit.length > 0 ? lit : NONE };
  }
  return seen.lit;
}

const WORDS = ["", "One window is", "Two windows are", "Three windows are", "Four windows are", "Five windows are", "Six windows are", "Seven windows are", "Eight windows are", "Nine windows are"];

/** The city that remembers, seen from far away. A still picture of the real one, with only this reader's windows lit. */
export function City() {
  const mine = useSyncExternalStore(watchKept, look, () => NONE);
  const shown = mine.length > 0 ? mine : [{ box: WINDOWS[WAITING.bookId][WAITING.nodeId], glow: 1 }];
  return (
    <section className={s.city} aria-label="The city of what you remember">
      <Link href="/palace" prefetch={false}>
        <span className={s.picture} aria-hidden="true">
          <img src={dark.src} width={dark.width} height={dark.height} alt="" loading="lazy" decoding="async" />
          {shown.map(({ box: [left, top, width, height], glow }) => (
            <i
              key={`${left} ${top}`} data-alone={mine.length === 0}
              style={{
                left: `${left * 100}%`, top: `${top * 100}%`, width: `${width * 100}%`, height: `${height * 100}%`, "--glow": glow,
                "--lit": `url(${lit.src})`, "--size": `${100 / width}% ${100 / height}%`, "--at": `${(left / (1 - width)) * 100}% ${(top / (1 - height)) * 100}%`,
              } as CSSProperties}
            />
          ))}
        </span>
        <span className={s.words}>
          <strong>{mine.length === 0 ? "One window is waiting for you." : `${WORDS[mine.length] ?? `${mine.length} windows are`} lit by what you remember.`}</strong>
          <b>Go to the city</b>
        </span>
      </Link>
    </section>
  );
}
