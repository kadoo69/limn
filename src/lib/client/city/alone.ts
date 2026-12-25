import * as THREE from "three";
import { paperGrain } from "../stage/paper";
import { buildInside, type InsideSpec, type Near } from "./inside";
import { clamp, slices, wait } from "./look";

/** One book on a page of its own, without the city round it. */

interface Kept { key: string; canvas: HTMLCanvasElement; near: Near; end: () => void; timer: ReturnType<typeof setTimeout> | null }
let kept: Kept | null = null;

/** Puts the book into the holder. The same book is handed on when the page changes from looking to walking, so it is never built twice. */
export async function standAlone(holder: HTMLElement, spec: InsideSpec, { night, quiet, signal, onLost }: { night: boolean; quiet: boolean; signal: AbortSignal; onLost: () => void }): Promise<Near> {
  if (kept?.key === spec.key) {
    if (kept.timer) clearTimeout(kept.timer);
    kept.timer = null;
    holder.append(kept.canvas);
    kept.near.lamp(night);
    kept.near.dress(spec.rooms);
    return kept.near;
  }
  kept?.end();
  const canvas = document.createElement("canvas");
  holder.append(canvas);
  let gone = false;
  let request = 0;
  const owned: { dispose(): void }[] = [];
  const watch = new ResizeObserver(() => { resize(); wake(); });
  const end = () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(request);
    watch.disconnect();
    removeEventListener("pointermove", point);
    document.removeEventListener("visibilitychange", wake);
    owned.toReversed().forEach((o) => o.dispose());
    canvas.remove();
    if (kept?.canvas === canvas) kept = null;
  };
  signal.addEventListener("abort", () => { if (kept?.canvas !== canvas) end(); }, { once: true });
  const lean = { x: 0, y: 0 };
  let inside: Awaited<ReturnType<typeof buildInside>> | null = null;
  let gl: THREE.WebGLRenderer;
  let [now, goal] = night ? [1, 1] : [0, 0];
  let [last, drawn, slow] = [0, 0, 0];
  const small = window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 600;
  let ratio = Math.min(devicePixelRatio, small ? 1.5 : 2);
  let up = () => {};
  const there = new Promise<void>((done) => { up = done; });

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (width) { if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio); gl.setSize(width, height, false); }
  }
  function wake() { if (!request && !gone && inside && !document.hidden) { last = performance.now(); request = requestAnimationFrame(loop); } }
  function point(e: PointerEvent) {
    if (e.pointerType === "touch" || quiet) return;
    lean.x = (e.clientX / innerWidth) * 2 - 1;
    lean.y = (e.clientY / innerHeight) * 2 - 1;
    wake();
  }
  function loop(time: number) {
    const gap = (time - last) / 1000;
    last = time;
    // A machine that cannot keep up gets fewer pixels, never fewer frames.
    slow = gap > 0.024 && gap < 0.2 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 30 && ratio > 1) { ratio = Math.max(1, ratio - 0.35); slow = 0; resize(); }
    now = Math.abs(goal - now) > 0.002 && !quiet ? now + (goal - now) * Math.min(1, clamp(gap, 0, 0.034) * 5) : goal;
    const moving = inside!.step(clamp(gap, 0, 0.034), now, lean) || now !== goal;
    if (inside!.stands()) up();
    if (performance.now() - drawn > 9) inside!.draw();
    request = moving && !document.hidden ? requestAnimationFrame(loop) : 0;
    canvas.dataset.still = String(!request);
  }

  try {
    const pause = slices(signal, () => gone);
    await pause(true);
    gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: small ? "default" : "high-performance" });
    owned.push(gl);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    await pause(true);
    resize();
    await pause(true);
    const grain = paperGrain();
    owned.push(grain);
    await pause();
    const box = canvas.getBoundingClientRect();
    inside = await buildInside(spec, { gl, grain, night: now, quiet, pause }, box.width / box.height < 0.8);
    owned.push(inside);
    for (const chore of inside.chores.splice(0)) { chore(); await pause(true); }
    canvas.addEventListener("webglcontextlost", () => { if (!gone) { end(); onLost(); } });
    watch.observe(canvas);
    addEventListener("pointermove", point, { passive: true });
    document.addEventListener("visibilitychange", wake);
    let first = true;
    const near: Near = {
      look(stage, shot) {
        inside!.aim(stage, shot);
        if (first) { first = false; inside!.rise(); canvas.dataset.ready = "true"; } else { inside!.draw(); drawn = performance.now(); }
        wake();
      },
      dress(rooms) { inside!.dress(rooms); wake(); },
      touch(room) { inside!.touch(room); wake(); },
      lamp(on) { goal = on ? 1 : 0; wake(); },
      there,
      leave() { const mine = kept; if (mine?.canvas === canvas) mine.timer = setTimeout(end, 400); else end(); },
    };
    kept = { key: spec.key, canvas, near, end, timer: null };
    await wait();
    return near;
  } catch (error) {
    end();
    throw error;
  }
}
