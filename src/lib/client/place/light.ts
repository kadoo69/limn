/** The papers a scene is cut from. lamp is a window with somebody behind it. */
export type Ink = "cream" | "sand" | "straw" | "clay" | "rust" | "umber" | "dark" | "red" | "lamp" | "cloud";

/** First light, full day, evening. By lamplight: nightfall, deep night, and the hour before dawn. */
export const LIGHTS = [0, 1, 2] as const;
export type Light = (typeof LIGHTS)[number];

export interface Air {
  /** From the top of the window to the horizon. */
  sky: [string, string, string];
  /** What far things fade into, and how much. */
  haze: string;
  thick: number;
  /** What near things sink into, and how much. */
  deep: string;
  sunk: number;
  /** The sun or the moon, and the light it throws on the papers. */
  disc: string;
  shine: string;
  bright: number;
  /** The shadow one sheet throws on the next. */
  shadow: string;
  inks: Record<Ink, string>;
}

const PAPER: Record<Ink, string> = { cream: "#fdf6ea", sand: "#ecd9bf", straw: "#dfbf9c", clay: "#d39d7a", rust: "#b5603c", umber: "#7a3f28", dark: "#2e1a14", red: "#cf4419", lamp: "#fff3df", cloud: "#fffaf1" };
const NIGHT: Record<Ink, string> = { cream: "#d9b28a", sand: "#8a6249", straw: "#96694f", clay: "#976044", rust: "#7c4531", umber: "#54301f", dark: "#22130d", red: "#ea6636", lamp: "#ffd2a2", cloud: "#76543d" };

const DAY: Air[] = [
  { sky: ["#f2dfcc", "#f8e4d0", "#fef3e4"], haze: "#fbe7d6", thick: 0.62, deep: "#6d3d2b", sunk: 0.3, disc: "#fffaf0", shine: "255,240,220", bright: 0.42, shadow: "110,58,30", inks: { ...PAPER, clay: "#d9a68a", rust: "#c27757", umber: "#8a4e36", dark: "#4a2a20" } },
  { sky: ["#eedfc8", "#f5ead7", "#fcf5e8"], haze: "#f7ecda", thick: 0.5, deep: "#5c3324", sunk: 0.3, disc: "#fffaf0", shine: "255,247,230", bright: 0.32, shadow: "86,48,24", inks: { ...PAPER, rust: "#bd6c48", umber: "#8a4c33", dark: "#432519" } },
  { sky: ["#dba27d", "#ecbd95", "#fbe0bd"], haze: "#efbd94", thick: 0.56, deep: "#24110b", sunk: 0.72, disc: "#d44a1e", shine: "255,214,164", bright: 0.44, shadow: "66,26,12", inks: { ...PAPER, cream: "#fdebd2", sand: "#e9bf9b", straw: "#dca680", clay: "#c57e58", rust: "#a04c2e", umber: "#64301f", dark: "#2a1610", lamp: "#ffe6bd", cloud: "#f9d5b0" } },
];
const DARK: Air[] = [
  { sky: ["#38271d", "#5a3f2d", "#97633f"], haze: "#7d543a", thick: 0.5, deep: "#140b07", sunk: 0.66, disc: "#f0d3ae", shine: "255,200,150", bright: 0.2, shadow: "8,3,1", inks: NIGHT },
  { sky: ["#2a1e17", "#463125", "#785239"], haze: "#694734", thick: 0.52, deep: "#120a06", sunk: 0.7, disc: "#f3dcbd", shine: "250,220,186", bright: 0.2, shadow: "6,2,1", inks: { ...NIGHT, sand: "#7b5a45", straw: "#845f49", clay: "#82543f", rust: "#6a3c2c", umber: "#4a2a1d", cloud: "#5a4130" } },
  { sky: ["#48301f", "#7e5238", "#cb8a58"], haze: "#a46a47", thick: 0.54, deep: "#170c07", sunk: 0.72, disc: "#e4703a", shine: "255,190,132", bright: 0.28, shadow: "10,4,1", inks: { ...NIGHT, clay: "#a5664a", rust: "#87472f", cloud: "#a87350" } },
];

export const airOf = (light: Light, lamp: boolean): Air => (lamp ? DARK : DAY)[light];

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => {
  const to = parse(b);
  return `#${parse(a).map((v, i) => Math.round(v + (to[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, "0")).join("")}`;
};

/** The colour of a paper at a distance: pale in the far air, dark close to the eye. A lit window and the one red thing keep more of their own. */
export function toneOf(ink: Ink, near: number, air: Air, mist = 0): string {
  const own = ink === "lamp" ? 0.25 : ink === "red" ? 0.4 : 1;
  const far = mix(air.inks[ink], air.haze, (air.thick + mist) * own * Math.max(0, 1 - near * 1.15) ** 1.25);
  return mix(far, air.deep, air.sunk * own * Math.max(0, (near - 0.45) / 0.55) ** 1.3);
}
