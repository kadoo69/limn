/** How loud a clip is, thirty times a second, so a paper figure can breathe with its own voice. */
export const FRAME_MS = 1000 / 30;

/** Bulbul sends 16-bit WAV. Anything else gives no movement rather than a made-up one. */
export function envelopeOf(source: string): number[] {
  const raw = atob(source.slice(source.indexOf(",") + 1));
  const at16 = (i: number) => raw.charCodeAt(i) | (raw.charCodeAt(i + 1) << 8);
  const at32 = (i: number) => at16(i) + at16(i + 2) * 65536;
  if (raw.slice(0, 4) !== "RIFF") return [];
  let [rate, channels, i] = [0, 1, 12];
  while (i + 8 < raw.length) {
    const [name, size] = [raw.slice(i, i + 4), at32(i + 4)];
    if (name === "fmt ") {
      if (at16(i + 22) !== 16) return [];
      [channels, rate] = [at16(i + 10), at32(i + 12)];
    }
    if (name === "data" && rate > 0) return loudness(raw, i + 8, Math.min(raw.length, i + 8 + size), Math.round((rate * FRAME_MS) / 1000) * channels);
    i += 8 + size + (size % 2);
  }
  return [];
}

function loudness(raw: string, from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let i = from; i + step * 2 <= to; i += step * 2) {
    let [sum, count] = [0, 0];
    // One sample in four is plenty for a shape this slow.
    for (let k = 0; k < step; k += 4) {
      const value = raw.charCodeAt(i + k * 2) | (raw.charCodeAt(i + k * 2 + 1) << 8);
      sum += (value > 32767 ? value - 65536 : value) ** 2;
      count++;
    }
    out.push(Math.sqrt(sum / count) / 32768);
  }
  const top = Math.max(0.02, ...out);
  return out.map((v) => Math.min(1, v / top));
}
