import type { RefObject } from "react";
import type { PlayView } from "@/lib/client/stage/play";
import { say } from "@/lib/client/stage/words";
import type { Scene } from "@/lib/types";
import s from "./stage.module.css";

interface Props { scene: Scene; view: PlayView; text: RefObject<HTMLParagraphElement | null> }

/** The line being said, in large print, with the one before it and the one after it standing back. */
export function Lines({ scene, view, text }: Props) {
  const { index, turn } = view;
  const line = scene.lines[index];
  const yours = turn === "yours";
  const lang = scene.language.slice(0, 2);
  const nameOf = (who: string) => scene.cast.find((role) => role.id === who)?.name ?? say.narrator;

  const around = (at: number, place: string) => {
    const other = scene.lines[at];
    return <p key={place + at} className={s.around} data-place={place} lang={other && lang} aria-hidden="true">{other?.text}</p>;
  };
  return (
    <section className={s.lines} aria-label={say.lines}>
      {around(index - 1, "before")}
      <div key={index} className={s.now} data-yours={yours}>
        <p className={s.who}>{yours ? say.yours(nameOf(line.who)) : nameOf(line.who)}</p>
        <p ref={text} className={s.line} lang={lang} data-long={line.text.length > 95} aria-live={yours || view.muted ? "polite" : "off"}>
          {line.text.split(" ").map((word, i) => <span key={i}>{word} </span>)}
        </p>
      </div>
      {around(index + 1, "after")}
    </section>
  );
}
