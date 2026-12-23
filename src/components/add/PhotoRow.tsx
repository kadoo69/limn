"use client";

import { useState } from "react";
import { desk, type AddState, type Source } from "@/lib/client/addChapter";
import { MAX_PAGES } from "@/lib/client/chapter";
import { Details } from "./Details";
import { FileButton } from "./FileButton";
import { SceneTop } from "./SceneTop";
import s from "./add.module.css";

/** Photos in reading order. Tap one to move it or take it out. */
export function PhotoRow({ state, source, live }: { state: AddState; source: Extract<Source, { kind: "photo" }>; live: boolean | null }) {
  const { photos } = source;
  const [held, setHeld] = useState<string | null>(null);
  const at = photos.findIndex((p) => p.id === held);
  const one = photos.length === 1;

  const move = (by: number) => {
    const next = [...photos];
    const [photo] = next.splice(at, 1);
    next.splice(at + by, 0, photo);
    desk.setPhotos(next);
  };

  return (
    <section className={s.choose} aria-label="Your photos">
      <SceneTop
        title={one ? "One page" : `${photos.length} pages, in this order`}
        line={one ? "Add the next page if there is one." : "Tap a page to move it."}
        other="Use something else"
      />
      <div className={s.pick}>
        <ol className={s.photos}>
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button
                type="button" className={s.photo} aria-pressed={photo.id === held} aria-label={`Page ${i + 1}, ${photo.name}`}
                onClick={() => setHeld(photo.id === held ? null : photo.id)}
              >
                <span style={{ backgroundImage: `url(${photo.url})` }} />
                <span className={s.folio}>{i + 1}</span>
              </button>
            </li>
          ))}
          {photos.length < MAX_PAGES && (
            <li><FileButton className={s.blank} accept="image/*"><span>Add a page</span></FileButton></li>
          )}
        </ol>
        {at >= 0 && (
          <div className={s.photoTools} role="group" aria-label={`Page ${at + 1}`}>
            <button type="button" className={`link ${s.link}`} disabled={at === 0} onClick={() => move(-1)}>Earlier</button>
            <button type="button" className={`link ${s.link}`} disabled={at === photos.length - 1} onClick={() => move(1)}>Later</button>
            <button type="button" className={`link ${s.link}`} onClick={() => {
              setHeld(null);
              desk.setPhotos(photos.filter((p) => p.id !== held));
            }}>Take it out</button>
          </div>
        )}
        <Details
          state={state} live={live} action="Find the questions"
          sends={`${one ? "This photo leaves" : `These ${photos.length} photos leave`} this device. Sarvam Document AI reads ${one ? "it and keeps it" : "them and keeps them"} for 8 days.`}
        />
      </div>
    </section>
  );
}
