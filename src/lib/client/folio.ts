import { animate, stagger, type AnimationPlaybackControls } from "motion";
import { handEase } from "./penGeometry";

const EASE = [0.45, 0, 0.15, 1] as const;

/**
 * Home's one moment. The book opens, a passage lifts off the page and becomes ideas, and the pen's
 * light leaves the i of the name, circles one idea, waits while words are said about it, and goes
 * home. The page is drawn in its final state, so stopping at any point only has to clear the styles.
 */
export function playFolio(root: HTMLElement): () => void {
  const all = (selector: string) => Array.from(root.querySelectorAll<HTMLElement | SVGElement>(selector));
  const one = (selector: string) => root.querySelector<HTMLElement>(selector);
  const [book, cover, light, circle] = [one(".folio-book"), one(".folio-cover"), one(".folio-light"), root.querySelector<SVGPathElement>(".folio-circle")];
  const home = document.querySelector<HTMLElement>("[data-pen-home]");
  if (!book || !cover || !light || !circle) return () => {};
  const running = new Set<AnimationPlaybackControls>();
  let over = false;
  const keep = async (controls: AnimationPlaybackControls) => {
    running.add(controls);
    await controls.finished;
    running.delete(controls);
  };

  const shut = getComputedStyle(root).getPropertyValue("--shut").trim() || "0%";
  const words = all(".folio-passage span");
  const told = '.folio-idea[data-told="true"]';
  for (const el of all(".folio-idea, .folio-links, .folio-said span")) el.style.opacity = "0";
  for (const el of all(`${told} .folio-wash`)) el.style.opacity = "0";
  for (const el of all(`${told} .folio-level`)) el.style.opacity = "0";
  for (const el of words) el.style.opacity = "1";
  circle.style.opacity = "0";
  book.style.transform = `translateX(${shut})`;
  cover.style.transform = "none";
  root.dataset.state = "open";

  /** Where a thing is, measured from the corner of the book's stage. */
  const place = (x: number, y: number) => {
    const box = root.getBoundingClientRect();
    return { x: x - box.left, y: y - box.top };
  };
  const atHome = () => {
    const box = home?.getBoundingClientRect();
    return box ? place(box.left + box.width / 2, box.top + box.height / 2) : { x: 0, y: 0 };
  };
  const onCircle = (share: number) => {
    const { x, y } = circle.getPointAtLength(circle.getTotalLength() * share);
    const matrix = circle.getScreenCTM();
    const point = new DOMPoint(x, y).matrixTransform(matrix ?? undefined);
    return place(point.x, point.y);
  };
  const put = ({ x, y }: { x: number; y: number }) => void (light.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
  const hop = (from: { x: number; y: number }, to: { x: number; y: number }, seconds: number) => {
    const lift = Math.min(90, Math.hypot(to.x - from.x, to.y - from.y) * 0.16);
    return keep(
      animate(0, 1, {
        duration: seconds,
        ease: [0.5, 0, 0.15, 1],
        onUpdate: (t) => put({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * lift }),
      }),
    );
  };

  const run = async () => {
    await keep(
      animate([
        [book, { x: [shut, "0%"] }, { duration: 1.7, ease: EASE, at: 0.35 }],
        [cover, { rotateY: [0, -180] }, { duration: 1.7, ease: EASE, at: 0.35 }],
        // The words rise from the page in the order they are read, and the ideas settle out of them.
        [words, { opacity: [1, 0], y: [0, -26], x: [0, 9] }, { duration: 0.75, delay: stagger(0.012), ease: "easeIn", at: 2.3 }],
        [all(".folio-idea"), { opacity: [0, 1], y: [22, 0], scale: [0.94, 1] }, { type: "spring", visualDuration: 0.75, bounce: 0.12, delay: stagger(0.09), at: 2.85 }],
        [all(".folio-links"), { opacity: [0, 1] }, { duration: 0.6, at: 3.7 }],
      ]),
    );
    if (over) return;

    const start = atHome();
    put(start);
    light.style.opacity = "1";
    if (home) home.style.opacity = "0";
    await hop(start, onCircle(0), 1.05);
    if (over) return;
    circle.style.strokeDasharray = "1 1";
    circle.style.strokeDashoffset = "1";
    circle.style.opacity = "";
    await keep(
      animate(0, 1, {
        duration: 1.25,
        ease: handEase(onCircle),
        onUpdate: (share) => {
          circle.style.strokeDashoffset = String(1 - share);
          put(onCircle(share));
        },
      }),
    );
    if (over) return;

    const wash = root.querySelector<SVGElement>(`${told} .folio-wash`);
    const depth = Number(wash?.dataset.depth ?? 1);
    const spread = Number(wash?.dataset.spread ?? 1);
    void keep(animate(all(".folio-said span"), { opacity: [0, 1] }, { duration: 0.4, delay: stagger(0.09) }));
    if (wash) await keep(animate(wash, { scale: [0, spread], opacity: [0, depth] }, { type: "spring", visualDuration: 1.7, bounce: 0, delay: 0.8 }));
    if (over) return;
    void keep(animate(all(`${told} .folio-level`), { opacity: [0, 1] }, { duration: 0.4 }));
    await hop(onCircle(1), atHome(), 1.1);
    finish();
  };

  const finish = () => {
    if (over) return;
    over = true;
    running.forEach((controls) => controls.stop());
    for (const el of [book, cover, light, circle, ...words, ...all(".folio-idea, .folio-links, .folio-wash, .folio-level, .folio-said span")]) {
      el.style.cssText = "";
    }
    if (home) home.style.opacity = "";
    root.dataset.state = "open";
  };
  void run();
  return finish;
}
