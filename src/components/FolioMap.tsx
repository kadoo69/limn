import type { MasteryLevel } from "@/lib/types";
import { LEVEL_WORDS, SOAKED, WASH } from "@/lib/client/levels";
import { circlePath } from "@/lib/client/penGeometry";
import { taper } from "@/lib/client/mapLayout";

export interface FolioIdea { id: string; title: string; x: number; y: number; level: MasteryLevel; from?: string }

export const CARD = { w: 198, h: 88 } as const;

/** Splits a title near its middle, for a card or a cover. */
export function twoLines(title: string): string[] {
  if (title.length < 17) return [title];
  const middle = title.length / 2;
  const spaces = Array.from(title.matchAll(/ /g), (m) => m.index);
  const cut = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  return cut === undefined ? [title] : [title.slice(0, cut), title.slice(cut + 1)];
}

/** The piece of the chapter's map that settles on Home's open page. It is a drawing, 540 by 800, beside the real map's code. */
export function FolioMap({ ideas, told, bloom }: { ideas: FolioIdea[]; told: string; bloom: string }) {
  const at = new Map(ideas.map((i) => [i.id, i]));
  const target = at.get(told);
  return (
    <svg className="folio-map" viewBox="0 0 540 800" aria-hidden="true">
      <defs>
        <clipPath id="folio-card"><rect width={CARD.w} height={CARD.h} rx="4" /></clipPath>
        <filter id="folio-near" x="-20%" y="-40%" width="140%" height="200%"><feGaussianBlur stdDeviation="1.500" /></filter>
        <filter id="folio-far" x="-30%" y="-60%" width="160%" height="260%"><feGaussianBlur stdDeviation="10" /></filter>
      </defs>
      <g className="folio-links">
        {ideas.map((idea) => {
          const from = idea.from ? at.get(idea.from) : undefined;
          if (!from) return null;
          const [x1, y1, x2, y2] = [from.x + (idea.x - from.x) * 0.16, from.y + CARD.h / 2, idea.x, idea.y - CARD.h / 2 - 5];
          const middle = (y1 + y2) / 2;
          return <path key={idea.id} d={taper(`M${x1} ${y1} C${x1} ${middle} ${x2} ${middle} ${x2} ${y2}`)} fill="#2b1f19" opacity={from.level >= SOAKED ? 0.9 : 0.34} />;
        })}
      </g>
      {ideas.map((idea, i) => {
        const deep = idea.level >= SOAKED;
        const lines = twoLines(idea.title);
        const wash = WASH[idea.level];
        const top = CARD.h / 2 - (lines.length * 23) / 2 - 8;
        return (
          <g key={idea.id} className="folio-idea" data-told={idea.id === told}>
            <g transform={`translate(${idea.x - CARD.w / 2} ${idea.y - CARD.h / 2})`}>
              <rect y="9" width={CARD.w} height={CARD.h} rx="4" fill="#7a4a2c" opacity={idea.level ? 0.24 : 0.12} filter="url(#folio-far)" />
              <rect y="1.500" width={CARD.w} height={CARD.h} rx="4" fill="#5a3620" opacity="0.22" filter="url(#folio-near)" />
              <rect width={CARD.w} height={CARD.h} rx="4" fill="#fffdf9" />
              <g clipPath="url(#folio-card)">
                {deep && <rect width={CARD.w} height={CARD.h} fill="#241a15" />}
                <g transform={`translate(${i % 2 ? CARD.w * 0.9 : CARD.w * 0.1} ${CARD.h * 0.92})`}>
                  <g className="folio-wash" transform={`scale(${wash.scale})`} opacity={wash.opacity} data-spread={wash.scale} data-depth={wash.opacity}>
                    <image href={bloom} x="-130" y="-130" width="260" height="260" transform={`rotate(${i * 67})`} />
                  </g>
                </g>
                <path d={`M0 .5H${CARD.w}`} stroke="#fff" strokeOpacity={deep ? 0.22 : 1} />
              </g>
              {lines.map((words, n) => (
                <text key={words} x={CARD.w / 2} y={top + 16 + n * 22} textAnchor="middle" fontSize="22" letterSpacing="-0.3" fill={deep ? "#fdf8f1" : idea.level ? "#241a15" : "#75685e"} className="folio-title">{words}</text>
              ))}
              <text x={CARD.w / 2} y={top + 17 + lines.length * 22} textAnchor="middle" fontSize="16.500" fill={deep ? "#e6d9cc" : idea.level ? "#43352c" : "#75685e"} className="folio-level">
                {LEVEL_WORDS[idea.level]}
              </text>
            </g>
          </g>
        );
      })}
      {target && (
        <path
          className="folio-circle" pathLength={1} fill="none" stroke="#e8795a" strokeWidth="4.500" strokeLinecap="round" opacity="0.85"
          d={circlePath({ left: target.x - CARD.w / 2, top: target.y - CARD.h / 2, width: CARD.w, height: CARD.h }, told)}
        />
      )}
    </svg>
  );
}
