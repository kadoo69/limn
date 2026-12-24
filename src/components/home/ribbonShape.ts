/** One point of the ribbon: where its middle is, how wide it is there, and how flat it lies. 1 hangs in the air, less lies on the ground and is seen from the side. */
export type Turn = [x: number, y: number, wide: number, flat: number];

const STEPS = 9;
const between = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3);

/** The two edges of a ribbon that runs through these points. across: how far from the middle, 1 is the edge itself. */
function edges(turns: Turn[]) {
  const middle: Turn[] = [];
  turns.slice(0, -1).forEach((_, i) => {
    const [a, b, c, d] = [turns[i - 1] ?? turns[i], turns[i], turns[i + 1], turns[i + 2] ?? turns[i + 1]];
    for (let k = 0; k < STEPS; k++) middle.push([0, 1, 2, 3].map((n) => between(a[n], b[n], c[n], d[n], k / STEPS)) as Turn);
  });
  middle.push(turns[turns.length - 1]);
  return (across: number) => middle.map(([x, y, wide, flat], i) => {
    const [from, to] = [middle[i - 1] ?? middle[i], middle[i + 1] ?? middle[i]];
    // Turned a quarter on the ground, and then seen from the side.
    const [run, rise] = [to[0] - from[0], (to[1] - from[1]) / flat];
    const long = Math.hypot(run, rise) || 1;
    const off = (wide / 2) * across;
    return `${(x - (rise / long) * off).toFixed(1)} ${(y + (run / long) * off * flat).toFixed(1)}`;
  });
}

export function ribbonOf(turns: Turn[]) {
  const at = edges(turns);
  return { shape: `M${at(-1).join("L")}L${at(1).reverse().join("L")}Z`, stitches: `M${at(-0.72).join("L")}M${at(0.72).join("L")}` };
}
