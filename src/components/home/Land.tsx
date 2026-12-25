/* eslint-disable @next/next/no-img-element -- Still pictures that are already the right size. */
import type { CSSProperties, ReactNode } from "react";
import hills1 from "./art/hills1.webp";
import hills2 from "./art/hills2.webp";
import hills3 from "./art/hills3.webp";
import phone1 from "./art/phone1.webp";
import phone2 from "./art/phone2.webp";
import range from "./art/range.webp";
import s from "./Land.module.css";
import { ribbonOf, type Turn } from "./ribbonShape";

/** The ribbon of the book on the desk, from where it comes through the window to the gate of the city. It hangs, lies on the hills as a road, and falls into the night. */
const WAY: Turn[] = [
  [1256, -20, 22, 1], [1256, 420, 22, 1], [1254, 680, 23, 1], [1246, 856, 25, 0.8], [1196, 922, 27, 0.5], [1040, 964, 28, 0.4], [800, 986, 29, 0.4], [500, 1002, 30, 0.4],
  [250, 1020, 31, 0.42], [112, 1076, 33, 0.5], [88, 1156, 35, 0.6], [170, 1245, 36, 0.5], [390, 1356, 37, 0.42], [700, 1412, 38, 0.4], [1040, 1438, 40, 0.4], [1262, 1470, 42, 0.42],
  [1366, 1543, 44, 0.55], [1360, 1646, 46, 0.55], [1210, 1744, 47, 0.45], [880, 1830, 48, 0.42], [500, 1870, 48, 0.42], [270, 1894, 46, 0.5], [176, 1952, 42, 0.85], [158, 2056, 36, 1],
  [172, 2196, 31, 1], [160, 2336, 27, 1], [184, 2476, 24, 0.9], [270, 2572, 23, 0.55], [430, 2612, 22, 0.45], [600, 2608, 20, 0.45], [690, 2582, 17, 0.6], [719, 2530, 14, 1], [720, 2492, 14, 1],
];
/** The same on a phone, on its own hills: it keeps to the sides of the stories and crosses between them. One unit is one pixel of a 390 wide screen. */
const WAY_PHONE: Turn[] = [
  [356, -20, 15.4, 1], [356, 300, 15.4, 1], [357, 560, 15.4, 1], [352, 636, 16, 0.8], [318, 682, 16, 0.5], [240, 697, 16, 0.42], [140, 704, 17, 0.42], [60, 716, 17, 0.5], [24, 752, 18, 0.75],
  [18, 830, 18, 1], [17, 960, 18, 1], [20, 1080, 19, 0.9], [50, 1146, 19, 0.55], [130, 1164, 19, 0.42], [250, 1170, 20, 0.42], [335, 1184, 20, 0.5], [368, 1222, 21, 0.75],
  [373, 1300, 21, 1], [372, 1450, 21, 1], [368, 1570, 21, 0.9], [335, 1640, 21, 0.55], [240, 1668, 21, 0.42], [130, 1684, 20, 0.42], [56, 1702, 19, 0.5], [26, 1750, 17, 0.85],
  [22, 1840, 15, 1], [27, 1960, 13, 1], [24, 2060, 12, 1], [42, 2130, 11, 0.7], [100, 2156, 10, 0.45], [160, 2152, 9, 0.5], [190, 2138, 8, 0.7], [195, 2120, 7, 1], [195, 2098, 7, 1],
];

const STARS = [[330, 2022, 4], [420, 1968, 5], [548, 2012, 3], [936, 1988, 4], [1030, 2072, 8], [1180, 1982, 5], [1326, 2098, 6], [1090, 2226, 3], [300, 2226, 6], [1264, 2286, 4], [76, 2376, 4], [1372, 2376, 7], [420, 2376, 3], [52, 2096, 5]];
const STARS_PHONE = [[62, 1806, 3], [120, 1770, 2.5], [306, 1784, 3], [352, 1850, 4.5], [70, 1900, 4], [330, 1980, 3], [54, 2010, 2.5], [366, 2100, 3]];
const star = ([x, y, r]: number[]) => `M${Array.from({ length: 10 }, (_, i) => { const [a, far] = [(i * Math.PI) / 5 - Math.PI / 2 + x, i % 2 ? r * 0.46 : r]; return `${(x + Math.cos(a) * far).toFixed(1)} ${(y + Math.sin(a) * far).toFixed(1)}`; }).join("L")}Z`;

interface WayProps { className: string; name: string; turns: Turn[]; stars: number[][]; size: [number, number]; dusk: [number, number]; shade: number }

/** The ribbon and the stars around the end of it. dusk: from where to where the night falls on it. */
function Way({ className, name, turns, stars, size: [w, h], dusk, shade }: WayProps) {
  const { shape, stitches } = ribbonOf(turns);
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`}>
      <linearGradient id={name} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={dusk[0]} y2={dusk[1]}><stop stopColor="#cc4119" /><stop offset="1" stopColor="#8f2a10" /></linearGradient>
      <path fill="#c79a72" fillOpacity="0.8" d={stars.map(star).join("")} />
      {[shade, shade / 2].map((off) => <path key={off} className={s.shade} d={shape} transform={`translate(${-off} ${off})`} />)}
      <path fill={`url(#${name})`} d={shape} />
      <path className={s.stitches} d={stitches} />
    </svg>
  );
}

/** Everything outside the window: the evening sun, the hills the stories stand on, and the night with the city in it. The ribbon runs through all of it. */
export function Land({ children }: { children: ReactNode }) {
  return (
    <div className={s.land}>
      <div className={s.sky} aria-hidden="true">
        <span className={s.sun}><i /><i /><i /></span>
        <img className={s.range} src={range.src} width={range.width} height={range.height} alt="" loading="lazy" decoding="async" />
        {[hills1, hills2, hills3].map((art, i) => <img key={art.src} className={s.hills} style={{ "--at": i } as CSSProperties} src={art.src} width={art.width} height={art.height} alt="" loading="lazy" decoding="async" />)}
        {[phone1, phone2].map((art, i) => <img key={art.src} className={s.hillsPhone} style={{ "--at": i } as CSSProperties} src={art.src} width={art.width} height={art.height} alt="" loading="lazy" decoding="async" />)}
        <svg className={s.window} viewBox="-560 0 2560 660" preserveAspectRatio="none">
          <path className={s.wall} fillRule="evenodd" d="M-560 0H2000V660H1740C1740 300 1290 58 720 58C150 58 -300 300 -300 660H-560Z" />
          <g transform="translate(0 40)">
          {[[34, 0.05], [22, 0.07], [12, 0.1]].map(([wide, dark]) => <path key={wide} fill="none" stroke="rgb(74 28 10)" strokeOpacity={dark} strokeWidth={wide * 2} d="M-292 630C-292 266 154 28 720 28C1286 28 1732 266 1732 630" />)}
          <path fill="none" stroke="#e9cda8" strokeWidth="24" d="M-300 620C-300 260 150 18 720 18C1290 18 1740 260 1740 620" />
          <path fill="none" stroke="#fff6e6" strokeWidth="5" d="M-288 620C-288 268 156 30 720 30C1284 30 1728 268 1728 620" />
          </g>
        </svg>
        <span className={s.moon}><i /><i /><i /></span>
        <Way className={s.way} name="dusk" turns={WAY} stars={STARS} size={[1440, 2760]} dusk={[1756, 2526]} shade={9} />
        <Way className={s.wayPhone} name="duskPhone" turns={WAY_PHONE} stars={STARS_PHONE} size={[390, 2300]} dusk={[1640, 2110]} shade={6.3} />
      </div>
      {children}
    </div>
  );
}
