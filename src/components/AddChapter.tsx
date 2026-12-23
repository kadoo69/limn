"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { desk } from "@/lib/client/addChapter";
import { api } from "@/lib/client/api";
import { ChoosePages } from "./add/ChoosePages";
import { Invitation } from "./add/Invitation";
import { OwnShelf } from "./add/OwnShelf";
import { PastedText } from "./add/PastedText";
import { PhotoRow } from "./add/PhotoRow";
import { useDrops } from "./add/useDrops";
import { Wait } from "./add/Wait";
import s from "./add/add.module.css";

/** Bring your own book: drop anything readable, choose a chapter, and get the questions it answers. */
export function AddChapter() {
  const root = useRef<HTMLDivElement>(null);
  const state = useSyncExternalStore(desk.subscribe, desk.getState, desk.getServerState);
  const [live, setLive] = useState<boolean | null>(null);
  const over = useDrops(root);
  const { stage, source, work } = state;

  useEffect(() => {
    let here = true;
    void api.health().then((h) => h.live, () => false).then((on) => here && setLive(on));
    void desk.resume();
    return () => {
      here = false;
      // Once the reader has gone to their book, the desk is cleared for the next one.
      if (desk.getState().work?.phase === "ready") desk.finish();
    };
  }, []);

  const scene = stage === "working" ? "work" : stage === "choosing" ? (source?.kind ?? "empty") : "empty";
  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className={s.add} data-over={over}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={scene} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.18 } }}
            transition={{ duration: 0.5, ease: [0.22, 0.8, 0.24, 1] }}
          >
            {scene === "empty" && <Invitation state={state} over={over} live={live} />}
            {scene === "pdf" && source?.kind === "pdf" && <ChoosePages state={state} source={source} live={live} />}
            {scene === "photo" && source?.kind === "photo" && <PhotoRow state={state} source={source} live={live} />}
            {scene === "text" && source?.kind === "text" && <PastedText state={state} source={source} live={live} />}
            {scene === "work" && work && <Wait work={work} canChoose={source !== null} />}
          </motion.div>
        </AnimatePresence>
        <OwnShelf crowded={work?.trouble?.fix === "keep"} />
      </div>
    </MotionConfig>
  );
}
