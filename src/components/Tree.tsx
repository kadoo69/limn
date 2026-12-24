import type { ReactNode } from "react";
import s from "./Tree.module.css";

const LEAF = (x: number, y: number, turn: number, size = 1) => `translate(${x} ${y}) rotate(${turn}) scale(${size})`;
const leaf = "M0 0C5 -9 17 -11 27 -3C19 6 7 7 0 0Z";

/** Three ways a branch can grow, so a list of them does not look stamped. */
const BRANCHES = [
  { wood: "M400 3C344 2 300 11 236 8C172 5 120 11 62 8C38 7 16 8 2 10C18 12 38 13 62 13C122 17 172 13 236 17C300 22 346 18 400 24ZM214 14C200 22 188 26 172 28C190 29 206 25 226 16Z", leaves: [[172, 28, 168, 0.9], [196, 25, 74, 0.72], [70, 12, 62, 0.62]] },
  { wood: "M400 5C340 8 296 4 230 8C166 12 116 6 58 9C36 10 16 9 2 11C18 13 38 14 58 14C118 13 168 18 230 16C298 14 342 20 400 25ZM140 14C130 20 120 25 106 29C122 29 136 24 152 15Z", leaves: [[106, 29, 176, 0.86], [128, 24, 66, 0.7], [268, 15, 58, 0.74]] },
  { wood: "M400 3C350 6 306 9 244 6C180 3 124 10 66 8C42 7 18 9 2 11C20 13 42 13 66 13C126 16 180 12 244 14C306 17 350 19 400 24ZM290 15C278 23 264 27 250 29C266 30 284 26 302 17Z", leaves: [[250, 29, 172, 0.9], [274, 26, 70, 0.7], [118, 12, 52, 0.66]] },
];

/** The line a point sits on. Pale until the reader says it, then the wood darkens out from the trunk. */
export function Branch({ at, children }: { at: number; children?: ReactNode }) {
  const { wood, leaves } = BRANCHES[at % BRANCHES.length];
  return (
    <i className={`point-line ${s.branch}`} aria-hidden="true">
      {["bare", "said"].map((sheet) => (
        <svg key={sheet} viewBox="0 0 400 28" preserveAspectRatio="none" className={sheet === "said" ? s.said : s.bare}>
          <path d={wood} />
          {leaves.map(([x, y, turn, size]) => <path key={x} className={s.leaf} d={leaf} transform={LEAF(x, y, turn, size)} />)}
        </svg>
      ))}
      {children}
    </i>
  );
}

export const CROWN_BACK = "M20 214C-14 190 -6 140 34 128C18 84 62 46 106 58C120 14 186 -4 224 26C260 -10 330 2 346 46C396 40 432 84 414 126C450 146 446 204 404 216C384 250 322 254 296 230C262 262 200 260 176 232C138 258 74 254 58 226C46 226 32 224 20 214Z";
export const CROWN_FRONT = "M66 206C38 184 48 144 84 140C76 100 118 72 156 88C176 54 236 52 258 84C300 64 350 90 346 132C382 146 384 194 350 208C324 234 274 230 254 208C226 232 176 230 160 206C132 226 86 224 66 206Z";
/** Loose leaves on the crown: where, which way, and how large. */
const LOOSE = [[92, 176, -30, 1.1], [128, 206, 20, 0.9], [168, 178, 200, 1], [150, 214, 60, 0.8], [226, 206, -20, 1.2], [260, 184, 30, 1], [300, 206, 160, 0.9], [330, 176, -50, 1.1], [196, 224, 100, 0.8], [66, 200, 80, 0.8]] as const;

/** The ground behind the question, and the leaves over it. It fills the edge of the room and never takes a click. */
export function Shade({ leaves }: { leaves: boolean }) {
  return (
    <>
      <div className={s.shade} aria-hidden="true">
        <svg className={s.hills} viewBox="0 0 1440 240" preserveAspectRatio="none">
          <path className={s.far} d="M0 132C150 88 300 96 450 126C620 160 780 150 940 108C1110 64 1290 60 1440 92V240H0Z" />
          <path className={s.near} d="M0 196C190 150 380 176 580 190C800 206 960 170 1120 142C1240 122 1350 128 1440 146V240H0Z" />
        </svg>
        {leaves && <svg className={s.crown} viewBox="0 0 430 260"><path className={s.crownBack} d={CROWN_BACK} /></svg>}
      </div>
      {leaves && (
        <div className={s.shade} data-over aria-hidden="true">
          <svg className={s.crown} viewBox="0 0 430 260">
            <path className={s.crownFront} d={CROWN_FRONT} />
            {LOOSE.map(([x, y, turn, size]) => <path key={`${x}${y}`} className={s.loose} d={leaf} transform={LEAF(x, y, turn, size)} />)}
          </svg>
        </div>
      )}
    </>
  );
}

export const BARK = "M62 0C70 60 74 110 66 190C54 300 72 420 64 560C60 650 44 730 0 800C30 794 44 786 56 772C58 784 56 792 52 800H110C104 788 104 778 108 768C120 786 138 794 160 800C122 740 108 650 106 560C108 420 100 300 108 190C112 120 128 60 150 0H128C114 50 104 90 96 120C90 80 88 40 90 0Z";
const LIT = "M62 0C70 60 74 110 66 190C54 300 72 420 64 560C60 650 44 730 0 800C30 794 44 786 56 772C66 700 76 640 76 560C82 420 68 300 78 190C84 110 78 60 72 0Z";

/** The trunk stands in front of the branches, so each one grows out from behind it. */
export function Trunk() {
  return (
    <>
      <svg className={s.trunk} viewBox="0 0 160 800" preserveAspectRatio="none" aria-hidden="true">
        <path className={s.bark} d={BARK} />
        <path className={s.lit} d={LIT} />
      </svg>
      {/* On a phone the crown belongs to the list and is cut off by the edge of the screen. */}
      <svg className={s.small} viewBox="0 0 264 240" aria-hidden="true"><path className={s.crownBack} d={CROWN_BACK} /><path className={s.crownFront} d={CROWN_FRONT} /></svg>
    </>
  );
}
