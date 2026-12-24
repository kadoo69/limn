import type { CSSProperties, ReactNode } from "react";

/** One sheet of a picture. near: 0 is the sky, 1 is the sheet closest to the eye. moves: how the sheet travels while the part is read, from --through 0 to 1. */
export interface Sheet { near: number; art: ReactNode; moves?: CSSProperties }

/* The colours live in the stylesheet, so the same picture has a day and a night. */
const cream = "var(--p-cream)";
const sand = "var(--p-sand)";
const straw = "var(--p-straw)";
const clay = "var(--p-clay)";
const rust = "var(--p-rust)";
const umber = "var(--p-umber)";
const dark = "var(--p-dark)";
const red = "var(--p-red)";

const n = (v: number) => v.toFixed(1);
const through = (from: number, to: number, unit = "") => `calc(${from}${unit} + ${n(to - from)}${unit} * var(--through, 0))`;

/** A strip of land cut by hand. It runs far past both sides, so it fills a page of any width. */
const land = (y: number, swell: number, wave: number, start: number) => {
  const at = (x: number) => y + swell * Math.sin(x / wave + start) + swell * 0.34 * Math.sin(x / (wave * 0.41) + start * 2.3);
  return `M-700 900V${n(at(-700))}${Array.from({ length: 218 }, (_, i) => `L${-692 + i * 8} ${n(at(-692 + i * 8))}`).join("")}V900Z`;
};
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const arch = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`;
const man = (x: number, foot: number, s: number) =>
  `${disc(x, foot - 58 * s, 8 * s)}M${n(x - 15 * s)} ${foot}L${n(x - 13 * s)} ${n(foot - 36 * s)}C${n(x - 12 * s)} ${n(foot - 50 * s)} ${n(x + 12 * s)} ${n(foot - 50 * s)} ${n(x + 13 * s)} ${n(foot - 36 * s)}L${n(x + 15 * s)} ${foot}Z`;
const cypress = (x: number, foot: number, h: number) =>
  `M${x} ${foot}C${n(x - h * 0.17)} ${n(foot - h * 0.1)} ${n(x - h * 0.13)} ${n(foot - h * 0.66)} ${x} ${foot - h}C${n(x + h * 0.13)} ${n(foot - h * 0.66)} ${n(x + h * 0.17)} ${n(foot - h * 0.1)} ${x} ${foot}Z`;
const pine = (x: number, foot: number, h: number) =>
  [[0, 0.28, 0.5], [0.24, 0.23, 0.46], [0.48, 0.17, 0.52]].map(([up, half, tall]) => `M${n(x - h * half)} ${n(foot - h * (0.08 + up))}Q${n(x - h * half * 0.3)} ${n(foot - h * (0.16 + up))} ${x} ${n(foot - h * Math.min(1, 0.08 + up + tall))}Q${n(x + h * half * 0.3)} ${n(foot - h * (0.16 + up))} ${n(x + h * half)} ${n(foot - h * (0.08 + up))}Q${x} ${n(foot - h * (0.03 + up))} ${n(x - h * half)} ${n(foot - h * (0.08 + up))}Z`).join("") + `M${n(x - h * 0.025)} ${foot}V${n(foot - h * 0.2)}H${n(x + h * 0.025)}V${foot}Z`;
const bird = (x: number, y: number, s: number) => `M${x} ${y}C${n(x + 6 * s)} ${n(y - 9 * s)} ${n(x + 14 * s)} ${n(y - 8 * s)} ${n(x + 18 * s)} ${n(y - 1 * s)}C${n(x + 23 * s)} ${n(y - 8 * s)} ${n(x + 31 * s)} ${n(y - 9 * s)} ${n(x + 37 * s)} ${n(y - 1 * s)}C${n(x + 29 * s)} ${n(y - 4 * s)} ${n(x + 23 * s)} ${n(y - 1 * s)} ${n(x + 18 * s)} ${n(y + 6 * s)}C${n(x + 13 * s)} ${n(y - 1 * s)} ${n(x + 7 * s)} ${n(y - 4 * s)} ${x} ${y}Z`;

/** Seneca: life is long enough if you know how to use it. The sand runs down as the part is read. */
const hourglass: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(246, 104, 50)} /> },
  { near: 0.15, art: <path fill={sand} d={land(206, 14, 92, 1)} /> },
  { near: 0.3, art: (
    <g>
      <path fill={straw} d={land(236, 9, 74, 3.4)} />
      <path fill={cream} d="M12 176L56 154L100 176V184H12ZM18 184H28V240H18ZM40 184H50V240H40ZM62 184H72V240H62ZM84 184H94V240H84ZM10 236H102V246H10Z" />
      <path fill={clay} d={cypress(284, 244, 104) + cypress(312, 248, 78) + cypress(262, 246, 62)} />
    </g>
  ) },
  { near: 0.5, art: (
    <g>
      <path fill={rust} d={land(272, 7, 96, 0.4)} />
      <path fill={sand} d="M128 82H216C216 126 196 148 180 168C196 190 216 212 216 256H128C128 212 148 190 164 168C148 148 128 126 128 82Z" />
      <path fill={cream} d="M136 88H148C148 122 160 142 170 158C152 142 136 122 136 88ZM136 250C136 220 148 198 162 184C154 204 148 222 148 250Z" />
    </g>
  ) },
  { near: 0.51, moves: { transform: `scale(${through(1, 0.3)})`, transformOrigin: "172px 170px" }, art: <path fill={rust} d="M137 116C158 110 188 122 207 115C203 138 188 152 175 168H169C156 152 141 138 137 116Z" /> },
  { near: 0.505, art: <path fill={red} d="M170.600 166H173.400V255H170.600Z" /> },
  { near: 0.51, moves: { transform: `scale(${through(0.42, 1)})`, transformOrigin: "172px 256px" }, art: <path fill={red} d="M132 256C140 234 158 216 172 208C186 216 204 234 212 256Z" /> },
  { near: 0.52, art: (
    <g>
      <path fill={umber} d="M112 64H232V78H112ZM118 78H226V84H118ZM112 262H232V276H112ZM118 256H226V262H118Z" />
      <path fill={dark} d="M119 84H125V256H119ZM219 84H225V256H219Z" />
    </g>
  ) },
  { near: 0.86, art: <path fill={umber} d={land(312, 10, 70, 2.4)} /> },
];

/** Premchand: literature as the torch that walks ahead of the crowd. The flame grows as the part is read. */
const torch: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; const at = (r: number, t: number) => `${n(214 + r * Math.cos(t))} ${n(104 + r * Math.sin(t))}`; return `M${at(62, a - 0.05)}L${at(i % 2 ? 128 : 104, a)}L${at(62, a + 0.05)}Z`; }).join("") + disc(214, 104, 54)} /> },
  { near: 0.2, art: <g><path fill={sand} d={land(224, 9, 88, 2)} />{[-60, -26, 8, 42, 76, 110, 144].map((x, i) => <path key={x} fill={sand} d={man(x, 262, 0.92 + (i % 3) * 0.06)} />)}</g> },
  { near: 0.36, art: <g><path fill={clay} d={land(258, 6, 80, 1)} />{[-46, -6, 34, 74, 114].map((x, i) => <path key={x} fill={clay} d={man(x, 290, 1.08 + (i % 2) * 0.1)} />)}</g> },
  { near: 0.5, art: (
    <g>
      <path fill={rust} d={land(284, 5, 90, 0)} />
      <path fill={rust} d={man(20, 310, 1.24) + man(66, 312, 1.14)} />
      <path fill={dark} d={`${disc(172, 190, 13)}M150 300C148 262 146 226 160 212C168 206 178 206 186 210L206 168L215 172L196 226C196 252 198 276 202 300Z`} />
      <path fill={cream} d="M159 187C158 172 186 172 186 187C178 182 167 182 159 187ZM156 226C168 236 184 236 194 226L196 252C182 262 164 262 152 252Z" />
      <path fill={umber} d="M203 178L211 130H221L215 180ZM202 120H230L225 136H207Z" />
    </g>
  ) },
  { near: 0.52, moves: { transform: `scale(${through(0.86, 1.32)})`, transformOrigin: "216px 122px" }, art: <g><path fill={red} d="M226 52C222 70 240 82 240 102C240 116 230 124 216 124C201 124 192 114 194 98C195 88 203 82 204 70C210 76 211 82 211 86C220 78 218 64 226 52Z" /><path fill={cream} d="M218 88C218 98 226 102 225 111C224 118 220 121 215 121C208 121 205 115 206 109C207 102 215 98 218 88Z" /></g> },
  { near: 0.88, art: <path fill={umber} d={land(314, 9, 78, 1.2)} /> },
];

/** James: a habit is a path worn by walking it. The walker gets further along as the part is read. */
const path: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(110, 100, 46)} /> },
  { near: 0.14, art: <path fill={sand} d={land(176, 16, 82, 0.6)} /> },
  { near: 0.26, art: <g><path fill={straw} d={land(204, 9, 64, 2.6)} /><path fill={clay} d={pine(282, 214, 62) + pine(306, 216, 44) + pine(36, 208, 40)} /></g> },
  { near: 0.42, art: (
    <g>
      <path fill={clay} d={land(228, 5, 90, 0)} />
      <path fill={cream} d="M196 226C176 232 150 236 158 246C168 258 236 256 226 276C214 300 120 300 96 360H214C224 320 292 300 284 270C276 246 190 248 196 238C198 234 206 230 204 226Z" />
    </g>
  ) },
  { near: 0.46, moves: { transform: `translate(${through(0, 13, "px")}, ${through(0, -56, "px")}) scale(${through(1, 0.42)})`, transformOrigin: "190px 292px" }, art: <g><path fill={red} d={man(190, 292, 1.12)} /><path fill={dark} d="M180 224C180 214 200 214 200 224L205 226H175ZM207 246L216 292H213L203 250Z" /></g> },
  { near: 0.66, art: <g><path fill={rust} d="M-700 900V306C-400 280 -100 262 20 268C64 272 92 300 84 340L70 900ZM300 900L286 344C288 306 310 280 372 272C520 262 800 300 1000 306V900Z" /><path fill={umber} d={pine(14, 288, 124) + pine(332, 294, 142)} /></g> },
  { near: 0.92, art: <path fill={umber} d={land(326, 8, 70, 4)} /> },
];

/** Smith: one pin, and many hands. It goes down the bench as the part is read. */
const pins: Sheet[] = [
  { near: 0.06, art: <path fill={cream} d="M286 74C270 70 268 48 288 46C292 28 320 28 324 44C344 40 350 64 334 70C330 78 294 82 286 74Z" /> },
  { near: 0.2, art: (
    <g>
      <path fill={sand} d="M-700 900V150H20L64 112L108 150L152 112L196 150L240 112L284 150H288V80H314V150H1000V900Z" />
      <path fill={straw} d="M284 74H318V84H284ZM-700 150H1000V157H-700Z" />
      <path fill={clay} d={[-32, 20, 72, 124, 176, 228, 280, 332].map((x) => arch(x, 172, 30, 50)).join("")} />
      <path stroke={sand} strokeWidth="2.500" fill="none" d={[-32, 20, 72, 124, 176, 228, 280, 332].map((x) => `M${x + 15} 170V224M${x} 198H${x + 30}`).join("")} />
    </g>
  ) },
  { near: 0.42, art: <g>{[34, 104, 174, 244, 314].map((x, i) => <g key={x}><path fill={i % 2 ? umber : rust} d={man(x, 292, 1.24)} /><path fill={cream} d={`M${x - 11} 218C${x - 11} 204 ${x + 11} 204 ${x + 11} 218ZM${x - 9} 250H${x + 9}L${x + 12} 292H${x - 12}Z`} /></g>)}</g> },
  { near: 0.54, art: <path fill={umber} d="M-700 272H1000V284H-700ZM10 284H22V360H10ZM322 284H334V360H322Z" /> },
  { near: 0.55, moves: { transform: `translateX(${through(0, 214, "px")})` }, art: <path fill={red} d={`${disc(36, 262, 9)}M42 259.500H100L112 262L100 264.500H42Z`} /> },
  { near: 0.88, art: <path fill={rust} d={land(320, 4, 110, 1)} /> },
];

/** Emerson: every heart vibrates to that iron string. The light comes up behind it as the part is read. */
const ironString: Sheet[] = [
  { near: 0.05, moves: { transform: `translateY(${through(64, 0, "px")})` }, art: <path fill={cream} d={disc(172, 128, 74)} /> },
  { near: 0.16, art: <path fill={sand} d={land(216, 13, 86, 4)} /> },
  { near: 0.28, art: <g><path fill={straw} d={land(240, 8, 70, 1.6)} /><path fill={clay} d={pine(44, 250, 84) + pine(74, 252, 58) + pine(300, 250, 96) + pine(272, 252, 52)} /></g> },
  { near: 0.5, art: (
    <g>
      <path fill={clay} d={land(272, 6, 90, 2)} />
      <path fill={cream} d="M150 98H152.500V244H150ZM161 98H163.500V246H161ZM181 98H183.500V246H181ZM192 98H194.500V244H192Z" />
      <path fill={red} d="M170.200 98H174V248H170.200Z" />
      <path fill={rust} d="M124 66C104 96 104 142 126 176C142 200 142 222 136 246L150 254C160 226 158 200 144 176C128 150 124 118 138 92C146 78 140 62 124 66ZM220 66C240 96 240 142 218 176C202 200 202 222 208 246L194 254C184 226 186 200 200 176C216 150 220 118 206 92C198 78 204 62 220 66Z" />
      <path fill={umber} d="M126 90H218V100H126ZM128 242H216C218 262 206 280 172 280C138 280 126 262 128 242Z" />
    </g>
  ) },
  { near: 0.88, art: <path fill={umber} d={land(312, 10, 76, 0.2)} /> },
];

/** Tagore: walls on every side, and one river that does not stop for them. The boat goes with it. */
const river: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(236, 94, 42)} /> },
  { near: 0.18, art: <g><path fill={sand} d="M-700 900V160H-20V148H8V160H36V148H64V160H92V148H120V160H148V196H204V160H232V148H260V160H288V148H316V160H344V148H372V160H1000V900Z" /><path fill={red} d="M160 196H192C184 212 196 226 206 244H130C142 228 166 212 160 196Z" /></g> },
  { near: 0.34, art: <g><path fill={clay} d="M-700 900V204H-14V190H18V204H50V190H82V204H112V240H222V204H248V190H280V204H312V190H344V204H1000V900Z" /><path fill={straw} d="M-700 222H100V226H-700ZM236 222H1000V226H236Z" /><path fill={red} d="M130 240H206C198 256 218 270 262 300H74C112 274 138 258 130 240Z" /></g> },
  { near: 0.52, moves: { transform: `translate(${through(0, -14, "px")}, ${through(-34, 6, "px")}) scale(${through(0.62, 1.06)})`, transformOrigin: "172px 270px" }, art: <g><path fill={dark} d="M128 254C146 264 198 264 218 252C212 272 200 278 172 278C146 278 134 270 128 254Z" /><path fill={cream} d="M170 178C196 196 206 222 204 248H170Z" /><path fill={dark} d="M166 172H170V256H166Z" /><path fill={umber} d={man(150, 258, 0.6)} /></g> },
  { near: 0.62, art: <path fill={rust} d="M-700 900V252H-10V236H28V252H64V284C70 300 60 316 44 340V900ZM1000 900V252H354V236H316V252H280V284C276 300 288 318 306 340V900Z" /> },
  { near: 0.6, art: <path fill={red} d="M60 300C96 290 130 304 172 296C214 288 250 302 290 296L360 900H0Z" /> },
  { near: 0.9, art: <path fill={umber} d="M-700 900V318C-300 300 -60 300 30 316C70 322 96 336 104 360V900ZM1000 900V312C700 300 400 300 320 312C280 320 252 336 246 360V900Z" /> },
];

/** Thoreau: Walden Pond, sounded with a line until its deepest place was found. */
const soundings: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(92, 84, 38)} /> },
  { near: 0.16, art: <path fill={sand} d={land(136, 11, 76, 2.2)} /> },
  { near: 0.3, art: (
    <g>
      <path fill={clay} d={[[-40, 88], [-4, 112], [30, 84], [58, 64], [226, 58], [318, 116], [350, 92], [384, 118]].map(([x, h]) => pine(x, 170, h)).join("") + "M-700 164H1000V180H-700Z"} />
      <path fill={umber} d="M242 134H304V172H242Z" /><path fill={rust} d="M234 138L273 104L312 138ZM290 100H299V124H290Z" /><path fill={cream} d="M254 146H266V158H254ZM278 144H292V172H278Z" />
    </g>
  ) },
  { near: 0.42, art: <path fill={straw} d={land(180, 2, 22, 0)} /> },
  { near: 0.46, art: <path fill={clay} d={land(212, 5, 58, 1)} /> },
  { near: 0.5, art: <path fill={rust} d={land(246, 7, 66, 3)} /> },
  { near: 0.52, moves: { transform: `scaleY(${through(0.24, 1)})`, transformOrigin: "172px 176px" }, art: <path fill={red} d="M171 176H174V286H171Z" /> },
  { near: 0.52, moves: { transform: `translateY(${through(-84, 0, "px")})` }, art: <path fill={red} d="M172.500 278C182 286 182 300 172.500 302C163 300 163 286 172.500 278Z" /> },
  { near: 0.53, art: <g><path fill={dark} d="M112 166C132 174 186 174 206 164C202 184 190 190 160 190C132 190 118 182 112 166Z" /><path fill={umber} d={man(146, 176, 0.76)} /><path fill={cream} d="M136 132C138 122 154 122 156 132L163 134H129Z" /><path fill={umber} d="M150 144L174 156L172 162L148 154Z" /></g> },
  { near: 0.84, art: <path fill={umber} d={land(304, 12, 82, 0.4)} /> },
];

/** Wollstonecraft: the cage is still there, and the door is open. */
const cage: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(258, 116, 44)} /> },
  { near: 0.14, art: <path fill={straw} d={land(212, 12, 78, 0)} /> },
  { near: 0.32, art: <path fill={clay} fillRule="evenodd" d={`M-700 -300H1000V900H-700Z${arch(38, 34, 268, 236)}`} /> },
  { near: 0.36, art: <path fill={sand} d="M169 34H175V270H169ZM38 160H306V165H38Z" /> },
  { near: 0.5, art: (
    <g>
      <path fill={umber} d="M-700 268H1000V282H-700Z" />
      <path fill="none" stroke={dark} strokeWidth="3" strokeLinecap="round" d="M126 104V262M126 104C104 108 100 132 100 152V262M126 104C84 106 74 130 74 152V262M126 104C148 108 152 132 152 152V262M126 104C168 106 178 130 178 152V170M178 232V262M126 104a8 8 0 1 1 0.100 0" />
      <path fill={dark} d="M68 148H184V154H68ZM66 256H186V268H66Z" />
      <path fill="none" stroke={dark} strokeWidth="3" strokeLinejoin="round" d="M178 170L212 180V244L178 232M190 174V236M201 177V240" />
    </g>
  ) },
  { near: 0.6, moves: { transform: `translate(${through(-26, 22, "px")}, ${through(44, -22, "px")}) scale(${through(0.8, 1.06)})`, transformOrigin: "240px 130px" }, art: <path fill={red} d="M206 128C216 116 230 114 240 120C246 96 268 78 292 76C288 96 280 114 266 124C284 122 300 126 312 136C292 142 270 146 252 144C236 148 222 142 216 134L200 138Z" /> },
  { near: 0.88, art: <g><path fill={rust} d="M-700 900V-300H6C22 60 34 150 2 340V900ZM1000 900V-300H338C322 60 310 150 342 340V900Z" /><path fill={umber} d={land(322, 5, 90, 2)} /></g> },
];

/** Mill: if all mankind minus one were of one opinion. The one stands a little taller as the part is read. */
const minusOne: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(172, 118, 62)} /> },
  { near: 0.18, art: <g><path fill={sand} d={land(226, 8, 90, 1)} />{Array.from({ length: 17 }, (_, i) => -100 + i * 34).map((x) => <path key={x} fill={sand} d={man(x, 262, 1.02)} />)}</g> },
  { near: 0.32, art: <g><path fill={clay} d="M-700 280H1000V900H-700Z" />{Array.from({ length: 13 }, (_, i) => -84 + i * 42).filter((x) => x !== 168).map((x) => <path key={x} fill={clay} d={man(x, 290, 1.26)} />)}</g> },
  { near: 0.5, moves: { transform: `translateY(${through(16, -10, "px")})` }, art: <path fill={red} d={man(172, 322, 1.86)} /> },
  { near: 0.62, art: <g><path fill={rust} d="M-700 318H1000V900H-700Z" />{[-112, -56, 0, 56, 288, 344, 400, 456].map((x) => <path key={x} fill={rust} d={man(x, 330, 1.62)} />)}</g> },
  { near: 0.9, art: <g>{[-90, -8, 352, 434].map((x) => <path key={x} fill={umber} d={man(x, 372, 2.1)} />)}<path fill={umber} d={land(338, 4, 90, 1)} /></g> },
];

const wall = (y: number, from: number, to: number, tooth: number) => `M${from} 900V${y}${Array.from({ length: Math.floor((to - from) / (tooth * 2)) }, () => `v${-tooth}h${tooth}v${tooth}h${tooth}`).join("")}H${to}V900Z`;

/** Marcus Aurelius: walls within walls, and a lamp in the quiet place at the middle. */
const citadel: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(96, 88, 34)} /> },
  { near: 0.14, art: <path fill={sand} d={land(214, 18, 70, 2)} /> },
  { near: 0.28, art: <g><path fill={cream} d="M132 230V104L172 74L212 104V230Z" /><path fill={rust} d="M122 108L172 68L222 108Z" /><path fill={dark} d={arch(156, 128, 32, 54)} /></g> },
  { near: 0.3, moves: { transform: `scale(${through(0.55, 1.12)})`, transformOrigin: "172px 178px" }, art: <path fill={red} d="M174 138C173 150 184 156 183 168C182 175 178 179 172 179C165 179 161 174 162 166C163 158 172 152 174 138Z" /> },
  { near: 0.4, art: <g><path fill={straw} d={wall(202, 92, 252, 8)} /><path fill={clay} d="M84 176H108V900H84ZM236 176H260V900H236ZM80 168H112V178H80ZM232 168H264V178H232Z" /></g> },
  { near: 0.54, art: <g><path fill={clay} d={wall(238, 20, 324, 10)} /><path fill={rust} d="M10 206H42V900H10ZM302 206H334V900H302ZM4 196H48V208H4ZM296 196H340V208H296Z" /><path fill={umber} d={cypress(66, 268, 58) + cypress(282, 268, 66)} /></g> },
  { near: 0.72, art: <path fill={rust} fillRule="evenodd" d={`${wall(278, -700, 1000, 12)}${arch(150, 292, 44, 608)}`} /> },
  { near: 0.92, art: <path fill={umber} d={land(326, 7, 80, 0)} /> },
];

/** Gandhi: the spinning wheel, with its one thread. It turns as the part is read. */
const charkha: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(260, 92, 40)} /> },
  { near: 0.16, art: <path fill={sand} d={land(208, 10, 88, 1)} /> },
  { near: 0.3, art: (
    <g>
      <path fill={straw} d="M208 178H320V262H208Z" /><path fill={rust} d="M192 184C216 158 236 132 264 128C292 132 314 158 338 184Z" /><path fill={umber} d={arch(250, 206, 30, 56)} />
      <path fill={clay} d={`${land(248, 5, 76, 2)}M36 252C44 206 40 164 30 122L37 120C50 164 54 208 48 252Z`} />
      <path fill={clay} d="M34 122C10 108 -12 116 -24 138C-4 128 14 126 34 122ZM34 122C16 90 -8 84 -26 92C0 98 18 106 34 122ZM34 122C34 88 52 70 74 70C58 86 46 102 34 122ZM34 122C56 104 80 108 92 128C72 122 54 120 34 122Z" />
    </g>
  ) },
  { near: 0.5, moves: { transform: `rotate(${through(0, 260, "deg")})`, transformOrigin: "132px 192px" }, art: (
    <g fill="none" stroke={umber}>
      <circle cx="132" cy="192" r="70" strokeWidth="9" /><circle cx="132" cy="192" r="13" fill={umber} />
      <path strokeWidth="5" d={Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI; return `M${n(132 + 68 * Math.cos(a))} ${n(192 + 68 * Math.sin(a))}L${n(132 - 68 * Math.cos(a))} ${n(192 - 68 * Math.sin(a))}`; }).join("")} />
      <circle cx="132" cy="192" r="5" fill={cream} stroke="none" />
    </g>
  ) },
  { near: 0.54, art: (
    <g>
      <path fill="none" stroke={red} strokeWidth="2.600" d="M140 122L262 214M150 260L262 226M262 220C282 190 300 150 306 96" />
      <path fill={dark} d="M40 276H304V290H40ZM126 200H138V278H126ZM256 222H267V278H256Z" />
      <path fill={dark} d={disc(262, 220, 8)} /><path fill={cream} d="M296 78C308 74 320 82 318 94C316 106 300 108 294 98C290 90 290 82 296 78Z" />
    </g>
  ) },
  { near: 0.88, art: <path fill={rust} d={land(316, 7, 84, 3)} /> },
];

/** Franklin: a printer who set out to correct himself. The press comes down as the part is read. */
const press: Sheet[] = [
  { near: 0.08, art: <g><path fill={cream} d={disc(172, 96, 40)} /><path fill={straw} d="M-700 900V176H60L88 148L116 176H150V120L160 84L170 120V176H214L244 142L274 176H1000V900Z" /></g> },
  { near: 0.24, art: <path fill={sand} fillRule="evenodd" d="M-700 -300H1000V900H-700ZM52 36H292V204H52Z" /> },
  { near: 0.28, art: <path fill={sand} d="M168 36H176V204H168ZM52 116H292V123H52Z" /> },
  { near: 0.4, art: <g><path fill={umber} d="M-700 62C-300 70 100 72 172 72C300 72 700 68 1000 60V63C700 71 300 75 172 75C100 75 -300 73 -700 65Z" /><path fill={cream} d="M-26 72H24V132H-26ZM34 73H84V138H34ZM260 73H310V136H260ZM320 72H370V130H320Z" /><path fill={clay} d={[-18, 42, 268, 328].map((x) => [84, 92, 100, 108, 116].map((y, i) => `M${x} ${y}h${i === 4 ? 20 : 34}v2.600h${i === 4 ? -20 : -34}Z`).join("")).join("")} /></g> },
  { near: 0.5, art: <g><path fill={umber} d="M106 92H124V290H106ZM220 92H238V290H220ZM98 82H246V104H98ZM100 132H244V144H100Z" /><path fill={dark} d="M94 252H250V270H94ZM90 286H254V298H90Z" /><path fill={cream} d="M128 243H216V252H128Z" /><path fill={red} d="M136 240H208V244H136Z" /></g> },
  { near: 0.52, moves: { transform: `translateY(${through(0, 42, "px")})` }, art: <g><path fill={dark} d="M165 140H179V186H165ZM172 164L270 152V160L172 174Z" /><path fill={rust} d="M128 184H216V198H128Z" /></g> },
  { near: 0.51, art: <path fill={umber} d="M98 82H246V104H98ZM100 132H244V144H100Z" /> },
  { near: 0.88, art: <path fill={rust} d={land(318, 4, 100, 1)} /> },
];

/** Bacon: the ship going out between the pillars that were once the end of the world. */
const pillars: Sheet[] = [
  { near: 0.05, art: <path fill={cream} d={disc(190, 128, 56)} /> },
  { near: 0.16, art: <path fill={straw} d={land(206, 3, 24, 0)} /> },
  { near: 0.26, moves: { transform: `translate(${through(-14, 26, "px")}, ${through(6, -30, "px")}) scale(${through(1.12, 0.6)})`, transformOrigin: "172px 232px" }, art: (
    <g>
      <path fill={dark} d="M168 92H173V212H168Z" />
      <path fill={red} d="M164 104C132 124 124 160 130 196H164ZM177 100C210 122 220 160 214 196H177Z" />
      <path fill={umber} d="M114 202H232C224 226 210 236 172 236C140 236 122 226 114 202Z" /><path fill={cream} d="M122 210H226L224 215H124Z" /><path fill={dark} d="M173 86L194 92L173 98Z" />
    </g>
  ) },
  { near: 0.36, art: <path fill={clay} d={land(234, 4, 20, 2)} /> },
  { near: 0.5, art: <path fill={rust} d={land(262, 5, 25, 1)} /> },
  { near: 0.62, art: <g><path fill={sand} d="M20 74H72V286H20ZM272 74H324V286H272Z" /><path fill={cream} d="M8 48H84V60H8ZM14 60H78V74H14ZM10 276H82V292H10ZM260 48H336V60H260ZM266 60H330V74H266ZM262 276H334V292H262Z" /><path fill={straw} d={[28, 39, 50, 61, 280, 291, 302, 313].map((x) => `M${x} 82H${x + 4}V270H${x}Z`).join("")} /></g> },
  { near: 0.7, art: <path fill={umber} d={land(290, 6, 30, 0)} /> },
  { near: 0.92, art: <path fill={rust} d={land(326, 6, 34, 2)} /> },
];

/** A chapter the reader brought: the sun comes up over it as it is read. */
const sunrise: Sheet[] = [
  { near: 0.05, moves: { transform: `translateY(${through(72, 0, "px")})` }, art: <path fill={red} d={disc(172, 128, 48)} /> },
  { near: 0.1, art: <path fill={rust} d={bird(238, 84, 0.8) + bird(268, 104, 0.6) + bird(70, 96, 0.7)} /> },
  { near: 0.18, art: <path fill={cream} d={land(204, 15, 72, 0.4)} /> },
  { near: 0.34, art: <path fill={straw} d={land(230, 11, 60, 2.4)} /> },
  { near: 0.5, art: <g><path fill={clay} d={land(260, 9, 84, 4.2)} /><path fill={rust} d={cypress(56, 272, 92) + cypress(82, 274, 64) + cypress(290, 266, 80)} /></g> },
  { near: 0.7, art: <path fill={rust} d={land(290, 8, 70, 1)} /> },
  { near: 0.92, art: <path fill={umber} d={land(324, 8, 76, 3)} /> },
];

const SCENES: Record<string, Sheet[]> = {
  "william-james-habit": path,
  "adam-smith-division-of-labour": pins,
  "premchand-sahitya-ka-uddeshya": torch,
  "seneca-shortness-of-life": hourglass,
  "emerson-self-reliance": ironString,
  "tagore-nationalism": river,
  "thoreau-walden": soundings,
  "wollstonecraft-rights-of-woman": cage,
  "mill-on-liberty": minusOne,
  "marcus-aurelius-meditations": citadel,
  "gandhi-hind-swaraj": charkha,
  "franklin-autobiography": press,
  "bacon-essays": pillars,
};

/** Every book has a picture of its own, in a field 344 wide and 360 high. */
export const sceneOf = (bookId: string): Sheet[] => SCENES[bookId] ?? sunrise;
