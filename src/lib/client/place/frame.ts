/** Where the place stands in the window. The scenes are drawn in a field of their own, 344 wide, and x and y say where in the window it falls. */
export interface Frame {
  w: number;
  h: number;
  /** Device pixels to a pixel. */
  dpr: number;
  /** Pixels to one unit of the field, and where its corner is. */
  u: number;
  ox: number;
  oy: number;
  /** The edges of the window, in units of the field. */
  l: number;
  r: number;
  t: number;
  b: number;
  /** The two sides of the book, in the same units. */
  bl: number;
  br: number;
  /** There is a margin on both sides of the page. On a phone there is none. */
  wide: boolean;
}

/** The middle of what a scene is about, in its field. */
export const HEART = { x: 172, y: 180 };
/** From this width the book lies open at two pages. The stylesheet says the same. */
export const TWO_PAGES = 1041;

/** The scene is drawn around the window that is cut in the left page, or on a narrow screen around the opening above the page. page: how wide the words and the margins beside them are, --page-width in globals.css. */
export function frameOf(w: number, h: number, page: number, dpr = 1): Frame {
  let u: number, x: number, y: number, book: number;
  if (w >= TWO_PAGES) {
    // These are the widths in globals.css: a strip on both sides, the boards, and the left page, which brings the words nearly to the middle of the window.
    book = Math.min(w - Math.min(w * 0.078, Math.max(56, w * 0.26 - 250)), page + h * 0.84 + 28);
    const facing = Math.max(208, Math.min((book - 28 - page) / 2 + Math.min(28, Math.max(0, (w - 1260) * 0.15)), h * 0.42));
    const picture = facing - 2 * Math.min(26, Math.max(16, w * 0.0135));
    x = (w - book) / 2 + 14 + facing / 2;
    y = h * 0.36;
    u = Math.min(picture / 250, h / 530);
  } else {
    const opening = h * 0.44;
    x = w / 2;
    y = opening * 0.52;
    u = Math.min(w / 344, opening / 310);
    book = Math.min(w, page);
  }
  const [ox, oy] = [x - HEART.x * u, y - HEART.y * u];
  return { w, h, dpr, u, ox, oy, l: -ox / u, r: (w - ox) / u, t: -oy / u, b: (h - oy) / u, bl: ((w - book) / 2 - ox) / u, br: ((w + book) / 2 - ox) / u, wide: w > 900 };
}

/** One part of a book is one moment in its place. */
export interface Moment {
  at: number;
  /** Seen from the other side. */
  flip: boolean;
  /** How near the thing in the middle is, and how far it has moved along. */
  zoom: number;
  dx: number;
  dy: number;
  /** How thick the air is. */
  mist: number;
  clouds: number;
  birds: number;
}

const MOMENTS: Omit<Moment, "at">[] = [
  { flip: false, zoom: 1, dx: 0, dy: 0, mist: 0, clouds: 1, birds: 0 },
  { flip: true, zoom: 0.8, dx: 10, dy: -4, mist: 0.24, clouds: 0, birds: 3 },
  { flip: false, zoom: 1.16, dx: -8, dy: 10, mist: -0.1, clouds: 3, birds: 0 },
  { flip: true, zoom: 1.04, dx: 4, dy: 4, mist: 0.1, clouds: 2, birds: 5 },
  { flip: false, zoom: 0.72, dx: -14, dy: -6, mist: 0.3, clouds: 0, birds: 2 },
];

export const momentOf = (at: number): Moment => ({ at, ...MOMENTS[Math.max(0, at) % MOMENTS.length] });
