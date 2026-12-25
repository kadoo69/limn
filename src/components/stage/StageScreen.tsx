"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { By } from "@/components/By";
import { LampButton } from "@/components/LampButton";
import { Morning } from "@/components/Morning";
import { Wordmark } from "@/components/Wordmark";
import { CloseIcon, SoundIcon } from "@/components/icons";
import { Play, type PlayView } from "@/lib/client/stage/play";
import { STAGES } from "@/lib/client/stage/stages";
import { stateAt, type Mood } from "@/lib/client/stage/stageTypes";
import { say } from "@/lib/client/stage/words";
import type { World } from "@/lib/client/stage/world";
import { wordsFor } from "@/lib/client/words";
import type { Scene } from "@/lib/types";
import { Evening } from "./Evening";
import { FlatStage } from "./FlatStage";
import { BackIcon, PartsIcon, PauseIcon } from "./icons";
import { Lines } from "./Lines";
import { Parts } from "./Parts";
import { Stage3D } from "./Stage3D";
import s from "./stage.module.css";

const OPEN_MS = 1_900;
const TURN_MS = 1_150;
/** Long enough to see that it is a book before it opens. */
const SHUT_MS = 800;
const SLIP_MS = 900;
const MOODS: Mood[] = ["dawn", "day", "gold", "hearth", "dusk"];

/** The lamp says here what it says beside a book. */
const { lampOn, lampOff } = wordsFor("en-IN");
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const REDUCED = "(prefers-reduced-motion: reduce)";
const watchReduced = (tell: () => void) => {
  const query = matchMedia(REDUCED);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};

interface Props { scene: Scene; sourceId: string | null }

/** A closed book, a choice of who to be, and the scene that stands up out of it. */
export function StageScreen({ scene, sourceId }: Props) {
  const def = STAGES[scene.stage];
  const roles = useMemo(() => scene.cast.filter((role) => role.playable), [scene]);
  const cues = useMemo(() => scene.lines.map((line) => line.cue), [scene]);
  const [phase, setPhase] = useState<"choose" | "play" | "end">("choose");
  const [mine, setMine] = useState<ReadonlySet<string>>(new Set());
  const [sharing, setSharing] = useState(false);
  const [recasting, setRecasting] = useState(false);
  const [flat, setFlat] = useState(false);
  const [open, setOpen] = useState(false);
  /** The part being pointed at. Its figure steps into the light before it is chosen. */
  const [hint, setHint] = useState<string | null>(null);
  const [view, setView] = useState<PlayView | null>(null);
  const quiet = useSyncExternalStore(watchReduced, () => matchMedia(REDUCED).matches, () => false);

  const world = useRef<World | null>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const lamp = useRef<HTMLElement>(null);
  const screen = useRef<HTMLElement>(null);
  const play = useRef<Play | null>(null);
  const page = useRef(0);
  const saidAt = useRef(-SLIP_MS);
  const [ready] = useState(() => {
    let done = () => {};
    const promise = new Promise<void>((resolve) => (done = resolve));
    return { promise, done };
  });
  const stand = useCallback((made: World) => {
    world.current = made;
    ready.done();
  }, [ready]);
  const lieFlat = useCallback(() => {
    world.current = null;
    setFlat(true);
    ready.done();
  }, [ready]);

  useEffect(() => {
    const made = new Play(scene, {
      onChange: setView,
      onLine: (index) => {
        const next = stateAt(def, cues, index).page;
        const turned = next !== page.current;
        page.current = next;
        return turned ? sleep(TURN_MS) : Promise.resolve();
      },
      onLevel: (level) => {
        world.current?.level(level);
        lamp.current?.style.setProperty("--level", level.toFixed(3));
      },
      // The reader's words light up as their voice goes along the line.
      onSpoken: (share) => {
        const words = line.current?.children ?? [];
        for (let i = 0; i < words.length; i++) (words[i] as HTMLElement).dataset.lit = String(i < share * words.length);
      },
      onEnd: () => {
        setOpen(false);
        setPhase("end");
      },
    });
    play.current = made;
    return () => made.stop();
  }, [scene, def, cues]);

  // Nothing has to be pressed for the book to open.
  useEffect(() => {
    let gone = false;
    void ready.promise.then(() => sleep(SHUT_MS)).then(() => !gone && setOpen(true));
    return () => {
      gone = true;
    };
  }, [ready]);

  const begin = (parts: ReadonlySet<string>) => {
    setMine(parts);
    setSharing(false);
    setPhase("play");
    page.current = 0;
    screen.current?.focus();
    setHint(null);
    setOpen(true);
    void play.current?.begin(parts, ready.promise.then(() => sleep(open || quiet ? 200 : OPEN_MS)));
  };
  const recast = (parts: ReadonlySet<string>) => {
    setMine(parts);
    setRecasting(false);
    play.current?.recast(parts);
  };
  const askParts = () => {
    play.current?.pause(true);
    setRecasting(true);
  };

  const playing = phase === "play" && view !== null;
  useEffect(() => {
    if (!playing || recasting) return;
    const press = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key === " " && !on.closest("button, a")) {
        e.preventDefault();
        if (view.turn === "yours" && !view.paused) {
          saidAt.current = e.timeStamp;
          play.current?.said();
          // A second tap just after a line is a slip, not a wish to pause.
        } else if (e.timeStamp - saidAt.current > SLIP_MS) play.current?.pause(!view.paused);
      } else if (e.key === "ArrowLeft") play.current?.back();
      else if (e.key === "m") play.current?.mute(!view.muted);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [playing, recasting, view]);

  const index = view?.index ?? 0;
  const state = useMemo(() => {
    const now = stateAt(def, cues, phase === "choose" ? 0 : index);
    // The book closes in plain daylight, so the last page is easy to read.
    return phase === "end" ? { ...now, mood: "day" as const } : now;
  }, [def, cues, phase, index]);
  const who = scene.lines[index].who;
  const speaker = playing && !view.paused ? (who === "narrator" ? null : who) : hint;
  const yours = playing && view.turn === "yours";
  const stage = { scene, def, state, speaker, open, quiet };
  const lang = scene.language.slice(0, 2);
  const next = roles.find((role) => !mine.has(role.id)) ?? roles[0];

  return (
    <main ref={screen} className={s.stage} data-phase={phase} data-mood={state.mood} tabIndex={-1}>
      <div className={s.room} aria-hidden="true">{MOODS.map((mood) => <i key={mood} data-mood={mood} data-on={state.mood === mood} />)}</div>
      {flat ? <FlatStage {...stage} /> : <Stage3D {...stage} resting={phase === "choose" || phase === "end" || (playing && view.paused)} onReady={stand} onFail={lieFlat} />}

      <header className={s.top}>
        <Wordmark />
        <div className={s.tools} role="group" aria-label={say.controls}>
          <LampButton on={lampOn} off={lampOff} />
          {playing && (
            <>
              <button type="button" aria-label={say.back} title={say.back} disabled={index === 0} onClick={() => play.current?.back()}><BackIcon /></button>
              <button type="button" aria-label={view.paused ? say.resume : say.pause} title={view.paused ? say.resume : say.pause} onClick={() => play.current?.pause(!view.paused)}><PauseIcon paused={view.paused} /></button>
              <button type="button" aria-label={view.muted ? say.unmute : say.mute} title={view.muted ? say.unmute : say.mute} onClick={() => play.current?.mute(!view.muted)}><SoundIcon off={view.muted} /></button>
              <button type="button" aria-label={say.parts} title={say.parts} aria-expanded={recasting} onClick={askParts}><PartsIcon /></button>
              <Link href="/" aria-label={say.leave} title={say.leave}><CloseIcon /></Link>
            </>
          )}
        </div>
      </header>

      {phase === "choose" && (
        <section className={s.foot} data-choose aria-labelledby="scene-title">
          <h1 id="scene-title" lang={lang}>{scene.title} <small>{scene.author}</small></h1>
          <p className={s.pick}>{sharing ? say.choose : say.pick}</p>
          {sharing ? (
            <Parts roles={roles} mine={mine} done={say.begin} onDone={begin} />
          ) : (
            <ul className={s.roles}>
              {roles.map((role) => (
                <li key={role.id}>
                  <button type="button" onClick={() => begin(new Set([role.id]))} onPointerEnter={() => setHint(role.id)} onPointerLeave={() => setHint(null)} onFocus={() => setHint(role.id)} onBlur={() => setHint(null)}>
                    <b>{say.be(role.name)}</b><small>{role.about}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={`link ${s.share}`} onClick={() => setSharing(!sharing)}>{sharing ? say.alone : say.share}</button>
        </section>
      )}

      {playing && !recasting && (
        <div className={s.foot}>
          <Lines scene={scene} view={view} text={line} />
          <div className={s.turn} data-shown={yours && !view.paused} inert={!yours || view.paused}>
            <div className={s.taps}>
              <button type="button" className={s.said} onClick={() => play.current?.said()}>
                <i ref={lamp} data-on={view.listening} aria-hidden="true" />{say.saidIt}
              </button>
              <button type="button" className={s.forMe} onClick={() => play.current?.sayForMe()}>{say.forMe}</button>
            </div>
            <p className={s.note} role="status">
              {!yours ? "" : view.mic ? say.mic[view.mic] : view.listening ? (view.again ? say.again : say.listening) : say.aloud}
              {yours && view.mic === "silent" && <> <button type="button" className="link" onClick={() => play.current?.listenAgain()}>{say.listenAgain}</button></>}
            </p>
          </div>
          {view.voice && <p className={s.by} data-flat={flat}><By model={view.voice === "recorded" ? "stories" : "bulbul"} did="Voices" on={!yours && !view.paused && !view.muted} /></p>}
          {view.paused && <button type="button" className={`press ${s.carry}`} onClick={() => play.current?.pause(false)}>{say.resume}</button>}
          {view.voicesOut && !yours && !view.paused && <p className={s.out} role="status">{say.voicesOut}</p>}
          {flat && <p className={s.out}>{say.flat}</p>}
        </div>
      )}
      {playing && recasting && (
        <section className={s.foot} aria-labelledby="parts-title">
          <h2 id="parts-title" className={s.partsTitle}>{say.partsTitle}</h2>
          <Parts roles={roles} mine={mine} done={say.resume} onDone={recast} />
        </section>
      )}

      {phase === "end" && <Morning />}
      {phase === "end" && (
        <section className={s.foot} data-choose aria-labelledby="scene-title">
          <h1 id="scene-title" lang={lang}>{scene.title} <small>{scene.author}</small></h1>
          <p className={s.pick}>{say.finished}</p>
          <div className={s.after}>
            <button type="button" className="press" onClick={() => begin(new Set([next.id]))}>{say.playAgain(next.name)}</button>
            {sourceId && <Link className="link" href={`/read/${sourceId}`}>{say.source}</Link>}
            <Link className="link" href="/">{say.home}</Link>
          </div>
          <p className={s.note}>{scene.sourceNote} {say.madeVoices}</p>
        </section>
      )}
      {/* After the words, so it can see where they are. It lies under them. */}
      <Evening def={def} state={state} speaker={speaker} line={yours && !view.paused && !recasting ? line : null} index={index} flat={flat} />
    </main>
  );
}
