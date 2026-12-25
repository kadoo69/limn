import "server-only";

import { z } from "zod";
import { tidy } from "@/lib/citadel/rooms";
import { MAX_PEOPLE } from "@/lib/citadel/types";
import {
  MAX_NOTE, MAX_QUOTE,
  type Highlight, type MarksChange, type PageNote, type Place,
} from "@/lib/together/types";

/** One mark change at a time is small; this stops oversized bodies before parsing. */
export const MAX_MARK_BODY_BYTES = 16 * 1024;
export const MAX_PLACE_BODY_BYTES = 4 * 1024;

/** Raw input cap before trimming, so a flood of spaces is rejected early. */
const MAX_RAW_TEXT = 2_400;
const MAX_OFFSET = 1_000_000;

const TURNS = /[\u{200e}\u{200f}\u{202a}-\u{202e}\u{2066}-\u{2069}]/gu;

/** Trims note text and removes control characters while keeping intentional line breaks. */
function cleanNoteText(text: string): string {
  return text
    .replace(TURNS, "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}]/gu, (c) => (c === "\n" ? "\n" : " "))
    .replace(/[^\S\n]+/g, " ")
    .trim();
}

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;
const AT_RE = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/;

const MarkIdSchema = z.string().trim().regex(ID_RE, "Invalid id.");
const CellKeySchema = z.string().trim().regex(ID_RE, "Invalid cell key.");
const SentenceKeySchema = z
  .string()
  .trim()
  .regex(AT_RE, "Invalid place.")
  .refine((s) => !s.includes(".."), "Invalid place.");

const HighlightSchema = z
  .object({
    id: MarkIdSchema,
    cell: CellKeySchema,
    start: z.number().int().min(0).max(MAX_OFFSET),
    end: z.number().int().min(1).max(MAX_OFFSET),
    quote: z
      .string()
      .max(MAX_RAW_TEXT)
      .transform(tidy)
      .refine((s) => s.length >= 1, "Highlight quote cannot be empty.")
      .refine((s) => s.length <= MAX_QUOTE, `Highlight quote must be ${MAX_QUOTE} characters or fewer.`),
  })
  .refine((h) => h.start < h.end, "Highlight end must be after start.") satisfies z.ZodType<Highlight>;

const PageNoteSchema = z.object({
  id: MarkIdSchema,
  at: SentenceKeySchema,
  line: z
    .string()
    .max(MAX_RAW_TEXT)
    .transform(tidy)
    .refine((s) => s.length <= MAX_QUOTE, `Line must be ${MAX_QUOTE} characters or fewer.`),
  text: z
    .string()
    .max(MAX_RAW_TEXT)
    .transform(cleanNoteText)
    .refine((s) => s.length >= 1, "Note cannot be empty.")
    .refine((s) => s.length <= MAX_NOTE, `Note must be ${MAX_NOTE} characters or fewer.`),
  tint: z.number().int().min(0).max(MAX_PEOPLE - 1),
  to: MarkIdSchema.nullable(),
}) satisfies z.ZodType<PageNote>;

export const MarksChangeSchema = z.union([
  z.strictObject({ put: z.strictObject({ highlight: HighlightSchema }) }),
  z.strictObject({ put: z.strictObject({ note: PageNoteSchema }) }),
  z.strictObject({ drop: z.strictObject({ highlight: MarkIdSchema }) }),
  z.strictObject({ drop: z.strictObject({ note: MarkIdSchema }) }),
]) satisfies z.ZodType<MarksChange>;

export const PlaceSchema = z.object({
  part: SentenceKeySchema.nullable(),
  at: SentenceKeySchema.nullable(),
  writing: SentenceKeySchema.nullable(),
}) satisfies z.ZodType<Place>;
