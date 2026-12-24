/** The papers. Their colours live in the stylesheet, so the same building has a day and a night. "fold" and "cast" are shade laid over whatever is under it. */
export type Tone = "cream" | "sand" | "straw" | "clay" | "rust" | "umber" | "dark" | "red" | "fold" | "cast";
export const ink = (tone: Tone) => `var(--c-${tone})`;

/** One sheet of paper: its colour and the shape it was cut to. */
export type Cut = readonly [tone: Tone, d: string];
export const n = (v: number) => String(Math.round(v * 10) / 10);
