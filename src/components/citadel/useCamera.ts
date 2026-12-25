import { animate } from "motion/react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { between, crossing, shotOf, transformOf, type Shot, type Stage } from "./camera";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Moves the eye over the drawing. The camera is one layer, moved by transform alone, and drawn sharp again when it comes to rest. */
export function useCamera(camera: RefObject<HTMLDivElement | null>, view: RefObject<HTMLDivElement | null>, width: number, target: { x: number; y: number } | null, gate: boolean, seen?: (stage: Stage, shot: Shot) => void) {
  const now = useRef<Shot | null>(null);
  const watch = useRef(seen);
  useLayoutEffect(() => { watch.current = seen; });
  const [x, y] = [target?.x ?? null, target?.y ?? null];

  useLayoutEffect(() => {
    const [eye, drawing] = [camera.current, view.current];
    if (!eye || !drawing) return;
    // Read as styles, because the box itself is moved by the camera, and offsets are rounded to whole pixels that a close view would magnify.
    const measure = (): Stage => {
      const [box, inner] = [getComputedStyle(eye), getComputedStyle(drawing)];
      const [w, h, wide, tall] = [box.width, box.height, inner.width, inner.height].map(parseFloat);
      return { w, h, left: (w - wide) / 2, top: (h + parseFloat(box.paddingTop) - parseFloat(box.paddingBottom) - tall) / 2, unit: wide / width };
    };
    const goal = (stage: Stage) => shotOf(stage, x === null || y === null ? null : { x, y }, gate);
    const rest = () => {
      const stage = measure();
      now.current = goal(stage);
      eye.style.transform = x === null ? "" : transformOf(stage, now.current);
      eye.style.willChange = "";
      watch.current?.(stage, now.current);
    };
    let run: ReturnType<typeof animate> | null = null;
    const stage = measure();
    const [from, to] = [now.current, goal(stage)];
    const moved = from && (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) > 0.5 || Math.abs(from.zoom - to.zoom) > 0.01);
    if (!from || !moved) rest();
    else if (still()) {
      rest();
      eye.animate({ opacity: [0.35, 1] }, { duration: 200 });
    } else {
      eye.style.willChange = "transform";
      run = animate(0, 1, {
        duration: crossing(from, to) ? 1.5 : 1.1, ease: [0.5, 0, 0.16, 1],
        onUpdate: (t) => { now.current = between(from, to, t); eye.style.transform = transformOf(stage, now.current); watch.current?.(stage, now.current); },
        onComplete: () => { run = null; rest(); },
      });
    }
    const resized = new ResizeObserver(() => { if (!run) rest(); });
    resized.observe(eye);
    return () => { run?.stop(); resized.disconnect(); };
  }, [camera, view, width, x, y, gate]);
}
