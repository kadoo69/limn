import { stripFootnoteMarks } from "@/lib/flow";
import type { LaidBlock } from "./pageLayout";

/** What the voice says in one go, and the sentences on the page it belongs to. */
export interface Breath { ids: string[]; text: string }

/** Short sentences go together up to this length, so the voice keeps its flow. */
const BREATH_CHARS = 180;
/** Bulbul takes 2,500 characters at most. */
const MAX_CHARS = 2_400;
const SPOKEN = /[\p{L}\p{N}]/u;

/** The open part as the voice will read it. A table is read row by row; small print is left to the eye. */
export function breathsOf(blocks: LaidBlock[]): Breath[] {
  const out: Breath[] = [];
  for (const block of blocks) {
    if (block.kind === "note") continue;
    for (const row of block.rows) {
      if (block.kind === "table") {
        out.push({
          ids: row.flatMap((c) => c.sentences.map((_, i) => `${c.key}/${i}`)),
          text: row.map((c) => stripFootnoteMarks(c.sentences.join(" ")).trim()).filter(Boolean).join(", "),
        });
        continue;
      }
      for (const { key, sentences } of row) {
        let open: Breath | null = null;
        sentences.forEach((sentence, i) => {
          const text = stripFootnoteMarks(sentence).trim();
          if (!SPOKEN.test(text)) return;
          if (open && open.text.length + text.length < BREATH_CHARS) {
            open.ids.push(`${key}/${i}`);
            open.text += ` ${text}`;
          } else {
            open = { ids: [`${key}/${i}`], text };
            out.push(open);
          }
        });
      }
    }
  }
  return out.filter((b) => SPOKEN.test(b.text)).flatMap(({ ids, text }) => piecesOf(text).map((piece) => ({ ids, text: piece })));
}

/** Cuts what is too long for one call at a space, so nothing goes unread. */
function piecesOf(text: string): string[] {
  if (text.length <= MAX_CHARS) return [text];
  const space = text.lastIndexOf(" ", MAX_CHARS);
  const cut = space > 0 ? space : MAX_CHARS;
  return [text.slice(0, cut), ...piecesOf(text.slice(cut).trim())];
}
