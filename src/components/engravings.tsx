/** Line engravings for the sample covers. Each one draws the idea its chapter turns on. */
export interface Inks { line: string; accent: string }

const n = (v: number) => v.toFixed(1);

/** James: a field of lines where many tracks cross, and one has been worn deeper than the rest. */
function WornPath({ line, accent }: Inks) {
  const tracks = [
    { at: (y: number) => 150 + 34 * Math.sin(y / 58 + 0.4) + 10 * Math.sin(y / 23), depth: 25, width: 15 },
    { at: (y: number) => 62 + 16 * Math.sin(y / 70 + 2), depth: 5, width: 11 },
    { at: (y: number) => 246 + 18 * Math.sin(y / 64 + 3.4), depth: 7, width: 12 },
  ];
  const rows = Array.from({ length: 41 }, (_, i) => 10 + i * 6.8);
  return (
    <g fill="none" strokeLinecap="round">
      {rows.map((y) => {
        const points: string[] = [];
        for (let x = 8; x <= 292; x += 4) {
          const dip = tracks.reduce((sum, t) => sum + t.depth * Math.exp(-(((x - t.at(y)) / t.width) ** 2)), 0);
          points.push(`${n(x)} ${n(y + dip)}`);
        }
        return <path key={y} d={`M${points.join("L")}`} stroke={line} strokeWidth={0.9} />;
      })}
      <path
        d={`M${Array.from({ length: 70 }, (_, i) => 10 + i * 4).map((y) => `${n(tracks[0].at(y))} ${n(y + 25)}`).join("L")}`}
        stroke={accent} strokeWidth={2.4}
      />
    </g>
  );
}

/** Smith: eighteen pins for the eighteen operations, each one cut a step further down. */
function DividedPins({ line, accent }: Inks) {
  return (
    <g>
      {Array.from({ length: 18 }, (_, i) => {
        const x = 14 + i * 16;
        const cut = 44 + i * 11.6;
        return (
          <g key={x}>
            <circle cx={x} cy={18} r={4.2} fill="none" stroke={line} strokeWidth={1} />
            <path d={`M${x - 2.8} 16.500H${x + 2.8}M${x - 3.4} 18.500H${x + 3.4}M${x - 2.6} 20.500H${x + 2.6}`} stroke={line} strokeWidth={0.6} />
            <path d={`M${x - 1.300} 22.400V${n(cut)}M${x + 1.300} 22.400V${n(cut)}`} stroke={line} strokeWidth={0.8} />
            <path d={`M${x} ${n(cut + 5)}v11`} stroke={accent} strokeWidth={3.2} />
            <path d={`M${x - 1.300} ${n(cut + 21)}V276L${x} 290L${x + 1.300} 276V${n(cut + 21)}`} fill="none" stroke={line} strokeWidth={0.8} />
          </g>
        );
      })}
    </g>
  );
}

/** Premchand: literature as the torch that walks ahead, so the light is drawn and the dark is left out. */
function Torch({ line, accent }: Inks) {
  const flame = (s: number) => {
    const y = (v: number) => n(172 + (v - 172) * s);
    const x = (v: number) => n(150 + (v - 150) * s);
    return `M${x(166)} ${y(48)}C${x(160)} ${y(82)} ${x(192)} ${y(108)} ${x(196)} ${y(150)}C${x(199)} ${y(188)} ${x(178)} ${y(216)} ${x(150)} ${y(216)}C${x(120)} ${y(216)} ${x(103)} ${y(192)} ${x(106)} ${y(162)}C${x(108)} ${y(140)} ${x(122)} ${y(130)} ${x(124)} ${y(108)}C${x(132)} ${y(116)} ${x(134)} ${y(124)} ${x(134)} ${y(134)}C${x(150)} ${y(112)} ${x(144)} ${y(76)} ${x(166)} ${y(48)}Z`;
  };
  return (
    <g fill="none" strokeLinecap="round">
      {Array.from({ length: 72 }, (_, i) => {
        const angle = (i / 72) * Math.PI * 2;
        const [near, far] = [i % 2 ? 92 : 84, i % 4 === 0 ? 142 : i % 2 ? 118 : 130];
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        return <path key={i} d={`M${n(150 + cos * near)} ${n(146 + sin * near)}L${n(150 + cos * far)} ${n(146 + sin * far)}`} stroke={line} strokeWidth={0.9} />;
      })}
      {[1, 0.86, 0.72, 0.58].map((s) => <path key={s} d={flame(s)} stroke={line} strokeWidth={1} />)}
      <path d={flame(0.42)} fill={accent} stroke="none" />
    </g>
  );
}

const ENGRAVINGS: Record<string, (inks: Inks) => React.ReactNode> = {
  "william-james-habit": WornPath,
  "adam-smith-division-of-labour": DividedPins,
  "premchand-sahitya-ka-uddeshya": Torch,
};

/** Drawn in a 300 by 300 field. A chapter without an engraving gets none. */
export function Engraving({ bookId, ...inks }: Inks & { bookId: string }) {
  const Draw = ENGRAVINGS[bookId];
  return Draw ? <Draw {...inks} /> : null;
}
