import { useId } from "react";
import { Engraving } from "./engravings";

export interface Cloth { cloth: string; deep: string; line: string; accent: string }

/** Paper, ink and one warm tint: the cloths the sample volumes are bound in. */
const CLOTHS: Record<string, Cloth> = {
  "william-james-habit": { cloth: "#c8451f", deep: "#8f2c0e", line: "#fdeee2", accent: "#2a1a12" },
  "adam-smith-division-of-labour": { cloth: "#31251f", deep: "#17100c", line: "#efe4d8", accent: "#ff7a4d" },
  "premchand-sahitya-ka-uddeshya": { cloth: "#ead9c4", deep: "#bfa88c", line: "#33261f", accent: "#c93c18" },
};
const BLANK: Cloth = { cloth: "#f9f4ec", deep: "#d8cab7", line: "#6b5b50", accent: "#c93c18" };
export const clothOf = (bookId: string | null): Cloth => (bookId && CLOTHS[bookId]) || BLANK;

/** Splits a title near its middle, for a cover. */
export function twoLines(title: string): string[] {
  if (title.length < 15) return [title];
  const middle = title.length / 2;
  const cut = Array.from(title.matchAll(/ /g), (m) => m.index).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  return cut === undefined ? [title] : [title.slice(0, cut), title.slice(cut + 1)];
}

export interface CoverProps {
  bookId: string | null;
  title: string[];
  author: string;
  lang: string;
  weave: string;
  /** Size of the front board. The stamping keeps its shape on any of them. */
  width?: number;
  height?: number;
}

/** The front board: cloth over a rounded joint, a stamped title and the chapter's engraving. */
export function Cover({ bookId, title, author, lang, weave, width: w = 400, height: h = 600 }: CoverProps) {
  const id = useId();
  const { cloth, deep, line, accent } = clothOf(bookId);
  const indic = lang !== "en-IN";
  const face = indic ? "var(--font-martel), Martel, serif" : "var(--font-newsreader), 'Newsreader 16pt', serif";
  const middle = (w + 30) / 2;
  const size = indic ? w * 0.094 : Math.min(w * 0.116, (w * 1.5) / Math.max(...title.map((t) => t.length)));
  const art = w * 0.6;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}light`} x1="0.1" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor={deep} stopOpacity="0.36" />
        </linearGradient>
        {/* The joint: the board falls into a soft channel beside the spine and rises out of it. */}
        <linearGradient id={`${id}joint`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={deep} stopOpacity="0.5" />
          <stop offset="0.16" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.36" stopColor={deep} stopOpacity="0.1" />
          <stop offset="0.56" stopColor={deep} stopOpacity="0.55" />
          <stop offset="0.72" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={cloth} />
      <image href={weave} width={w} height={h} preserveAspectRatio="xMidYMid slice" style={{ mixBlendMode: "soft-light" }} opacity="0.4" />
      <rect width={w} height={h} fill={`url(#${id}light)`} />
      <rect width="38" height={h} fill={`url(#${id}joint)`} />
      <path d={`M0 .6H${w}`} stroke="#fff" strokeOpacity="0.34" strokeWidth="1.2" />
      <path d={`M${w - 0.6} 0V${h}M0 ${h - 0.6}H${w}`} stroke={deep} strokeOpacity="0.55" strokeWidth="1.2" />
      {title.map((words, i) => (
        <text key={words} x={middle} y={h * 0.15 + i * size * (indic ? 1.42 : 1.04)} textAnchor="middle" fill={line} fontSize={size} letterSpacing={indic ? 0 : size * -0.02} style={{ fontFamily: face, fontWeight: 300 }}>
          {words}
        </text>
      ))}
      <g transform={`translate(${middle - art / 2} ${h * 0.575 - art / 2}) scale(${art / 300})`}><Engraving bookId={bookId ?? ""} line={line} accent={accent} /></g>
      <text x={middle} y={h * 0.92} textAnchor="middle" fill={line} fontSize={w * (indic ? 0.056 : 0.052)} style={{ fontFamily: face, fontStyle: indic ? "normal" : "italic" }}>{author}</text>
    </svg>
  );
}
