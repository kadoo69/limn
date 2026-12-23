"use client";

import { useEffect, useRef } from "react";
import { playFolio } from "@/lib/client/folio";
import { typeset } from "@/lib/client/typeset";
import bloom from "./bloom.webp";
import { Cover } from "./Cover";
import { Engraving } from "./engravings";
import { FolioMap, type FolioIdea } from "./FolioMap";
import { OpenHalf } from "./OpenBook";
import weave from "./weave.webp";

export interface FolioStory { bookId: string; passage: string; ideas: FolioIdea[]; told: string; said: string; note: string }

/** The book on Home. It is drawn closed, opens once when it is seen, and rests open on its map. */
export function Folio({ story }: { story: FolioStory }) {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.dataset.state = "open";
      return;
    }
    let stop = () => {};
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      stop = playFolio(root);
    }, { threshold: 0.35 });
    seen.observe(root);
    return () => {
      seen.disconnect();
      stop();
    };
  }, []);

  const { bookId, passage, ideas, told, said, note } = story;
  const idea = ideas.find((i) => i.id === told);
  return (
    <figure className="folio">
      <div className="folio-stage" ref={stage} data-state="shut" role="img" aria-label={`An open book. Someone says, “${said}” and ink spreads through the idea “${idea?.title}”.`}>
        <div className="folio-book">
          <div className="folio-shadow" />
          <div className="folio-right">
            <OpenHalf side="right" bookId={bookId} />
            <p className="folio-passage">{typeset(passage).split(" ").map((word, i) => <span key={i}>{word} </span>)}</p>
            <FolioMap ideas={ideas} told={told} bloom={bloom.src} />
            <p className="folio-said">{`“${said}”`.split(" ").map((word, i) => <span key={i}>{word} </span>)}</p>
          </div>
          <div className="folio-cover">
            <div className="folio-front"><svg viewBox="0 0 400 600" preserveAspectRatio="none"><Cover bookId={bookId} title={["The Principles", "of Psychology"]} author="William James" lang="en-IN" weave={weave.src} /></svg></div>
            <div className="folio-back">
              <OpenHalf side="left" bookId={bookId} />
              <TitlePage bookId={bookId} />
            </div>
          </div>
        </div>
        <div className="folio-light pen-light"><i /><b /></div>
      </div>
      <figcaption>{note}</figcaption>
    </figure>
  );
}

function TitlePage({ bookId }: { bookId: string }) {
  return (
    <svg className="folio-title-page" viewBox="0 0 540 800">
      <text x="262" y="164" textAnchor="middle" fontSize="23">IV</text>
      <text x="262" y="232" textAnchor="middle" fontSize="70" letterSpacing="-2.500">Habit</text>
      <g transform="translate(133 300) scale(0.86)"><Engraving bookId={bookId} line="#4a372c" accent="#d44a20" /></g>
      <text x="262" y="660" textAnchor="middle" fontSize="21" fontStyle="italic">William James, 1890</text>
    </svg>
  );
}
