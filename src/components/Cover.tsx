import { useId } from "react";
import { Engraving } from "./engravings";

export interface Cloth { cloth: string; deep: string; line: string; accent: string }

/** Paper, ink and one warm tint: the three cloths the sample volumes are bound in. */
const CLOTHS: Record<string, Cloth> = {
  "william-james-habit": { cloth: "#cf4a24", deep: "#96300f", line: "#fdeee2", accent: "#2a1a12" },
  "adam-smith-division-of-labour": { cloth: "#2c221d", deep: "#15100d", line: "#efe4d8", accent: "#ff7a4d" },
  "premchand-sahitya-ka-uddeshya": { cloth: "#f0e6d8", deep: "#cbb9a2", line: "#33261f", accent: "#d44a20" },
};
const BLANK: Cloth = { cloth: "#f6f0e7", deep: "#d6c9b8", line: "#6b5b50", accent: "#d44a20" };
export const clothOf = (bookId: string | null): Cloth => (bookId && CLOTHS[bookId]) || BLANK;

export interface CoverProps { bookId: string | null; title: string[]; author: string; lang: string; weave: string }

/** The front board, 400 by 600: cloth, hinge, a stamped title and the chapter's engraving. */
export function Cover({ bookId, title, author, lang, weave }: CoverProps) {
  const id = useId();
  const { cloth, deep, line, accent } = clothOf(bookId);
  const indic = lang !== "en-IN";
  const face = indic ? "var(--font-martel), Martel, serif" : "var(--font-newsreader), 'Newsreader 16pt', serif";
  const size = indic ? 40 : Math.min(46, 620 / Math.max(...title.map((t) => t.length)));
  return (
    <g>
      <defs>
        <linearGradient id={`${id}light`} x1="0.2" y1="0" x2="0.75" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor={deep} stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id={`${id}hinge`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={deep} stopOpacity="0.35" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.55" stopColor={deep} stopOpacity="0.62" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}board`}><rect width="400" height="600" rx="5" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}board)`}>
        <rect width="400" height="600" fill={cloth} />
        <image href={weave} width="400" height="600" preserveAspectRatio="xMidYMid slice" style={{ mixBlendMode: "soft-light" }} opacity="0.75" />
        <rect width="400" height="600" fill={`url(#${id}light)`} />
        <rect width="42" height="600" fill={`url(#${id}hinge)`} />
        <path d="M0 .75H400" stroke="#fff" strokeOpacity="0.4" strokeWidth="1.5" />
        <path d="M399.250 0V600M0 599.250H400" stroke={deep} strokeOpacity="0.5" strokeWidth="1.500" />
      </g>
      {title.map((words, i) => (
        <text key={words} x="222" y={(indic ? 92 : 84) + i * size * (indic ? 1.42 : 1.04)} textAnchor="middle" fill={line} fontSize={size} letterSpacing={indic ? 0 : -0.9} style={{ fontFamily: face, fontWeight: 300 }}>
          {words}
        </text>
      ))}
      <g transform="translate(89 204) scale(0.89)"><Engraving bookId={bookId ?? ""} line={line} accent={accent} /></g>
      <text x="222" y="548" textAnchor="middle" fill={line} fontSize={indic ? 23 : 21} style={{ fontFamily: face, fontStyle: indic ? "normal" : "italic" }}>{author}</text>
    </g>
  );
}
