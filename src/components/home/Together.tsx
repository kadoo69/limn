import Link from "next/link";
import type { BookGraph } from "@/lib/types";
import { typeset } from "@/lib/client/typeset";
import { hand } from "./hand";
import { Page } from "./Page";
import s from "./Together.module.css";

/** One page of a real book. The words between these are cut out of it, so they stay the author's own. */
const PAGE = { from: "Thus it is:", to: " some are plagued", friend: "we are not poor in days, but wasteful of them", you: "Life is long enough, if you know how to use it.", note: "another is benumbed by sloth" };

/** The page as pieces of text, with the marked ones named. */
function piecesOf(book: BookGraph) {
  const text = book.pages[0]?.text ?? "";
  const cut = text.slice(text.indexOf(PAGE.from), text.indexOf(PAGE.to));
  const marks = (["friend", "you", "note"] as const).map((name) => ({ name, at: cut.indexOf(PAGE[name]) }));
  if (!cut || marks.some(({ at }) => at < 0)) return null;
  return cut.split("\n\n").map((paragraph) => {
    let rest = paragraph;
    const pieces: { text: string; mark?: "friend" | "you" | "note" }[] = [];
    for (const { name } of marks) {
      const at = rest.indexOf(PAGE[name]);
      if (at < 0) continue;
      pieces.push({ text: rest.slice(0, at) }, { text: PAGE[name], mark: name });
      rest = rest.slice(at + PAGE[name].length);
    }
    return [...pieces, { text: rest }];
  });
}

/** Reading with a friend, shown on one page: two highlighters, and a note that opens when the reader gets to it. */
export function Together({ book }: { book: BookGraph }) {
  const paragraphs = piecesOf(book);
  if (!paragraphs) return null;
  return (
    <div className={s.ground} data-ribbon="together"><section id="together" className={`${s.together} ${hand}`} aria-labelledby="together-title">
      <div className={s.words}>
        <h2 id="together-title">Read with a friend.</h2>
        <p>Their notes wait for you on the pages ahead, and open when you get there.</p>
        <p>You each have a highlighter and your own notes, live on the same page. They can write in Hinglish while you read in Tamil.</p>
        <Link className="press" href="/together">Read together</Link>
      </div>
      <div className={s.scene}>
        <Page className={s.page} stroke={s.stroke}>
          <p className={s.running}><cite>{book.title}</cite><span>1</span></p>
          {paragraphs.map((pieces, i) => (
            <p key={i} className={s.text} data-text>
              {pieces.map(({ text, mark }, k) => {
                // A phone has no room beside the page, so there the page ends at the note.
                if (!mark) return k === pieces.length - 1 && i === paragraphs.length - 1 ? <span key={k} className={s.rest}>{typeset(text)}</span> : typeset(text);
                return (
                  <span key={k}>
                    {mark === "note" && <Note />}
                    {mark === "note" && <b className={s.you}>You</b>}
                    <mark data-by={mark === "you" ? "you" : "friend"}>{typeset(text)}</mark>
                  </span>
                );
              })}
            </p>
          ))}
        </Page>
      </div>
    </section></div>
  );
}

const Note = () => (
  <span className={s.note}>
    <span className={s.top}><small>Asha</small><em>Yeh padhke phone side mein rakh diya.</em></span>
    <span className={s.flap}>
      <span className={s.inside}><small>In Tamil, for you</small><span lang="ta">இதைப் படித்ததும் போனை ஓரமாக வைத்துவிட்டேன்.</span></span>
      <span className={s.outside}><b>Asha</b><small>left you a note</small></span>
    </span>
  </span>
);