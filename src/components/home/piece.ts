export const percent = (v: number) => `${(v * 100).toFixed(2)}%`;

/** One piece of a lit picture, laid exactly over the same piece of the dark one. */
export const piece = (left: number, top: number, width: number, height: number) => ({
  left: percent(left), top: percent(top), width: percent(width), height: percent(height),
  backgroundSize: `${percent(1 / width)} ${percent(1 / height)}`, backgroundPosition: `${percent(left / (1 - width))} ${percent(top / (1 - height))}`,
});
