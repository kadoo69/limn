import type { Cut, Tone } from "./tones";

export type Roof =
  | "cone" | "dome" | "keep" | "column" | "tiles" | "pediment" | "saw" | "stack" | "terrace" | "pavilion" | "bangla" | "veranda"
  | "cabin" | "gambrel" | "rod" | "steeple" | "tudor" | "turrets" | "mansard" | "curved" | "cupola" | "crested" | "clock";

/** Battlements between two edges, standing on y. Always the same on the left as on the right. */
const merlons = (half: number, y: number, teeth: number, tall = 15): string => {
  const step = (half * 2) / (teeth * 2 - 1);
  return Array.from({ length: teeth }, (_, i) => `M${(-half + i * 2 * step).toFixed(1)} ${y + 1}V${y - tall}h${step.toFixed(1)}V${y + 1}Z`).join("");
};
const box = (half: number, top: number, bottom: number) => `M${-half} ${bottom}V${top}H${half}V${bottom}Z`;
/** The same shape on both sides of the middle. */
const both = (x: number, half: number, top: number, bottom: number) => [-x, x].map((at) => `M${at - half} ${bottom}V${top}h${half * 2}V${bottom}Z`).join("");
const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const arch = (x: number, half: number, top: number, bottom: number) => `M${x - half} ${bottom}V${top + half}A${half} ${half} 0 0 1 ${x + half} ${top + half}V${bottom}Z`;

/** Every roof is drawn round the middle of its tower. y = 0 is the top of the wall, and nothing stands higher than -150. The light comes from the left. */
export const ROOFS: Record<Roof, (top: Tone, trim: Tone, wall: Tone) => Cut[]> = {
  cone: (top) => [[top, "M-102 6Q0 26 102 6L3 -138H-3Z"], ["fold", "M0 16Q60 15 102 6L3 -138H0Z"], ["umber", disc(0, -142, 7)]],
  dome: (top, trim, wall) => [
    [wall, box(76, -30, 2)], [trim, box(84, -34, -26) + box(94, -2, 6)], [top, "M-74 -34C-74 -84 -40 -112 0 -116C40 -112 74 -84 74 -34Z"],
    ["fold", "M14 -34C24 -70 18 -100 0 -116C40 -112 74 -84 74 -34Z"], [trim, box(14, -134, -112)], ["umber", "M-19 -132Q-8 -146 0 -150Q8 -146 19 -132Z"],
  ],
  keep: (top, trim, wall) => [[wall, box(100, -26, 4) + merlons(100, -26, 6, 18)], ["fold", "M62 4V-26H100V4Z"], [trim, box(100, 0, 8)], [wall, box(44, -74, -26) + merlons(44, -74, 4, 14)], ["fold", "M14 -26V-74H44V-26Z"], ["umber", arch(0, 9, -62, -26)]],
  column: (top, trim, wall) => [
    [wall, box(100, -26, 4) + merlons(100, -26, 6, 18)], [trim, box(100, 0, 8) + box(34, -40, -26) + box(27, -48, -40)], [wall, "M-17 -48L-15 -126H15L17 -48Z"],
    ["fold", "M4 -48V-126H15L17 -48Z"], ["rust", "M-16.500 -58L16.500 -70V-65L-16.500 -53ZM-16 -78L16 -90V-85L-16 -73ZM-15.500 -98L15.500 -110V-105L-15.500 -93Z"], [trim, box(24, -134, -126)], ["umber", box(9, -139, -134) + disc(0, -144, 6)],
  ],
  tiles: (top) => [[top, "M-112 6L-64 -54H64L112 6Z"], ["fold", "M40 6L30 -54H64L112 6Z"], ["umber", "M-67 -60H67V-52H-67ZM-112 4H112V12H-112Z"], ["fold", [-84, -56, -28, 0, 28, 56, 84].map((x) => `M${x - 1.500} 4L${x * 0.57 - 1.200} -52h2.500L${x + 1.500} 4Z`).join("")]],
  pediment: (top, trim, wall) => [[top, "M-116 -22L0 -92L116 -22Z"], [wall, "M-88 -24L0 -78L88 -24Z"], ["fold", "M0 -78L88 -24H0Z"], [trim, box(110, -24, 4)], ["rust", disc(0, -44, 11)], ["umber", box(110, 0, 8)], [top, "M-7 -90L0 -110L7 -90ZM-114 -22L-106 -40L-98 -22ZM98 -22L106 -40L114 -22Z"]],
  saw: (top, trim) => [[top, "M-98 4V-66L-32.700 -12V-66L32.700 -12V-66L98 -12V4Z"], [trim, "M-92 -8V-54L-84 -47V-8ZM-26.700 -14V-54L-18.700 -47V-14ZM38.700 -14V-54L46.700 -47V-14Z"], ["dark", box(100, 0, 8)]],
  stack: (top, trim, wall) => [["rust", "M-20 -24L-13 -146H13L20 -24Z"], ["fold", "M4 -24L3 -146H13L20 -24Z"], ["umber", box(17, -150, -140) + "M-17 -70H17L18 -62H-18Z"], [wall, box(98, -24, 4)], [trim, box(102, -28, -20)], ["dark", box(98, 0, 8)]],
  terrace: (top, trim, wall) => [[wall, both(72, 22, -58, -20) + box(98, -26, 4)], ["fold", "M72 -20V-58H94V-20ZM62 4V-20H98V4Z"], [trim, both(72, 26, -62, -56) + box(102, -30, -23) + "M-112 10L-100 0H100L112 10Z"], ["umber", arch(-72, 7, -46, -26) + arch(72, 7, -46, -26)], [top, [-80, -48, -16, 16, 48, 80].map((x) => `M${x - 7} -14h14v8h-14Z`).join("")]],
  pavilion: (top, trim, wall) => [
    [wall, box(98, -26, 4)], [trim, box(102, -30, -23) + "M-112 10L-100 0H100L112 10Z"], ["fold", "M62 4V-23H98V4Z"], [trim, both(34, 4, -72, -30) + both(12, 3.500, -72, -30)],
    [trim, "M-54 -68L-44 -78H44L54 -68Z"], [top, "M-40 -78C-42 -104 -20 -114 0 -126C20 -114 42 -104 40 -78Z"], ["fold", "M8 -78C16 -100 10 -114 0 -126C20 -114 42 -104 40 -78Z"], ["umber", "M-3 -124L0 -146L3 -124Z"],
  ],
  bangla: (top, trim) => [[top, "M-116 20C-84 -46 -50 -84 0 -84C50 -84 84 -46 116 20Q0 -34 -116 20Z"], ["fold", "M0 -84C50 -84 84 -46 116 20Q60 -6 20 -7C26 -40 18 -66 0 -84Z"], [trim, "M-116 20Q0 -34 116 20V28Q0 -26 -116 28Z"], ["umber", [-26, 0, 26].map((x) => `M${x - 4} ${x ? -78 : -82}L${x} ${x ? -100 : -110}L${x + 4} ${x ? -78 : -82}Z`).join("")]],
  veranda: (top, trim, wall) => [[wall, "M-54 -34L0 -72L54 -34Z"], ["umber", "M-9 -46h18v12h-18Z"], [top, "M-126 14L-96 -34H96L126 14ZM-66 -30L0 -78L66 -30L56 -26L0 -66L-56 -26Z"], ["fold", "M72 14L58 -34H96L126 14ZM0 -78L66 -30L56 -26L0 -66Z" + [-90, -60, -30, 0, 30, 60].map((x) => `M${x - 1.500} 13L${x * 0.82 - 1.200} -33h2.500L${x + 1.500} 13Z`).join("")], [trim, "M-126 12H126V20H-126Z"], ["umber", both(104, 3, 20, 74)]],
  cabin: (top, trim, wall) => [["clay", "M36 -40V-138H68V-40Z"], ["fold", "M54 -40V-138H68V-40Z"], ["dark", "M31 -144H73V-134H31Z"], [wall, "M-86 2L0 -96L86 2Z"], ["fold", "M-60 -20H60V-17H-60ZM-42 -42H42V-39H-42ZM-23 -64H23V-61H-23Z"], [top, "M-114 16L0 -122L114 16L98 20L0 -98L-98 20Z"], ["cast", "M0 -122L114 16L98 20L0 -98Z"]],
  gambrel: (top, trim, wall) => [["rust", both(58, 13, -126, -50)], ["dark", both(58, 17, -131, -122)], [top, "M-108 6L-82 -58L0 -92L82 -58L108 6Z"], ["fold", "M0 -92L82 -58L108 6H0Z"], [wall, "M-84 6L-66 -48L0 -76L66 -48L84 6Z"], [trim, "M-112 4H112V11H-112Z"], ["umber", arch(0, 14, -52, -14)]],
  rod: (top, trim, wall) => [["umber", "M-1.800 -96V-150H1.800V-96Z"], [wall, both(80, 11, -84, -10)], [top, both(80, 14, -89, -81) + "M-108 8L0 -102L108 8Z"], [wall, "M-86 6L0 -84L86 6Z"], ["fold", "M0 -84L86 6H0Z"], [trim, disc(0, -36, 15) + "M-92 2H92V8H-92Z"], ["umber", disc(0, -36, 10)]],
  steeple: (top, trim, wall) => [[wall, box(60, -44, 4) + box(40, -88, -44)], ["fold", "M24 4V-44H60V4ZM16 -44V-88H40V-44Z"], [trim, box(104, -2, 7) + box(66, -49, -42) + box(45, -92, -86)], ["umber", arch(0, 14, -80, -49) + disc(0, -22, 13)], [trim, disc(0, -22, 9)], [top, "M-34 -92L-3 -150H3L34 -92Z"], ["fold", "M0 -92V-150H3L34 -92Z"]],
  tudor: (top, trim, wall) => [["rust", both(0, 9, -132, -40) + "M-26 -40V-120H-14V-40ZM14 -40V-120H26V-40Z"], ["umber", box(13, -138, -130) + "M-29 -126H-11V-118H-29ZM11 -126H29V-118H11Z"], [top, "M-102 6L-48 -90L6 6ZM-6 6L48 -90L102 6Z"], [wall, "M-86 4L-48 -66L-10 4ZM10 4L48 -66L86 4Z"], ["fold", "M-48 -66L-10 4H-48ZM48 -66L86 4H48Z"], [trim, "M-51 4V-60H-45V4ZM45 4V-60H51V4ZM-76 -20H-20V-14H-76ZM20 -20H76V-14H20ZM-100 2H100V8H-100Z"]],
  turrets: (top, trim, wall) => [[wall, box(70, -32, 4) + merlons(46, -32, 4, 14) + both(78, 20, -78, 6)], ["fold", "M84 6V-78H98V6ZM-72 6V-78H-58V6Z"], [trim, both(78, 24, -82, -74) + box(56, -8, -2)], ["umber", arch(-78, 6, -62, -36) + arch(78, 6, -62, -36)], [top, [-78, 78].map((x) => `M${x - 22} -82C${x - 26} -106 ${x - 5} -108 ${x} -138C${x + 5} -108 ${x + 26} -106 ${x + 22} -82Z`).join("")]],
  mansard: (top, trim) => [["clay", both(76, 17, -104, -50)], ["rust", [-86, -76, -66, 66, 76, 86].map((x) => `M${x - 3.500} -103V-118h7V-103Z`).join("")], [top, "M-98 4L-82 -72H82L98 4Z"], ["fold", "M44 4L38 -72H82L98 4Z"], [trim, both(36, 15, -46, -4) + box(86, -76, -69) + box(102, 0, 8)], ["umber", both(36, 9, -40, -8)], [trim, "M-55 -44L-36 -58L-17 -44ZM17 -44L36 -58L55 -44Z"]],
  curved: (top, trim, wall) => [[top, both(74, 10, -76, -10)], [trim, "M-100 6V-22C-78 -22 -80 -50 -58 -52C-50 -54 -44 -58 -44 -68C-44 -96 -22 -112 0 -112C22 -112 44 -96 44 -68C44 -58 50 -54 58 -52C80 -50 78 -22 100 -22V6Z"], [wall, "M-90 8V-14C-68 -16 -70 -42 -52 -44C-42 -46 -35 -54 -35 -66C-35 -88 -18 -103 0 -103C18 -103 35 -88 35 -66C35 -54 42 -46 52 -44C70 -42 68 -16 90 -14V8Z"], ["fold", "M0 8V-103C18 -103 35 -88 35 -66C35 -54 42 -46 52 -44C70 -42 68 -16 90 -14V8Z"], ["umber", disc(0, -62, 13)], [trim, box(100, 2, 9)]],
  cupola: (top, trim) => [[top, "M-104 4L-60 -44H60L104 4Z"], ["fold", "M36 4L26 -44H60L104 4Z"], [trim, box(104, 1, 9) + box(40, -50, -43) + both(26, 4, -94, -50) + box(36, -98, -92)], ["red", "M-12 -62C-9 -66 -9 -84 0 -84C9 -84 9 -66 12 -62Z"], [top, "M-34 -98C-32 -120 -12 -126 0 -136C12 -126 32 -120 34 -98Z"], ["umber", "M-2 -134V-150H2V-134Z"]],
  crested: (top, trim, wall) => [["rust", both(66, 10, -112, -20)], [top, "M-104 6L-52 -100H52L104 6Z"], ["fold", "M34 6L18 -100H52L104 6Z"], [trim, "M-104 4H104V11H-104Z"], ["clay", "M-88 -28H88L84 -36H-84ZM-73 -58H73L69 -66H-69Z"], ["umber", [-48, -32, -16, 0, 16, 32, 48].map((x) => `M${x - 3} -98L${x} -114L${x + 3} -98Z`).join("") + box(54, -103, -98)], [wall, "M-24 4V-34L0 -58L24 -34V4Z"]],
  clock: (top, trim, wall) => [[wall, box(74, -72, 4)], ["fold", "M34 4V-72H74V4Z"], [trim, box(100, 0, 8) + box(80, -77, -69) + disc(0, -36, 27)], ["cream", disc(0, -36, 21)], ["dark", "M-1.800 -36V-52H1.800V-37L12 -31L10 -28L-1.800 -34Z"], [top, "M-78 -77L-2 -150H2L78 -77Z"], ["fold", "M0 -77V-150H2L78 -77Z"], ["rust", both(74, 5, -96, -70)]],
};
