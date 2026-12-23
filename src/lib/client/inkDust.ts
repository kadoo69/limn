const TOTAL_MS = 1_600;
const LIFE_MS = 900;
const MAX_GRAINS = 6_000;

interface Word { box: DOMRect; leaves: number; gone: boolean }
interface Grain { x: number; y: number; dx: number; dy: number; leaves: number; size: number }

/**
 * Closing the book: the words on screen lift off as fine ink dust. The page underneath can change
 * at once, because the words are copied to a canvas first. Any touch or key ends it early.
 */
export function liftInk(root: HTMLElement): Promise<void> {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const words = reduced ? [] : visibleWords(root);
  if (words.length === 0) return Promise.resolve();

  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context?.scale(scale, scale);
    return { canvas, context };
  };
  const text = make();
  const stage = make();
  if (!text.context || !stage.context) return Promise.resolve();
  const still = text.context;
  const live = stage.context;

  const { color } = getComputedStyle(root);
  for (const { box, text: letters, style } of words) {
    still.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    still.fillStyle = style.color;
    still.fillText(letters, box.left, box.top + still.measureText(letters).fontBoundingBoxAscent);
  }

  const top = Math.min(...words.map((w) => w.box.top));
  const bottom = Math.max(...words.map((w) => w.box.bottom));
  const left = Math.min(...words.map((w) => w.box.left));
  const right = Math.max(...words.map((w) => w.box.right));
  const spread = TOTAL_MS - LIFE_MS;
  const leaving: Word[] = words.map(({ box }) => {
    const down = (box.top - top) / Math.max(1, bottom - top);
    const across = (box.left - left) / Math.max(1, right - left);
    return { box, gone: false, leaves: spread * (0.65 * down + 0.25 * across + 0.1 * Math.random()) };
  });
  const grains = grainsOf(still, leaving, scale);

  stage.canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:34";
  stage.canvas.setAttribute("aria-hidden", "true");
  document.body.append(stage.canvas);

  return new Promise((resolve) => {
    const ending = new AbortController();
    const startedAt = performance.now();
    let frame = 0;
    const finish = () => {
      ending.abort();
      cancelAnimationFrame(frame);
      stage.canvas.style.transition = "opacity 180ms";
      stage.canvas.style.opacity = "0";
      setTimeout(() => stage.canvas.remove(), 200);
      resolve();
    };
    for (const kind of ["pointerdown", "wheel", "keydown", "resize"]) {
      window.addEventListener(kind, finish, { signal: ending.signal, passive: true });
    }
    const draw = () => {
      const now = performance.now() - startedAt;
      if (now >= TOTAL_MS) return finish();
      for (const word of leaving) {
        if (word.gone || now < word.leaves) continue;
        word.gone = true;
        still.clearRect(word.box.left - 1, word.box.top - 1, word.box.width + 2, word.box.height + 2);
      }
      live.clearRect(0, 0, width, height);
      live.drawImage(text.canvas, 0, 0, width, height);
      live.fillStyle = color;
      for (const grain of grains) {
        const age = (now - grain.leaves) / LIFE_MS;
        if (age < 0 || age >= 1) continue;
        const eased = age * age * (3 - 2 * age);
        live.globalAlpha = (1 - eased) * 0.85;
        const size = grain.size * (1 - 0.5 * age);
        live.fillRect(grain.x + grain.dx * eased, grain.y + grain.dy * eased, size, size);
      }
      live.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    draw();
  });
}

function visibleWords(root: HTMLElement): { box: DOMRect; text: string; style: CSSStyleDeclaration }[] {
  const words: { box: DOMRect; text: string; style: CSSStyleDeclaration }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    const around = parent?.getBoundingClientRect();
    if (!parent || !around || around.bottom < 0 || around.top > window.innerHeight) continue;
    const style = getComputedStyle(parent);
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const box = range.getBoundingClientRect();
      if (box.width > 0 && box.bottom > 0 && box.top < window.innerHeight) words.push({ box, text: match[0], style });
    }
  }
  return words;
}

/** Grains start exactly where there is ink, so the first frame still reads as the text. */
function grainsOf(context: CanvasRenderingContext2D, words: Word[], scale: number): Grain[] {
  const { width, height } = context.canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const inked: Grain[] = [];
  const step = Math.max(2, Math.round(1.6 * scale));
  for (const { box, leaves } of words) {
    const x0 = Math.max(0, Math.floor(box.left * scale));
    const y0 = Math.max(0, Math.floor(box.top * scale));
    const x1 = Math.min(width, Math.ceil(box.right * scale));
    const y1 = Math.min(height, Math.ceil(box.bottom * scale));
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        if (data[(y * width + x) * 4 + 3] < 110) continue;
        inked.push({
          x: x / scale,
          y: y / scale,
          dx: 14 + Math.random() * 90,
          dy: -(18 + Math.random() * 80),
          leaves: leaves + Math.random() * 120,
          size: 0.9 + Math.random() * 0.9,
        });
      }
    }
  }
  const keep = Math.min(1, MAX_GRAINS / Math.max(1, inked.length));
  return keep === 1 ? inked : inked.filter(() => Math.random() < keep);
}
