import type { CSSProperties } from "react";
import { desk, type AddState } from "@/lib/client/addChapter";
import { FileButton } from "./FileButton";
import s from "./add.module.css";

const LEAVES = Array.from({ length: 11 }, (_, i) => i);
/** The leaves that stand up, to show that a chapter is a few pages out of many. */
const CHAPTER = { from: 5, to: 8 };
const FIRST_NUMBER = 99;

/** The empty desk. The row of leaves parts where a dropped book would land, and becomes that book's own pages. */
export function Invitation({ state, over, live }: { state: AddState; over: boolean; live: boolean | null }) {
  const opening = state.stage === "opening";
  return (
    <div className={s.invite}>
      <div className={s.inviteWords}>
        <h3 className={s.lead}>{over ? <>Let go, <em>and it opens.</em></> : <>Drop a whole book. <em>Pick a chapter.</em></>}</h3>
        <p>Lecture notes and exam answers work just as well. So do photos of pages, or text you paste.</p>
        <div className={s.actions}>
          <FileButton className={`press ${s.press}`} disabled={opening}>Choose a file</FileButton>
          <button type="button" className={`link ${s.link}`} disabled={opening} onClick={() => desk.openText("")}>Paste text</button>
        </div>
        <div role="status" className={s.said}>
          {opening && <p>Opening “{state.opening}”</p>}
          {state.problem && <p className={s.problem}>{state.problem}</p>}
        </div>
        <p className={s.small}>
          {live === false
            ? "This copy of Limn has no Sarvam key, so it can open a book but cannot read one. The chapters on the shelf work without a key."
            : "The book stays in this browser. Only the pages you choose go to Sarvam Document AI, which keeps them for 8 days."}
        </p>
      </div>
      <div className={s.leaves} aria-hidden="true" data-over={over} data-opening={opening}>
        <span className={s.landing} />
        {LEAVES.map((i) => (
          <span
            key={i} className={s.leaf} data-up={i >= CHAPTER.from && i <= CHAPTER.to} data-side={i < CHAPTER.from + 2 ? "left" : "right"}
            style={{ "--i": i - (LEAVES.length - 1) / 2 } as CSSProperties}
          >
            {FIRST_NUMBER + i}
          </span>
        ))}
        <span className={s.taken} />
      </div>
    </div>
  );
}
