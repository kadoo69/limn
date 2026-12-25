// Draws the city for the first screen of Home from the real paper city, once for each light, on nothing. Run it again whenever the city has changed:
//   PLAYWRIGHT=/path/to/playwright-core/index.mjs node scripts/home-city.mjs [folder for the raw pictures]
// It writes src/components/home/art/city-*.webp and city.json, where every book has its building. It never opens a window.
import { build } from "esbuild";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ART = join(ROOT, "src/components/home/art/");
const raw = process.argv[2] ?? join(tmpdir(), "home-city");
mkdirSync(raw, { recursive: true });

const [WIDE, HIGH, SHARP] = [1440, 1000, 3];
/** The widest one is for screens with two or more dots to a pixel. */
const WIDTHS = [1000, 1800, 2600];
/** How far the evening has come: 0 is day, 1 is night. The windows are brighter than the sky says, or nobody would see that they are lit. */
const DUSK = { sky: 0.6, windows: 0.96, lamps: 0.85 };
/** Somebody is at home here and there. The house of the book that answers first is dark, so that its window can be seen to light. */
const DARK = "seneca-shortness-of-life";
const home = (room) => (room * 7) % 11 < 2;

const ENTRY = `
import { createCity } from "@/lib/client/city/city";
import { Vector3, seen } from "three";
window.bake = async (books, w, h, DUSK) => {
  const draw = async (light) => {
    const night = DUSK.sky;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:" + w + "px;height:" + h + "px;display:block";
    document.body.append(canvas);
    let boxes = [];
    const stop = new AbortController();
    const city = await createCity(canvas, { books: books.map((b) => ({ ...b, light: b[light] })), title: "", print: [], night, quiet: true, head: 0, foot: 10, onPlace(b) { boxes = b; }, onMove() {}, signal: stop.signal });
    city.open();
    await new Promise((r) => setTimeout(r, 1500));
    const { gl, scene, camera } = seen;
    scene.background = null;
    // Everything in the sky stands outside the haze. The city keeps to itself here, and Home draws the sky.
    const sky = [];
    scene.traverse((o) => { const m = o.material; if (m && !m.isShaderMaterial && m.fog === false || o.geometry?.getAttribute?.("aBird")) sky.push(o); });
    const clouds = sky.filter((o) => o.material.isMeshStandardMaterial);
    const show = (some) => scene.traverse((o) => { if (o.isMesh || o.isPoints) o.visible = some(o); });
    const snap = () => { gl.setClearColor(0, 0); gl.render(scene, camera); return canvas.toDataURL("image/png"); };
    scene.traverse((o) => { const u = o.material?.uniforms; if (u?.uNight) u.uNight.value = DUSK.windows; if (o.isPointLight) o.intensity *= DUSK.lamps / night; });
    show((o) => !sky.includes(o));
    const picture = snap();
    // Where the middle of every window is. A window knows its book, and lights later than those of the ideas before it.
    const windows = books.map(() => []);
    scene.traverse((o) => {
      const [own, at, place] = ["aBook", "aAt", "position"].map((k) => o.geometry?.getAttribute(k));
      if (!own || own.getX(0) < 0 || o.material.transparent) return;
      const all = [];
      for (let i = 0; i < own.count; i += 6) {
        const middle = new Vector3().fromBufferAttribute(place, i).add(new Vector3().fromBufferAttribute(place, i + 2)).multiplyScalar(0.5).applyMatrix4(o.matrixWorld).project(camera);
        all.push({ when: at.getX(i), x: ((middle.x + 1) / 2) * w, y: ((1 - middle.y) / 2) * h });
      }
      windows[own.getX(0)] = all.sort((a, b) => a.when - b.when);
    });
    show((o) => clouds.includes(o));
    const air = snap();
    stop.abort();
    canvas.remove();
    return { picture, air, boxes, windows };
  };
  const dusk = await draw("few");
  const lit = await draw("all");
  return { dusk: dusk.picture, clouds: dusk.air, lit: lit.picture, boxes: dusk.boxes, windows: dusk.windows };
};`;
/** three, with the last scene it drew kept where the script can reach it. */
const THREE = `export * from "three-itself"; import { WebGLRenderer as Own } from "three-itself";
export const seen = {};
export class WebGLRenderer extends Own { constructor(o) { super({ ...o, preserveDrawingBuffer: true }); const draw = this.render; this.render = (scene, camera) => { if (camera.isPerspectiveCamera) Object.assign(seen, { gl: this, scene, camera }); draw.call(this, scene, camera); }; } }`;

const { outputFiles } = await build({
  stdin: { contents: ENTRY, resolveDir: ROOT, loader: "ts" }, bundle: true, write: false, format: "iife", absWorkingDir: ROOT, tsconfig: join(ROOT, "tsconfig.json"), logLevel: "error",
  plugins: [{ name: "home-city", setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: "three", namespace: "seen" }));
    b.onResolve({ filter: /^three-itself$/ }, () => ({ path: join(ROOT, "node_modules/three/build/three.module.js") }));
    b.onLoad({ filter: /.*/, namespace: "seen" }, () => ({ contents: THREE, resolveDir: ROOT, loader: "js" }));
    // The city knows day and night. The evening between them is only for this picture.
    b.onLoad({ filter: /client\/city\/city\.ts$/ }, ({ path }) => {
      const text = readFileSync(path, "utf8");
      const own = "let night = setup.night ? 1 : 0;";
      if (!text.includes(own)) throw new Error("city.ts sets the night another way now. Look for " + own);
      // The page never asks for more than two dots to a pixel. This picture does.
      const dots = "Math.min(devicePixelRatio, 2)";
      if (!text.includes(dots)) throw new Error("city.ts sets its sharpness another way now. Look for " + dots);
      return { contents: text.replace(own, "let night = Number(setup.night);").replaceAll(dots, "devicePixelRatio"), loader: "ts" };
    });
  } }],
});

const books = readdirSync(join(ROOT, "data/samples")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(ROOT, "data/samples", f), "utf8"))).filter((b) => b.id && b.topics)
  .map((b) => { const ids = b.topics.flatMap((t) => t.nodeIds); return { bookId: b.id, ids, rooms: b.topics.map((t) => t.nodeIds.length), all: ids.map(() => 1), few: ids.map((_, i) => (b.id !== DARK && home(i + b.id.length) ? 1 : 0)) }; });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
let drawn;
try {
  const page = await browser.newPage({ viewport: { width: WIDE, height: HIGH }, deviceScaleFactor: SHARP });
  page.on("pageerror", (e) => console.log("ERR", e.message));
  await page.setContent("<body style='margin:0;--book:Georgia,serif'></body>");
  await page.addScriptTag({ content: outputFiles[0].text });
  drawn = await page.evaluate(([b, w, h, d]) => window.bake(b, w, h, d), [books, WIDE, HIGH, DUSK]);
} finally {
  await browser.close();
}

const png = Object.fromEntries(["dusk", "lit", "clouds"].map((k) => [k, Buffer.from(drawn[k].split(",")[1], "base64")]));
for (const [k, data] of Object.entries(png)) writeFileSync(join(raw, k + ".png"), data);
// All of them are cut to the same edges, so that one lies exactly on the other.
const { info } = await sharp(png.dusk).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
const box = { left: -info.trimOffsetLeft, top: -info.trimOffsetTop, width: info.width, height: info.height };
for (const k of ["dusk", "lit"]) for (const wide of WIDTHS) {
  const out = await sharp(png[k]).extract(box).resize(wide, null, { kernel: "lanczos3" }).linear([1.07, 1.07, 1.07, 1], [-11, -11, -11, 0]).sharpen({ sigma: 0.8, m1: 0.5, m2: 1.4 }).webp({ quality: wide > 1800 ? 76 : 82, alphaQuality: 88, effort: 6 }).toFile(ART + "city-" + k + "-" + wide + ".webp");
  console.log(k, out.width, out.height, Math.round(out.size / 1024) + " KB");
}
// The clouds are paper in the last sun, a little lighter than over the palace. Hero.module.css cuts the four of them out of this one picture.
const air = await sharp(png.clouds).trim({ threshold: 1 }).resize(1400).recomb([[1.36, 0, 0], [0, 1.33, 0], [0, 0, 1.12]]).webp({ quality: 74, effort: 6 }).toFile(ART + "clouds.webp");
console.log("clouds", air.width, air.height, Math.round(air.size / 1024) + " KB");
const share = (v) => Math.round(v * 1e4) / 1e4;
const across = (x) => share((x * SHARP - box.left) / box.width);
const down = (y) => share((y * SHARP - box.top) / box.height);
const places = Object.fromEntries(books.map(({ bookId, ids }, i) => {
  const [b, windows] = [drawn.boxes[i], drawn.windows[i]];
  if (windows.length !== ids.length) throw new Error(bookId + " has " + windows.length + " windows for " + ids.length + " ideas.");
  return [bookId, { box: [across(b.left), down(b.top), share((b.width * SHARP) / box.width), share((b.height * SHARP) / box.height)], windows: Object.fromEntries(windows.map((one, k) => [ids[k], [across(one.x), down(one.y)]])) }];
}));
writeFileSync(ART + "city.json", JSON.stringify(places) + "\n");
console.log(places[DARK]);