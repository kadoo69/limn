/** Everything made of paper moves with the same weight. A bigger thing takes longer, and none of them rushes. */
const spring = (visualDuration: number, bounce = 0) => ({ type: "spring", visualDuration, bounce }) as const;

export const springs = {
  /** A note making room for another, a control coming back. */
  small: spring(0.4, 0.12),
  /** A sheet laid down on the page. */
  sheet: spring(0.5, 0.14),
  /** The page, the book and the scroll. */
  page: spring(0.9),
  /** Light, which has no weight and is never in a hurry. */
  light: spring(1.1),
};

/** A page lifted by a hand: slow to leave, quick over the top, soft as it lands. */
export const TURN = { duration: 1.05, ease: [0.46, 0.04, 0.18, 1] } as const;
