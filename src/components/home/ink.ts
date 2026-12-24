import { FRAGMENT, VERTEX } from "./inkShader";
import { copyText, type Written } from "./inkText";

const SINK_MS = 980;
/** By here the words are out of the page's surface, and an answer may start to rise. */
const SUNK_MS = 780;
const RELEASE_MS = 320;
const RISE_MIN_MS = 1_000;
const RISE_MAX_MS = 1_900;
const RETURN_MS = 620;
const HANDOVER_MS = 160;
const FADE_MS = 320;
const MOST_PIXELS = 2.6e6;

const UNIFORMS = ["place", "page", "letters", "field", "size", "time", "rising", "left", "light", "ink", "wash", "pen", "glow"] as const;
type Uniform = (typeof UNIFORMS)[number];

interface Layer {
  text: Written;
  letters: WebGLTexture;
  field: WebGLTexture;
  rising: boolean;
  lit: boolean;
  start: number;
  ms: number;
  /** When it started to fade, once it has. */
  going: { at: number; ms: number } | null;
}

export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The page's ink. It draws pictures of real text, and hides the text only while its picture is moving. */
export class Ink {
  private gl: WebGL2RenderingContext | null = null;
  private at: Record<Uniform, WebGLUniformLocation | null> | null = null;
  private colours: Partial<Record<Uniform, [number, number, number]>> = {};
  private layers: Layer[] = [];
  private frame = 0;
  private ended = false;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  /** Builds the shader ahead of time, so the first word to sink does not wait for it. */
  warm() {
    if (!still()) this.ready();
  }

  /** The words soak into the paper. Resolves when the page is clear enough to answer. */
  async sink(words: HTMLElement) {
    const layer = await this.lay(words, { rising: false, lit: false, ms: SINK_MS });
    if (layer) await after(SUNK_MS);
    else await this.fade(words, 1, 0);
    words.dataset.inked = "";
  }

  /** The last trace of what was written leaves the page. */
  release() {
    for (const layer of this.layers) layer.going ??= { at: performance.now(), ms: RELEASE_MS };
  }

  /** The words come back up as they were, because nothing answered them. */
  async surface(words: HTMLElement) {
    this.release();
    await this.rise(words, { lit: false, ms: RETURN_MS });
  }

  /** Print comes up through the paper in the order it is read, with the light just ahead of it. */
  async rise(words: HTMLElement, how?: { lit: boolean; ms: number }) {
    this.release();
    const ms = how?.ms ?? Math.min(RISE_MAX_MS, Math.max(RISE_MIN_MS, 700 + words.textContent.length * 5));
    const layer = await this.lay(words, { rising: true, lit: how?.lit ?? true, ms });
    if (!layer) {
      delete words.dataset.inked;
      return this.fade(words, 0, 1);
    }
    await after(ms);
    delete words.dataset.inked;
    layer.going = { at: performance.now(), ms: HANDOVER_MS };
  }

  stop() {
    this.ended = true;
    cancelAnimationFrame(this.frame);
    this.layers.forEach((layer) => this.drop(layer));
    this.layers = [];
  }

  private async fade(words: HTMLElement, from: number, to: number) {
    await words.animate({ opacity: [from, to] }, { duration: FADE_MS, easing: "ease-out" }).finished.catch(() => {});
  }

  /** Starts a picture of the words exactly over them. Null when this browser or this reader wants none. */
  private async lay(words: HTMLElement, how: Pick<Layer, "rising" | "lit" | "ms">): Promise<Layer | null> {
    if (still() || !this.ready()) return null;
    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(words);
    await document.fonts.load(`${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`, words.textContent).catch(() => {});
    const gl = this.gl;
    if (!gl || this.ended) return null;
    const box = this.canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MOST_PIXELS / (box.width * box.height)));
    const text = copyText(words, this.canvas, scale);
    if (!text) return null;
    const [w, h] = [Math.round(box.width * scale), Math.round(box.height * scale)];
    if (this.canvas.width !== w || this.canvas.height !== h) [this.canvas.width, this.canvas.height] = [w, h];

    const letters = this.texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, text.letters);
    gl.generateMipmap(gl.TEXTURE_2D);
    const field = this.texture(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, text.width, text.height, 0, gl.RG, gl.FLOAT, text.field);

    const layer: Layer = { text, letters, field, ...how, start: performance.now(), going: null };
    this.layers.push(layer);
    this.draw(layer.start);
    words.dataset.inked = "";
    return layer;
  }

  private texture(shrink: number): WebGLTexture {
    const gl = this.gl!;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, shrink);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private drop({ letters, field }: Layer) {
    this.gl?.deleteTexture(letters);
    this.gl?.deleteTexture(field);
  }

  private ready(): boolean {
    if (this.at) return !this.gl!.isContextLost();
    const gl = (this.gl = this.canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false }));
    if (!gl) return false;
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<Uniform, WebGLUniformLocation | null>;
    const style = getComputedStyle(this.canvas);
    const names = { ink: "--ink", wash: "--wash", pen: "--pen", glow: "--glow-core" };
    for (const [uniform, name] of Object.entries(names)) {
      const hex = parseInt(style.getPropertyValue(name).trim().slice(1), 16);
      this.colours[uniform as Uniform] = [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    }
    return true;
  }

  private draw = (now: number) => {
    const { gl, at, canvas } = this;
    if (!gl || !at || this.ended) return;
    cancelAnimationFrame(this.frame);
    this.layers = this.layers.filter((layer) => {
      const gone = layer.going && now - layer.going.at >= layer.going.ms;
      if (gone) this.drop(layer);
      return !gone;
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.page, canvas.clientWidth, canvas.clientHeight);
    gl.uniform1i(at.letters, 0);
    gl.uniform1i(at.field, 1);
    for (const [name, colour] of Object.entries(this.colours)) gl.uniform3fv(at[name as Uniform], colour);
    for (const layer of this.layers) {
      const { text, going } = layer;
      const time = Math.min(1, Math.max(0, (now - layer.start) / layer.ms));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, layer.letters);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, layer.field);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform4f(at.place, text.x, text.y, text.width, text.height);
      gl.uniform1f(at.size, text.size);
      gl.uniform1f(at.time, time);
      gl.uniform1f(at.rising, layer.rising ? 1 : 0);
      gl.uniform1f(at.left, going ? 1 - (now - going.at) / going.ms : 1);
      gl.uniform3f(at.light, ...lightAt(layer, time));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (this.layers.length > 0) this.frame = requestAnimationFrame(this.draw);
  };
}

/** Where the light is on its way along the lines, which is where the ink is just coming up. It dims at the end of one and brightens into the next. */
function lightAt({ text, lit }: Layer, time: number): [number, number, number] {
  const read = time * 1.28 - 0.07;
  const line = text.lines.find((l) => read <= l.to);
  if (!lit || !line || read < 0) return [0, 0, 0];
  const along = Math.max(0, (read - line.from) / (line.to - line.from));
  const edge = Math.min(along, 1 - along) * line.width;
  return [text.x + line.x + along * line.width, text.y + line.y, Math.min(1, edge / 60)];
}
