"use client";

import { useEffect, useRef, useState } from "react";
import type { StageDef, StageState } from "@/lib/client/stage/stageTypes";
import type { World } from "@/lib/client/stage/world";
import type { Scene } from "@/lib/types";
import s from "./stage.module.css";

export interface StageProps {
  scene: Scene;
  def: StageDef;
  state: StageState;
  /** Whose light it is. Null while nobody in particular is speaking. */
  speaker: string | null;
  open: boolean;
  quiet: boolean;
}
interface Props extends StageProps {
  resting?: boolean;
  onReady: (world: World) => void;
  onFail: () => void;
}

/** The pop-up book in depth. three.js is fetched only when this stands on the page. */
export function Stage3D({ scene, def, state, speaker, open, quiet, resting = false, onReady, onFail }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World | null>(null);

  useEffect(() => {
    let gone = false;
    let made: World | null = null;
    const cancel = new AbortController();
    const element = canvas.current!;
    void (async () => {
      try {
        const { createWorld } = await import("@/lib/client/stage/world");
        const lines = scene.lines.map((l) => l.text);
        const book = getComputedStyle(document.body).getPropertyValue("--book");
        // The canvas can only print with letters that have already arrived.
        // A full stop in Hindi belongs to every Indian font, so asking for the whole list would fetch them all.
        const letters = scene.language.startsWith("hi") ? "var(--font-newsreader), var(--font-martel)".replace(/var\((.*?)\)/g, (_, name: string) => getComputedStyle(document.body).getPropertyValue(name)) : book;
        await Promise.all([`300 40px ${letters}`, `400 25px ${letters}`].map((font) => document.fonts.load(font, scene.title + scene.author + lines[0])));
        if (gone) return;
        const lang = scene.language.slice(0, 2);
        const next = await createWorld(
          element,
          def,
          { title: scene.title, author: scene.author, lang, lines, cloth: def.cloth, emblem: def.emblem },
          quiet,
          cancel.signal,
        );
        if (gone) {
          next.dispose();
          return;
        }
        made = next;
        setWorld(next);
        onReady(next);
      } catch {
        if (!gone) onFail();
      }
    })();
    element.addEventListener("webglcontextlost", onFail);
    return () => {
      gone = true;
      cancel.abort();
      element.removeEventListener("webglcontextlost", onFail);
      made?.dispose();
    };
  }, [scene, def, quiet, onReady, onFail]);

  useEffect(() => void world?.show(state), [world, state]);
  useEffect(() => void (open ? world?.open() : world?.shut()), [world, open]);
  useEffect(() => world?.speaker(speaker), [world, speaker]);
  useEffect(() => world?.idle?.(resting), [world, resting]);

  return <canvas ref={canvas} className={s.canvas} data-ready={world !== null} aria-hidden="true" />;
}
