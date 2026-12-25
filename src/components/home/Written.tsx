import type { CSSProperties } from "react";

/** A short thing takes this long for each letter, and a long one is written faster, so nobody waits for it. */
const LETTER_MS = 34;
const MOST_MS = 1500;

/** Words in a reader's hand that write themselves. In scripts whose letters join, a word at a time. */
export function Written({ text }: { text: string }) {
  const words = text.split(/(\s+)/);
  const single = /^[\p{Script=Latin}\p{P}\p{Zs}\d]+$/u.test(text);
  const step = Math.min(LETTER_MS, MOST_MS / text.length);
  return (
    <>
      <span className="unseen">{text}</span>
      <span aria-hidden="true" data-written="">
        {words.map((word, i) => {
          if (!/\S/.test(word)) return word;
          const begins = words.slice(0, i).join("").length;
          return <span key={i}>{(single ? word.split("") : [word]).map((letter, k) => <span key={k} style={{ "--at": `${Math.round((begins + k) * step)}ms` } as CSSProperties}>{letter}</span>)}</span>;
        })}
      </span>
    </>
  );
}
