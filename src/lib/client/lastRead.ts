/** The line somebody stopped at, kept with its own words, so Home can show it before any book is loaded. */
export interface LastRead {
  bookId: string; title: string; author: string; lang: string;
  line: string; page: number;
  /** True when a part was finished, and this is a line from the next one. */
  next: boolean;
}

const KEY = "limn:last";
/** Written by storage.ts. An added chapter that was taken out is not on it any more. */
const SHELF = "deepread:shelf";
const LONG = 150;

/** The author's words as they are, cut after a whole word when there are too many of them. */
export const shorten = (line: string) => (line.length > LONG ? `${line.slice(0, line.lastIndexOf(" ", LONG))} …` : line);
/** Home shows no more of a line than this. */
const MOST = 120;
/** The first of these sentences that can be shown short and still end where it ends, or where a clause does. Only a long one with nothing better after it stops at a comma, and says so. */
export function quotable(sentences: string[]): string {
  for (const sentence of sentences) {
    const line = sentence.trim();
    const part = line.length <= MOST ? line : line.match(/^[\s\S]{24,118}(?=\s*(?:[;:—]|--))/)?.[0];
    if (part) return part;
  }
  const [first = ""] = sentences;
  const part = first.trim().match(/^[\s\S]{24,118}(?=,\s)/)?.[0];
  return part ? `${part} …` : first.trim();
}
/** Lines kept before this rule were cut after any word. They go back to their last whole clause. */
const CUT = /^(?=[\s\S]{125})([\s\S]{24,118})[,;:—][\s\S]* …$/;
/** Home sets the line in quotation marks. A sentence that stands in its own needs no second pair. */
const bare = (line: string) => line.replace(/^[“"]([^“”"]+)[”"]$/, "$1");
export const whereOf = (last: LastRead) => `${last.title}, page ${last.page}`;
export const labelOf = (last: LastRead) => (last.next ? "Next in your book" : "You stopped here");
export const wayTo = (last: LastRead) => `/read/${encodeURIComponent(last.bookId)}?on`;

export function keepLast(last: LastRead) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...last, line: quotable([bare(last.line)]) }));
  } catch {
    // Storage is blocked. Home then opens as it does for somebody new.
  }
}

/** Nothing in this book is waiting any more. */
export function forgetLast(bookId: string) {
  try {
    if (parse(localStorage.getItem(KEY))?.bookId === bookId) localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so nothing was kept.
  }
}

function parse(raw: string | null): LastRead | null {
  try {
    const last = JSON.parse(raw ?? "null") as Partial<LastRead> | null;
    const words = last && [last.bookId, last.title, last.author, last.lang, last.line];
    return words?.every((w) => typeof w === "string") && last?.line && Number.isInteger(last.page) ? ({ ...last, line: last.line.replace(CUT, "$1 …") } as LastRead) : null;
  } catch {
    return null;
  }
}

let seen: { raw: string; last: LastRead | null } = { raw: "", last: null };

/** The same object until something changes, so React can watch it. */
export function readLast(): LastRead | null {
  try {
    const [kept, shelf] = [localStorage.getItem(KEY), localStorage.getItem(SHELF)];
    const raw = `${kept} ${shelf?.length}`;
    if (raw !== seen.raw) {
      const last = parse(kept);
      const local = last && (last.bookId.startsWith("own-") || last.bookId.startsWith("shared-"));
      seen = { raw, last: local && !shelf?.includes(`"${last.bookId}"`) ? null : last };
    }
    return seen.last;
  } catch {
    return null;
  }
}

export function watchLast(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

/**
 * The same thing for the moment before React runs, so somebody who comes back never sees the page meant for somebody new.
 * It only ever sets text and one address of this site.
 */
export const LAST_FIRST = `(function(){try{var l=JSON.parse(localStorage.getItem("${KEY}"));if(!l||!l.line||!l.bookId||!l.title)return;if((l.bookId.indexOf("own-")===0||l.bookId.indexOf("shared-")===0)&&(localStorage.getItem("${SHELF}")||"").indexOf('"'+l.bookId+'"')<0)return;var d=document,q=function(n){return d.querySelector("[data-last="+n+"]")};q("label").textContent=l.next?"Next in your book":"You stopped here";q("line").textContent="“"+l.line.replace(/${CUT.source}/,"$1 …")+"”";q("line").lang=l.lang;q("where").textContent=l.title+", page "+l.page;q("go").setAttribute("href","/read/"+encodeURIComponent(l.bookId)+"?on");d.documentElement.setAttribute("data-back","")}catch(e){}})()`;
