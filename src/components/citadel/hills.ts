/** A long strip of land cut by hand: low waves laid over each other. waves: how many of each there are along the whole strip. */
export function hills(w: number, h: number, middle: number, swell: number, waves: number[]): string {
  const y = (x: number) => middle + waves.reduce((sum, count, i) => sum + (swell / 2 ** i) * Math.sin((x / w) * Math.PI * 2 * count + i * 1.7), 0) / 1.75;
  const step = w / 300;
  return `M0 ${h}${Array.from({ length: 301 }, (_, i) => `L${Math.round(i * step)} ${y(i * step).toFixed(1)}`).join("")}V${h}Z`;
}
