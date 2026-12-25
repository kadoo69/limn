import "server-only";

import { z } from "zod";
import { nameProblem, roomProblem, tidy } from "@/lib/citadel/rooms";
import {
  MAX_SHARED_BOOK_BYTES,
  type JoinCitadel, type Lamp, type Lamps, type PutLamps, type PutRoom, type Room, type Rooms, type SharedBook,
} from "@/lib/citadel/types";
import type { BookPage } from "@/lib/types";
import {
  BookIdSchema, LangSchema, MAX_CHAPTER_CHARS, MAX_NODES_PER_BOOK, MAX_PAGE_NUMBER, MAX_PAGES, MAX_TOPICS,
  PeopleSchema, sanitizePageBlocks, sanitizeTopics,
} from "../validate";

/** More than one person can put in a citadel, and little enough to read without a thought. */
export const MAX_BODY_BYTES = 128 * 1024;
/** Room for a 400 KB shared book plus its JSON wrapper. */
export const MAX_MAKE_BODY_BYTES = MAX_SHARED_BOOK_BYTES + 4 * 1024;
/** Text is tidied before it is measured, so this only stops a flood of spaces. */
const MAX_RAW_CHARS = 2_000;
/** The end of the century. A lamp belongs to its reader, so a clock that runs wrong hurts nobody else. */
const MAX_MOMENT = 4_102_444_800_000;

const NodeIdSchema = z.string().min(1).max(120);

/** A book may speak about "<b>". Its words are only ever printed as text, so they are kept as they are. */
const trimmed = (max: number, min = 0) =>
  z.string().trim().min(min).max(max);

// The page and the server measure a room with the same function, so what the browser kept is not refused here.
const RoomSchema = z
  .object({ object: z.string().max(64), words: z.string().max(MAX_RAW_CHARS).transform(tidy) })
  .superRefine((room, ctx) => {
    const problem = roomProblem(room);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }) satisfies z.ZodType<Room>;

const LampSchema = z.object({
  gap: z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(21)]),
  due: z.number().int().min(0).max(MAX_MOMENT),
  glow: z.enum(["bright", "dim", "out"]),
}) satisfies z.ZodType<Lamp>;

const fewEnough = (record: object) => Object.keys(record).length <= MAX_NODES_PER_BOOK;
const RoomsSchema = z.record(NodeIdSchema, RoomSchema).refine(fewEnough, "Too many rooms.") satisfies z.ZodType<Rooms>;
const LampsSchema = z.record(NodeIdSchema, LampSchema).refine(fewEnough, "Too many lamps.") satisfies z.ZodType<Lamps>;

const SharedQuestionsSchema = z.strictObject({
  open: trimmed(600),
  narrower: trimmed(600),
  devil: trimmed(600),
  fresh: trimmed(600),
});

const SharedNodeSchema = z.strictObject({
  id: trimmed(120, 1),
  title: trimmed(160, 1),
  summary: trimmed(1_000),
  keyMechanism: trimmed(1_500),
  commonMisconception: trimmed(1_000),
  verbatimPassage: z.string().min(1).max(2_000),
  pageNumber: z.number().int().min(1).max(MAX_PAGE_NUMBER).nullable(),
  grounded: z.boolean(),
  depth: z.number().int().min(0).max(100),
  questions: SharedQuestionsSchema,
});

const SharedPageSchema = z
  .strictObject({
    page: z.number().int().min(1).max(MAX_PAGE_NUMBER),
    // Keep exact spacing so block ranges stay aligned to text offsets.
    text: z
      .string()
      .min(1)
      .max(MAX_CHAPTER_CHARS)
      .refine((s) => s.trim().length > 0, "Page cannot be blank.")
      ,
    blocks: z.array(z.unknown()).max(500).optional(),
  })
  .transform((page): BookPage => {
    const blocks = sanitizePageBlocks(page.text, page.blocks);
    return { page: page.page, text: page.text, ...(blocks.length > 0 ? { blocks } : {}) };
  });

const SharedPagesSchema = z
  .array(SharedPageSchema)
  .min(1, "At least one page is required.")
  .max(MAX_PAGES, "Chapters must be 60 pages or fewer.")
  .refine((pages) => new Set(pages.map((p) => p.page)).size === pages.length, "Page numbers must be unique.")
  .refine(
    (pages) => pages.reduce((sum, p) => sum + p.text.length, 0) <= MAX_CHAPTER_CHARS,
    "Chapter text must be 180,000 characters or fewer.",
  );

const SharedTopicSchema = z.strictObject({
  id: trimmed(120, 1),
  title: trimmed(200, 1),
  question: trimmed(500, 1),
  fromBook: z.boolean(),
  page: z.number().int().min(1).max(MAX_PAGE_NUMBER),
  nodeIds: z.array(trimmed(120, 1)).min(1).max(20),
  recap: trimmed(600).optional(),
});

/** Strict shape for an untrusted brought book: only pages, blocks, topics and nodes, never a file name or reader data. */
export const SharedBookSchema = z
  .strictObject({
    title: trimmed(200, 1),
    chapter: trimmed(200),
    language: LangSchema,
    kind: z.literal("story").optional(),
    people: PeopleSchema.optional(),
    pages: SharedPagesSchema,
    nodes: z
      .array(SharedNodeSchema)
      .min(1)
      .max(MAX_NODES_PER_BOOK)
      .refine((nodes) => new Set(nodes.map((n) => n.id)).size === nodes.length, "Node ids must be unique."),
    topics: z.array(SharedTopicSchema).max(MAX_TOPICS).optional(),
  })
  .transform(({ topics: rawTopics, ...book }): SharedBook => {
    const topics = rawTopics ? sanitizeTopics(rawTopics, new Set(book.nodes.map((n) => n.id))) : [];
    return topics.length > 0 ? { ...book, topics } : book;
  });

export const MakeCitadelSchema = z.union([
  z.strictObject({ bookId: BookIdSchema }),
  z.strictObject({ book: SharedBookSchema }),
]);

export const JoinCitadelSchema = z.object({
  bookId: BookIdSchema,
  name: z.string().max(MAX_RAW_CHARS).transform(tidy).superRefine((name, ctx) => {
    const problem = nameProblem(name);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }),
  rooms: RoomsSchema,
  lamps: LampsSchema,
}) satisfies z.ZodType<JoinCitadel>;

export const PutRoomSchema = z.object({ nodeId: NodeIdSchema, room: RoomSchema }) satisfies z.ZodType<PutRoom>;
export const PutLampsSchema = z.object({ lamps: LampsSchema }) satisfies z.ZodType<PutLamps>;
