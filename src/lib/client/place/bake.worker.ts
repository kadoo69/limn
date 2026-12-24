import { GROUPS, paint, type Job } from "./paint";

/** Draws a place off the page, so the page never waits for it. */
self.onmessage = ({ data }: MessageEvent<Job>) => {
  const steps = paint(data, (w, h) => new OffscreenCanvas(w, h));
  let step = steps.next();
  while (!step.done) step = steps.next();
  const { value } = step;
  const pictures = GROUPS.map((group) => (value[group] as OffscreenCanvas).transferToImageBitmap());
  (self as unknown as Worker).postMessage(pictures, pictures);
};
