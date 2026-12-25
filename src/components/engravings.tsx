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

/** Seneca: life is long enough if you know how to use it. The sand that is still running is the only part in colour. */
function Hourglass({ line, accent }: Inks) {
  const wide = (y: number) => 7 + 84 * Math.abs(Math.cos(((y - 40) / 220) * Math.PI)) ** 0.72;
  return (
    <g fill="none" strokeLinecap="round">
      {Array.from({ length: 45 }, (_, i) => 40 + i * 5).map((y) => {
        const w = wide(y);
        const sand = y < 150 ? y > 92 : y > 196;
        const heap = y > 196 ? Math.min(w - 5, (y - 190) * 1.4) : w - 6;
        return (
          <g key={y} stroke={line}>
            <path d={`M${n(150 - w)} ${y}v5M${n(150 + w)} ${y}v5`} strokeWidth={1.6} />
            {sand && heap > 0 && <path d={`M${n(150 - heap)} ${y}H${n(150 + heap)}`} strokeWidth={1} />}
          </g>
        );
      })}
      <path d="M46 34H254M46 24H254M46 270H254M46 280H254" stroke={line} strokeWidth={1.6} />
      <path d="M150 152V193" stroke={accent} strokeWidth={3} strokeDasharray="0.1 6.5" />
    </g>
  );
}

/** Emerson: every heart vibrates to that iron string. */
function IronString({ line, accent }: Inks) {
  const swing = (reach: number) => `M150 20${Array.from({ length: 53 }, (_, i) => `L${n(150 + reach * Math.sin((i / 52) * Math.PI))} ${20 + i * 5}`).join("")}`;
  return (
    <g fill="none" strokeLinecap="round">
      <path d="M20 16H280M20 284H280" stroke={line} strokeWidth={1.6} />
      {[34, 54, 74, 94, 206, 226, 246, 266].map((x) => <path key={x} d={`M${x} 20V280`} stroke={line} strokeWidth={1} />)}
      {[-42, -31, -20, -10, 10, 20, 31, 42].map((reach) => <path key={reach} d={swing(reach)} stroke={line} strokeWidth={0.8} opacity={1 - Math.abs(reach) / 80} />)}
      <path d={swing(0)} stroke={accent} strokeWidth={2.6} />
    </g>
  );
}

/** Tagore: ruled walls on every side, and one river that does not stop for them. */
function RiverThroughWalls({ line, accent }: Inks) {
  const river = (y: number) => 150 + 62 * Math.sin(y / 44 + 0.6) + 14 * Math.sin(y / 17);
  const rows = Array.from({ length: 27 }, (_, i) => 16 + i * 10.4);
  return (
    <g fill="none" strokeLinecap="round">
      {Array.from({ length: 21 }, (_, i) => 10 + i * 14).map((x) => (
        <path key={x} d={rows.filter((y) => Math.abs(x - river(y + 4)) > 19).map((y) => `M${x} ${n(y)}v7.6`).join("")} stroke={line} strokeWidth={2} />
      ))}
      <path d={`M${Array.from({ length: 57 }, (_, i) => 8 + i * 5.1).map((y) => `${n(river(y))} ${n(y)}`).join("L")}`} stroke={accent} strokeWidth={3} />
    </g>
  );
}

/** Thoreau: Walden Pond, sounded with a line until its deepest place was found. */
function Soundings({ line, accent }: Inks) {
  const shore = (size: number) => {
    const points = Array.from({ length: 61 }, (_, i) => {
      const a = (i / 60) * Math.PI * 2;
      const r = size * (1 + 0.2 * Math.sin(2 * a + 0.7) + 0.1 * Math.sin(3 * a + 2) + 0.05 * Math.sin(5 * a) * (size / 110));
      return `${n(150 + (110 - size) * 0.16 + r * Math.cos(a) * 1.04)} ${n(152 - (110 - size) * 0.1 + r * Math.sin(a) * 0.96)}`;
    });
    return `M${points.join("L")}Z`;
  };
  return (
    <g fill="none">
      {[110, 101, 92, 83, 74, 65, 56, 47, 38, 29, 20].map((size, i) => <path key={size} d={shore(size)} stroke={line} strokeWidth={i === 0 ? 2.2 : 0.9} />)}
      <path d={shore(9)} fill={accent} />
    </g>
  );
}

/** Wollstonecraft: the cage is still there, and the door is open. */
function OpenCage({ line, accent }: Inks) {
  const bars = [-72, -54, -36, -18, 0, 18, 36, 54, 72];
  return (
    <g fill="none" stroke={line} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M120 58a6 6 0 1 1 0.100 0M120 58v10" strokeWidth={1.6} />
      {bars.map((x) => {
        const top = 68 + 62 * (1 - Math.sqrt(1 - (x / 80) ** 2));
        const door = x > 18 && x < 72;
        return <path key={x} d={`M120 68Q${120 + x * 0.9} ${n(top - 8)} ${120 + x} 132${door ? "V152M" + (120 + x) + " 232" : ""}V262`} />;
      })}
      <path d="M48 132H192M48 262H192M42 270H198M138 152H192M138 232H192" strokeWidth={1.6} />
      <path d="M192 152L236 166V246L192 232M206 157V236M221 161V241" />
      <path d="M214 96C226 84 240 84 250 92C262 72 282 66 292 70C286 80 280 98 262 108C250 116 236 114 228 106L206 112Z" fill={accent} stroke="none" />
    </g>
  );
}

/** Mill: if all mankind minus one were of one opinion. */
function MinusOne({ line, accent }: Inks) {
  return (
    <g strokeLinecap="round">
      {Array.from({ length: 121 }, (_, i) => {
        const [x, y] = [25 + (i % 11) * 25, 25 + Math.floor(i / 11) * 25];
        const alone = i === 73;
        return <path key={i} d={alone ? `M${x + 7} ${y - 7}L${x - 7} ${y + 7}` : `M${x - 7} ${y - 7}L${x + 7} ${y + 7}`} stroke={alone ? accent : line} strokeWidth={alone ? 4 : 1.3} />;
      })}
    </g>
  );
}

/** Marcus Aurelius: walls within walls, and a quiet place at the middle. */
function InnerCitadel({ line, accent }: Inks) {
  return (
    <g fill="none" strokeLinecap="round">
      {[136, 118, 100, 82, 64, 46, 28].map((r, i) => {
        const gap = 0.2 + 3 / r;
        const at = i * 2.42 + 0.6;
        const [a, b] = [at + gap, at + Math.PI * 2 - gap];
        const d = `M${n(150 + r * Math.cos(a))} ${n(150 + r * Math.sin(a))}A${r} ${r} 0 1 1 ${n(150 + r * Math.cos(b))} ${n(150 + r * Math.sin(b))}`;
        return <g key={r} stroke={line}><path d={d} strokeWidth={4.4} opacity={0.32} /><path d={d} strokeWidth={1.2} /></g>;
      })}
      <circle cx="150" cy="150" r="8" fill={accent} />
    </g>
  );
}

/** Gandhi: the spinning wheel, with its one thread. */
function Charkha({ line, accent }: Inks) {
  const [x, y, r] = [116, 146, 92];
  return (
    <g fill="none" stroke={line} strokeLinecap="round">
      <circle cx={x} cy={y} r={r} strokeWidth={1.8} /><circle cx={x} cy={y} r={r - 7} strokeWidth={0.8} />
      <circle cx={x} cy={y} r="13" strokeWidth={1.6} /><circle cx={x} cy={y} r="4" fill={line} />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return <path key={i} d={`M${n(x + 13 * Math.cos(a))} ${n(y + 13 * Math.sin(a))}L${n(x + (r - 7) * Math.cos(a))} ${n(y + (r - 7) * Math.sin(a))}`} strokeWidth={0.9} />;
      })}
      <path d="M20 256H284M28 264H276M116 160V256M84 256L110 164M148 256L122 164M246 256V196" strokeWidth={1.6} />
      <circle cx="246" cy="184" r="12" strokeWidth={1.6} />
      <path d={`M${x + 20} ${y - 90}L250 173M${x + 44} ${y + 81}L244 195`} strokeWidth={0.8} />
      <path d="M246 184L292 178M246 184C262 150 270 96 284 26" stroke={accent} strokeWidth={2.4} />
    </g>
  );
}

/** Franklin: thirteen virtues, seven days, and a spot for every slip. */
function Virtues({ line, accent }: Inks) {
  const slips: Record<number, boolean> = { 9: false, 11: true, 16: true, 24: false, 30: true, 33: false, 40: true, 45: true, 52: false, 58: true, 67: true, 71: false, 80: true };
  return (
    <g fill="none" stroke={line}>
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M42 ${20 + i * 20}H258`} strokeWidth={i % 13 ? 0.8 : 1.8} />)}
      {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${n(42 + i * 30.86)} 20V280`} strokeWidth={i % 7 ? 0.8 : 1.8} />)}
      {Object.entries(slips).map(([at, lit]) => <circle key={at} cx={n(57.4 + (Number(at) % 7) * 30.86)} cy={30 + Math.floor(Number(at) / 7) * 20} r="4" stroke="none" fill={lit ? accent : line} />)}
    </g>
  );
}

/** Bacon: the ship going out between the pillars that were once the end of the world. */
function PastThePillars({ line, accent }: Inks) {
  return (
    <g fill="none" stroke={line} strokeLinecap="round" strokeLinejoin="round">
      {[52, 248].map((x) => (
        <g key={x}>
          <path d={`M${x - 30} 40H${x + 30}M${x - 26} 48H${x + 26}M${x - 20} 56H${x + 20}M${x - 24} 226H${x + 24}M${x - 30} 234H${x + 30}`} strokeWidth={1.8} />
          {[-18, -12, -6, 0, 6, 12, 18].map((dx) => <path key={dx} d={`M${x + dx} 56V226`} strokeWidth={Math.abs(dx) === 18 ? 1.8 : 0.8} />)}
        </g>
      ))}
      {Array.from({ length: 8 }, (_, i) => {
        const y = 208 + i * 11;
        const [from, to] = y < 236 ? [84, 216] : [14, 286];
        return <path key={y} d={`M${from} ${y}${Array.from({ length: Math.floor((to - from) / 22) }, (_, k) => `q5.5 ${k % 2 ? 5 : -5} 11 0t11 0`).join("")}`} strokeWidth={1} />;
      })}
      <path d="M112 184H190L178 204H126ZM150 184V92M150 84l14 5-14 5" strokeWidth={1.8} />
      <path d="M146 100C120 122 118 152 124 172H146ZM154 104C176 122 180 150 176 172H154Z" fill={accent} stroke="none" />
    </g>
  );
}

/** Dostoevsky: a bridge that closes to a ring in the still canal, and somebody at the rail. */
function BridgeByNight({ line, accent }: Inks) {
  const [cx, cy, r] = [150, 176, 74];
  return (
    <g fill="none" stroke={line} strokeLinecap="round">
      {[0, 7, 14].map((d) => <path key={d} d={`M${cx - r - d} ${cy}A${r + d} ${r + d} 0 0 1 ${cx + r + d} ${cy}`} strokeWidth={d ? 0.9 : 1.8} />)}
      <path d="M14 104Q150 66 286 104M14 96Q150 58 286 96" strokeWidth={1.6} />
      <path d="M14 68Q150 30 286 68" strokeWidth={1.2} />
      {Array.from({ length: 23 }, (_, i) => { const x = 18 + i * 12; const y = 96 - 19 * (1 - ((x - 150) / 136) ** 2); return <path key={i} d={`M${x} ${n(y)}v-27`} strokeWidth={0.8} />; })}
      {[34, 266].map((x) => <path key={x} d={`M${x} 70V22M${x - 7} 22H${x + 7}L${x + 5} 6H${x - 5}Z`} strokeWidth={1.4} />)}
      {Array.from({ length: 13 }, (_, i) => {
        const y = 184 + i * 8;
        const half = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
        const [a, b] = [22 + ((i * 29) % 34), 278 - ((i * 41) % 38)];
        return <path key={y} d={half > 4 ? `M${a} ${y}H${n(cx - half - 5)}M${n(cx + half + 5)} ${y}H${b}` : `M${a} ${y}H${b}`} strokeWidth={1} />;
      })}
      <path d="M182 79C182 64 186 58 189 54H199C202 58 206 64 206 79ZM194 38a7 7 0 1 1 0.100 0Z" fill={accent} stroke="none" />
    </g>
  );
}

/** Austen: the figure of a country dance as a dancing master would draw it, and the one who sits it out. */
function CountryDance({ line, accent }: Inks) {
  const way = (side: 1 | -1, out: number) => `M${Array.from({ length: 111 }, (_, i) => 40 + i * 2).map((y) => `${n(122 + side * (44 + out) * Math.cos(((y - 40) / 44) * Math.PI))} ${y}`).join("L")}`;
  return (
    <g fill="none" stroke={line} strokeLinecap="round">
      <path d="M28 10H272V290H28Z" strokeWidth={1.8} /><path d="M35 17H265V283H35Z" strokeWidth={0.8} />
      {([1, -1] as const).flatMap((side) => [-5, 0, 5].map((out) => <path key={`${side} ${out}`} d={way(side, out)} strokeWidth={out ? 0.7 : 1.3} />))}
      {[40, 84, 128, 172, 216, 260].flatMap((y) => [78, 166].map((x) => <circle key={`${x} ${y}`} cx={x} cy={y} r="6.5" fill={line} stroke="none" />))}
      <path d="M222 132V168M222 132H238M222 168H238M238 128V172" strokeWidth={1.4} />
      <circle cx="231" cy="150" r="7.5" fill={accent} stroke="none" />
    </g>
  );
}

/** Wilde: the sitter is left empty, and one side of him is already breaking up. The painter's name is in the corner, in long letters of vermilion. */
function Sitter({ line, accent }: Inks) {
  /** Half the width of head, neck and shoulders at one height. */
  const half = (y: number) => (y < 78 ? 0 : y > 154 ? Math.min(66, 14 + (y - 154) ** 0.62 * 4.6) : Math.max(11, 27 * Math.sqrt(Math.max(0, 1 - ((y - 110) / 33) ** 2))));
  return (
    <g fill="none" stroke={line} strokeLinecap="round">
      {[0, 5, 14, 18].map((d, i) => <path key={d} d={`M${46 + d} ${12 + d}H${254 - d}V${288 - d}H${46 + d}Z`} strokeWidth={i % 3 ? 0.8 : 1.8} />)}
      {[[46, 12], [254, 12], [46, 288], [254, 288]].map(([x, y]) => <path key={`${x} ${y}`} d={`M${x} ${y}L${x < 150 ? x + 18 : x - 18} ${y < 150 ? y + 18 : y - 18}`} strokeWidth={0.8} />)}
      {Array.from({ length: 46 }, (_, i) => 38 + i * 5).map((y, i) => {
        const w = half(y);
        const [l, r] = [y > 240 ? 118 : 70, 230];
        if (!w) return <path key={y} d={`M${l} ${y}H${r}`} strokeWidth={1} />;
        // The far side of him lets the dark through.
        const cracks = i % 2 ? [0.2, 0.52, 0.8].map((at, k) => `M${n(150 + w * at + ((i * 7 + k * 5) % 9) - 4)} ${y}h${2 + ((i + k) % 3) * 2}`).join("") : "";
        return <path key={y} d={`M${l} ${y}H${n(Math.max(l, 150 - w))}M${n(150 + w)} ${y}H${r}${cracks}`} strokeWidth={1} />;
      })}
      <path d="M72 262C74 242 80 240 78 260C84 244 88 246 86 259C90 252 94 252 92 259C98 236 102 238 98 259C103 252 107 254 112 256" stroke={accent} strokeWidth={2.4} />
    </g>
  );
}

/** Fitzgerald: one small light at the end of a dock, and all the water between. */
function LightAcross({ line, accent }: Inks) {
  return (
    <g fill="none" stroke={line} strokeLinecap="round">
      {Array.from({ length: 33 }, (_, i) => {
        const a = Math.PI + ((i + 0.5) / 33) * Math.PI;
        const far = i % 2 ? 104 : 134;
        return <path key={i} d={`M${n(150 + 26 * Math.cos(a))} ${n(142 + 26 * Math.sin(a))}L${n(150 + far * Math.cos(a))} ${n(142 + far * Math.sin(a))}`} strokeWidth={i % 2 ? 0.8 : 1.3} />;
      })}
      <path d="M14 152H286M14 157H286" strokeWidth={1.6} />
      {Array.from({ length: 12 }, (_, i) => {
        const y = 166 + i * 7 + i * i * 0.34;
        const gap = 8 + i * 2.6 + (i % 3) * 3;
        const [l, r] = [16 + ((i * 37) % 30), 284 - ((i * 23) % 30)];
        return <g key={i}><path d={`M${l} ${n(y)}H${n(150 - gap)}M${n(150 + gap)} ${n(y)}H${r}`} strokeWidth={0.9 + i * 0.05} /><path d={`M${n(150 - gap * 0.45)} ${n(y)}H${n(150 + gap * 0.45)}`} stroke={accent} strokeWidth={2.2} /></g>;
      })}
      <circle cx="150" cy="140" r="8" fill={accent} stroke="none" />
    </g>
  );
}

/** Shelley: the eye opens. */
function EyeOpens({ line, accent }: Inks) {
  return (
    <g fill="none" stroke={line} strokeLinecap="round">
      {[0, 11, 21, 30, 38].map((d, i) => <path key={d} d={`M${18 + d * 0.5} ${156 - d * 0.9}Q${150 - d * 0.2} ${44 - d * 1.5} ${282 - d * 0.5} ${156 - d * 0.9}`} strokeWidth={i ? 0.9 : 2.2} />)}
      {[0, 10, 19, 27].map((d, i) => <path key={d} d={`M${18 + d * 2.4} ${156 + d}Q150 ${250 + d * 1.7} ${282 - d * 2.4} ${156 + d}`} strokeWidth={i ? 0.9 : 1.8} />)}
      {Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        const [near, far] = [i % 3 ? 27 : 21, i % 2 ? 42 : 46];
        return <path key={i} d={`M${n(150 + near * Math.cos(a))} ${n(151 + near * Math.sin(a))}L${n(150 + far * Math.cos(a))} ${n(151 + far * Math.sin(a))}`} strokeWidth={1} />;
      })}
      <circle cx="150" cy="151" r="46" strokeWidth={1.8} />
      {[36, 47, 58, 69, 80, 91].map((x, i) => <path key={x} d={`M${x} ${n(156 - i * 2.4)}H${n(x + 6)}M${300 - x} ${n(156 - i * 2.4)}H${n(294 - x)}`} strokeWidth={0.8} />)}
      {/* Where he was sewn. */}
      <path d="M226 20C232 46 246 64 268 78M222 34L236 28M229 50L242 42M240 64L250 53M254 76L262 64" strokeWidth={1.4} />
      <path d="M153 131L140 154H149L145 173L162 147H152Z" fill={accent} stroke="none" />
    </g>
  );
}

const ENGRAVINGS: Record<string, (inks: Inks) => React.ReactNode> = {
  "william-james-habit": WornPath,
  "adam-smith-division-of-labour": DividedPins,
  "premchand-sahitya-ka-uddeshya": Torch,
  "seneca-shortness-of-life": Hourglass,
  "emerson-self-reliance": IronString,
  "tagore-nationalism": RiverThroughWalls,
  "thoreau-walden": Soundings,
  "wollstonecraft-rights-of-woman": OpenCage,
  "mill-on-liberty": MinusOne,
  "marcus-aurelius-meditations": InnerCitadel,
  "gandhi-hind-swaraj": Charkha,
  "franklin-autobiography": Virtues,
  "bacon-essays": PastThePillars,
  "dostoevsky-white-nights": BridgeByNight,
  "austen-pride-and-prejudice": CountryDance,
  "wilde-dorian-gray": Sitter,
  "fitzgerald-great-gatsby": LightAcross,
  "shelley-frankenstein": EyeOpens,
};

/** Drawn in a 300 by 300 field. A chapter without an engraving gets none. */
export function Engraving({ bookId, ...inks }: Inks & { bookId: string }) {
  const Draw = ENGRAVINGS[bookId];
  return Draw ? <Draw {...inks} /> : null;
}
