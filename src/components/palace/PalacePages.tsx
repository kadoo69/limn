"use client";

import { use, useLayoutEffect } from "react";
import { browser } from "react-dom";
import type { PalaceBook } from "@/lib/citadel/book";
import { lampHere } from "@/lib/client/lamp";
import { ExamplePalace } from "./ExamplePalace";
import { Joining } from "./Joining";
import { MyPalace } from "./MyPalace";
import { useWay } from "./way";

export function PalacePages({ shelf }: { shelf: PalaceBook[] }) {
  use(browser("What a reader remembers is kept in localStorage."));
  const way = useWay();
  useLayoutEffect(lampHere, []);
  if (way.example) return <ExamplePalace shelf={shelf} way={way} />;
  if (way.link !== null) return <Joining key={way.link} shelf={shelf} id={way.link} />;
  return <MyPalace shelf={shelf} way={way} />;
}
