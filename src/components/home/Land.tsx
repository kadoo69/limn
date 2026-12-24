/* eslint-disable @next/next/no-img-element -- Still pictures that are already the right size. */
import type { ReactNode } from "react";
import hills1 from "./art/hills1.webp";
import hills2 from "./art/hills2.webp";
import hills3 from "./art/hills3.webp";
import range from "./art/range.webp";
import s from "./Land.module.css";
import { ribbonOf, type Turn } from "./ribbonShape";

/** The ribbon of the book on the desk, from where it comes through the window to the gate of the city. It hangs, lies on the hills as a road, and falls into the night. */
const WAY: Turn[] = [
  [1256, -20, 22, 1], [1256, 420, 22, 1], [1254, 680, 23, 1], [1246, 776, 25, 0.8], [1196, 842, 27, 0.5], [1040, 884, 28, 0.4], [800, 906, 29, 0.4], [500, 922, 30, 0.4],
  [250, 940, 31, 0.42], [112, 984, 33, 0.5], [88, 1048, 35, 0.6], [170, 1118, 36, 0.5], [390, 1206, 37, 0.42], [700, 1262, 38, 0.4], [1040, 1288, 40, 0.4], [1262, 1320, 42, 0.42],
  [1366, 1374, 44, 0.55], [1360, 1450, 46, 0.55], [1210, 1548, 47, 0.45], [880, 1634, 48, 0.42], [500, 1674, 48, 0.42], [270, 1698, 46, 0.5], [176, 1756, 42, 0.85], [158, 1860, 36, 1],
  [172, 2000, 31, 1], [160, 2140, 27, 1], [184, 2280, 24, 0.9], [270, 2376, 23, 0.55], [430, 2416, 22, 0.45], [600, 2412, 20, 0.45], [690, 2386, 17, 0.6], [719, 2334, 14, 1], [720, 2296, 14, 1],
];
const { shape, stitches } = ribbonOf(WAY);

const STARS = [[330, 1826, 4], [420, 1772, 5], [548, 1816, 3], [936, 1792, 4], [1030, 1876, 8], [1180, 1786, 5], [1326, 1902, 6], [1090, 2030, 3], [300, 2030, 6], [1264, 2090, 4], [76, 2180, 4], [1372, 2180, 7], [420, 2180, 3], [52, 1900, 5]];
const star = ([x, y, r]: number[]) => `M${Array.from({ length: 10 }, (_, i) => { const [a, far] = [(i * Math.PI) / 5 - Math.PI / 2 + x, i % 2 ? r * 0.46 : r]; return `${(x + Math.cos(a) * far).toFixed(1)} ${(y + Math.sin(a) * far).toFixed(1)}`; }).join("L")}Z`;

/** Everything outside the window: the evening sun, the hills the stories stand on, and the night with the city in it. The ribbon runs through all of it. */
export function Land({ children }: { children: ReactNode }) {
  return (
    <div className={s.land}>
      <div className={s.sky} aria-hidden="true">
        <span className={s.sun}><i /><i /><i /></span>
        <img className={s.range} src={range.src} width={range.width} height={range.height} alt="" loading="lazy" decoding="async" />
        {[hills1, hills2, hills3].map((art, i) => <img key={art.src} className={s.hills} style={{ "--at": i } as never} src={art.src} width={art.width} height={art.height} alt="" loading="lazy" decoding="async" />)}
        <svg className={s.window} viewBox="-560 0 2560 660" preserveAspectRatio="none">
          <path className={s.wall} fillRule="evenodd" d="M-560 0H2000V660H1740C1740 300 1290 58 720 58C150 58 -300 300 -300 660H-560Z" />
          <g transform="translate(0 40)">
          {[[34, 0.05], [22, 0.07], [12, 0.1]].map(([wide, dark]) => <path key={wide} fill="none" stroke="rgb(74 28 10)" strokeOpacity={dark} strokeWidth={wide * 2} d="M-292 630C-292 266 154 28 720 28C1286 28 1732 266 1732 630" />)}
          <path fill="none" stroke="#e9cda8" strokeWidth="24" d="M-300 620C-300 260 150 18 720 18C1290 18 1740 260 1740 620" />
          <path fill="none" stroke="#fff6e6" strokeWidth="5" d="M-288 620C-288 268 156 30 720 30C1284 30 1728 268 1728 620" />
          </g>
        </svg>
        <span className={s.moon}><i /><i /><i /></span>
        <svg className={s.way} viewBox="0 0 1440 2560">
          {/* The night falls on the ribbon too. */}
          <linearGradient id="dusk" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="1560" y2="2330"><stop stopColor="#cc4119" /><stop offset="1" stopColor="#8f2a10" /></linearGradient>
          <path fill="#c79a72" fillOpacity="0.8" d={STARS.map(star).join("")} />
          <path className={s.shade} d={shape} transform="translate(-9 9)" /><path className={s.shade} d={shape} transform="translate(-4 4)" />
          <path className={s.ribbon} d={shape} />
          <path className={s.stitches} d={stitches} />
        </svg>
      </div>
      {children}
    </div>
  );
}
