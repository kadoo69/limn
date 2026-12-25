// Shared shapes of reading together, live. Only types and limits live here, so the server and the page can both use them.
// It stands on the shared palace (src/lib/citadel): one link, one secret for each person, one name and one colour, up to MAX_PEOPLE.

/** A run of words somebody drew their highlighter over, inside one cell of the book. A swipe over several paragraphs is several of these. */
export interface Highlight {
  id: string;
  /** The key of the cell, as in Cell.key. */
  cell: string;
  /** Characters into the joined sentences of the cell, end not included. */
  start: number;
  end: number;
  /** Those words as they were, to know them again by. */
  quote: string;
}

/** A note on the page that friends can see. The same shape as a Sticky, so one paper draws both. */
export interface PageNote { id: string; at: string; line: string; text: string; tint: number; /** The friend's note this one answers, or null. */ to: string | null }

/** What one person has put on the pages while reading together. What they wrote alone before is never in here. */
export interface Marks { highlights: Highlight[]; notes: PageNote[] }

/** Where somebody is reading now. at: the sentence nearest the middle of their window, as "<cell key>/<sentence index>". */
export interface Place { part: string | null; at: string | null; /** The sentence they are writing a note beside. */ writing: string | null }

/** One friend, live. key: a name for this person that is safe to show the others, never the secret or its hash. */
export interface Mate extends Marks { key: string; name: string; tint: number; /** null while they are not here. */ place: Place | null }

/** Everything the page needs at one moment. rev goes up by at least one with every change to the marks. */
export interface PageView { rev: number; bookId: string; me: Marks & { key: string; name: string; tint: number }; mates: Mate[] }

/** What the live stream sends. "page" comes first, on join or leave, and when a dropped note removes others' replies; "marks" carries one person's change; "place" when somebody moves, comes or goes. */
export type LiveEvent =
  | { type: "page"; view: PageView }
  | { type: "marks"; key: string; rev: number; change: MarksChange }
  | { type: "place"; key: string; place: Place | null };

/** PUT /api/citadel/[id]/marks. One change at a time: put adds or replaces by id, drop takes away. Only ever the sender's own. */
export type MarksChange =
  | { put: { highlight: Highlight } | { note: PageNote } }
  | { drop: { highlight: string } | { note: string } };

export const MAX_HIGHLIGHTS = 300;
export const MAX_NOTES = 100;
export const MAX_NOTE = 240;
export const MAX_QUOTE = 1200;
