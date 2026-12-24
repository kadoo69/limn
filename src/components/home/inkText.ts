/** Text as it stands on the page, copied out for the shader: the letters, and for every point how far the nearest letter is. */
export interface Written {
  /** The area covered, in CSS pixels from the canvas's own corner. */
  x: number; y: number; width: number; height: number;
  letters: HTMLCanvasElement;
  /** Two numbers for each CSS pixel: distance to the nearest ink, and how far along the reading that place is. */
  field: Float32Array;
  lines: { x: number; y: number; width: number; from: number; to: number }[];
  /** Size of the letters, so a small line bleeds less than a large one. */
  size: number;
}

/** Room around the words for ink to run into. */
const ROOM = 72;
const FAR = 1e9;

interface Piece { text: string; rect: DOMRect; style: CSSStyleDeclaration }

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Every run of letters that sits on one line. A word broken over two lines comes back as two pieces. */
function pieces(root: HTMLElement): Piece[] {
  const found: Piece[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const style = getComputedStyle(node.parentElement!);
    for (const word of node.nodeValue!.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const rects = range.getClientRects();
      if (rects.length < 2) {
        if (rects[0]) found.push({ text: word[0], rect: rects[0], style });
        continue;
      }
      let run: Piece | null = null;
      for (const { segment, index } of graphemes.segment(word[0])) {
        range.setStart(node, word.index + index);
        range.setEnd(node, word.index + index + segment.length);
        const rect = range.getBoundingClientRect();
        if (run && Math.abs(run.rect.top - rect.top) < 2) run.text += segment;
        else found.push((run = { text: segment, rect, style }));
      }
    }
  }
  return found;
}

function linesOf(words: Piece[], left: number, top: number): Written["lines"] {
  const lines: { x: number; end: number; y: number }[] = [];
  for (const { rect } of words) {
    const y = rect.top + rect.height / 2 - top;
    const last = lines.at(-1);
    if (last && Math.abs(last.y - y) < rect.height / 2) last.end = Math.max(last.end, rect.right - left);
    else lines.push({ x: rect.left - left, end: rect.right - left, y });
  }
  const whole = lines.reduce((sum, l) => sum + l.end - l.x, 0) || 1;
  let read = 0;
  return lines.map(({ x, end, y }) => {
    const from = read / whole;
    read += end - x;
    return { x, y, width: end - x, from, to: read / whole };
  });
}

/** One pass of the exact distance transform by Felzenszwalb and Huttenlocher, over squared distances. */
function nearest(f: Float32Array, n: number, out: Float32Array, hull: Int32Array, edges: Float32Array) {
  let k = 0;
  hull[0] = 0;
  edges[0] = -FAR;
  edges[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - f[hull[k]] - hull[k] * hull[k]) / (2 * (q - hull[k]));
    while (s <= edges[k]) {
      k--;
      s = (f[q] + q * q - f[hull[k]] - hull[k] * hull[k]) / (2 * (q - hull[k]));
    }
    hull[++k] = q;
    edges[k] = s;
    edges[k + 1] = FAR;
  }
  for (let q = 0, at = 0; q < n; q++) {
    while (edges[at + 1] < q) at++;
    out[q] = (q - hull[at]) ** 2 + f[hull[at]];
  }
}

function distances(alpha: Uint8ClampedArray, w: number, h: number): Float32Array {
  const grid = new Float32Array(w * h);
  for (let i = 0; i < grid.length; i++) grid[i] = alpha[i * 4 + 3] > 90 ? 0 : FAR;
  const n = Math.max(w, h);
  const [f, out, hull, edges] = [new Float32Array(n), new Float32Array(n), new Int32Array(n), new Float32Array(n + 1)];
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    nearest(f, h, out, hull, edges);
    for (let y = 0; y < h; y++) grid[y * w + x] = out[y];
  }
  for (let y = 0; y < h; y++) {
    f.set(grid.subarray(y * w, (y + 1) * w));
    nearest(f, w, out, hull, edges);
    for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(out[x]);
  }
  return grid;
}

/** Draws the element's own words where the browser laid them out. Null when there is nothing to draw. */
export function copyText(root: HTMLElement, canvas: HTMLElement, scale: number): Written | null {
  const words = pieces(root);
  if (words.length === 0) return null;
  const page = canvas.getBoundingClientRect();
  const left = Math.min(...words.map((w) => w.rect.left)) - ROOM;
  const top = Math.min(...words.map((w) => w.rect.top)) - ROOM;
  const width = Math.ceil(Math.max(...words.map((w) => w.rect.right)) + ROOM - left);
  const height = Math.ceil(Math.max(...words.map((w) => w.rect.bottom)) + ROOM - top);

  const draw = (by: number) => {
    const sheet = document.createElement("canvas");
    sheet.width = Math.ceil(width * by);
    sheet.height = Math.ceil(height * by);
    const pen = sheet.getContext("2d", { willReadFrequently: by === 1 })!;
    pen.scale(by, by);
    pen.textBaseline = "alphabetic";
    for (const { text, rect, style } of words) {
      pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      pen.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
      pen.fillText(text, rect.left - left, rect.top - top + pen.measureText(text).fontBoundingBoxAscent);
    }
    return { sheet, pen };
  };

  const small = draw(1);
  const distance = distances(small.pen.getImageData(0, 0, width, height).data, width, height);
  const lines = linesOf(words, left, top);
  const field = new Float32Array(width * height * 2);
  for (let y = 0, at = 0; y < height; y++) {
    while (at < lines.length - 1 && y > (lines[at].y + lines[at + 1].y) / 2) at++;
    const line = lines[at];
    for (let x = 0; x < width; x++) {
      const along = Math.min(1, Math.max(0, (x - line.x) / line.width));
      field[(y * width + x) * 2] = distance[y * width + x];
      field[(y * width + x) * 2 + 1] = line.from + (line.to - line.from) * along;
    }
  }
  return { x: left - page.left, y: top - page.top, width, height, letters: draw(scale).sheet, field, lines, size: parseFloat(words[0].style.fontSize) };
}
