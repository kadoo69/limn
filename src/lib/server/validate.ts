import "server-only";
import { STAGE_VOICES } from "@/lib/stageVoices";

import path from "node:path";
import { z } from "zod";
import type { BookGraph, BookPage, PageBlock, TextRange, Topic } from "@/lib/types";
import { HttpError } from "./http";

export const MAX_TRANSCRIPT_CHARS = 2_000;
export const MAX_FOLLOW_WINDOW_CHARS = 2_000;
export const MAX_CHAPTER_CHARS = 180_000;
export const MAX_PAGES = 60;
/** A chapter keeps the page numbers of the file it was cut from, so its first page can be any page of a long book. */
export const MAX_PAGE_NUMBER = 20_000;
export const MAX_PARSE_PAGES = 20;
export const MAX_BLOCKS_PER_PAGE = 200;
export const MAX_TABLE_CELLS_PER_PAGE = 600;
export const MAX_TOPICS = 40;
export const MAX_NODES_PER_BOOK = 200;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_MULTIPART_BYTES = MAX_FILE_BYTES + 256 * 1024;
export const MAX_TTS_CHARS = 2_500;
export const MAX_TRANSLATE_CHARS = 1_000;
export const MAX_NOTE_CHARS = 240;
export const MAX_NOTE_LINE_CHARS = 600;
export const MAX_EXPLAIN_QUOTE_CHARS = 2_000;
export const MAX_EXPLAIN_QUESTION_CHARS = 1_000;
export const MAX_KEYTERMS = 50;

export const LANG_VALUES = [
  "en-IN",
  "hi-IN",
  "ta-IN",
  "te-IN",
  "ml-IN",
  "kn-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "pa-IN",
  "od-IN",
] as const;

export const SPEECH_LANG_VALUES = [...LANG_VALUES, "hinglish"] as const;

export const LangSchema = z.enum(LANG_VALUES);
export const SpeechLangSchema = z.enum(SPEECH_LANG_VALUES);
export const BookIdSchema = z.string().min(1).max(80).regex(/^[a-z0-9][a-z0-9_-]*$/);
export const JobIdSchema = z.string().min(6).max(128).regex(/^[A-Za-z0-9_-]+$/);
export const KeytermsSchema = z.array(z.string().trim().min(1).max(64)).max(MAX_KEYTERMS);

export const ConceptQuestionsSchema = z.object({
  open: z.string().max(600),
  narrower: z.string().max(600),
  devil: z.string().max(600),
  fresh: z.string().max(600),
});

export const ConceptNodeSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(160),
  summary: z.string().max(1_000),
  keyMechanism: z.string().max(1_500),
  commonMisconception: z.string().max(1_000),
  verbatimPassage: z.string().min(1).max(2_000),
  pageNumber: z.number().int().min(1).max(MAX_PAGE_NUMBER).nullable(),
  grounded: z.boolean(),
  depth: z.number().int().min(0).max(100),
  questions: ConceptQuestionsSchema,
});

export const ConceptEdgeSchema = z.object({
  from: z.string().min(1).max(120),
  to: z.string().min(1).max(120),
  relation: z.enum(["requires", "extends", "contrasts"]),
});

const TextRangeSchema = z.tuple([z.number().int().min(0), z.number().int().min(0)]);

const HeadingBlockSchema = z.object({
  kind: z.literal("heading"),
  range: TextRangeSchema,
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

const TextBlockSchema = z.object({
  kind: z.literal("text"),
  range: TextRangeSchema,
});

const NoteBlockSchema = z.object({
  kind: z.literal("note"),
  range: TextRangeSchema,
});

const ListBlockSchema = z.object({
  kind: z.literal("list"),
  range: TextRangeSchema,
  items: z.array(TextRangeSchema).min(1).max(MAX_BLOCKS_PER_PAGE),
});

const TableBlockSchema = z.object({
  kind: z.literal("table"),
  range: TextRangeSchema,
  rows: z.array(z.array(TextRangeSchema).min(1).max(50)).min(1).max(200),
  headerRow: z.boolean(),
});

const RawPageBlockSchema = z.union([
  HeadingBlockSchema,
  TextBlockSchema,
  NoteBlockSchema,
  ListBlockSchema,
  TableBlockSchema,
]);

function isRangeWithin(range: TextRange, min: number, max: number): boolean {
  return range[0] >= min && range[1] >= range[0] && range[1] <= max;
}

function areOrderedInside(ranges: TextRange[], min: number, max: number): boolean {
  let prevEnd = min;
  for (const range of ranges) {
    if (range[0] < prevEnd || range[1] < range[0] || range[1] > max) return false;
    prevEnd = range[1];
  }
  return true;
}

/** Keeps only ordered, non-overlapping blocks inside text bounds; drops bad blocks instead of rejecting the chapter. */
export function sanitizePageBlocks(text: string, rawBlocks: unknown[] | undefined): PageBlock[] {
  if (!rawBlocks || rawBlocks.length === 0) return [];
  const kept: PageBlock[] = [];
  let prevEnd = 0;
  let totalTableCells = 0;

  for (const raw of rawBlocks) {
    if (kept.length >= MAX_BLOCKS_PER_PAGE) break;
    const parsed = RawPageBlockSchema.safeParse(raw);
    if (!parsed.success) continue;
    const block = parsed.data;
    if (!isRangeWithin(block.range, prevEnd, text.length)) continue;

    if (block.kind === "list") {
      if (!areOrderedInside(block.items, block.range[0], block.range[1])) continue;
    } else if (block.kind === "table") {
      const cellCount = block.rows.reduce((sum, row) => sum + row.length, 0);
      if (totalTableCells + cellCount > MAX_TABLE_CELLS_PER_PAGE) continue;
      if (!areOrderedInside(block.rows.flat(), block.range[0], block.range[1])) continue;
      totalTableCells += cellCount;
    }

    kept.push(block);
    prevEnd = block.range[1];
  }

  return kept;
}

export const TopicSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(200),
  question: z.string().min(1).max(500),
  fromBook: z.boolean(),
  page: z.number().int().min(1).max(MAX_PAGE_NUMBER),
  nodeIds: z.array(z.string().min(1).max(120)).min(1).max(20),
  recap: z.string().max(600).optional(),
});

export const StoryPersonSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  who: z.string().trim().min(1).max(200),
  page: z.number().int().min(1).max(MAX_PAGE_NUMBER),
  passage: z.string().min(1).max(600),
});
export const PeopleSchema = z.array(StoryPersonSchema).max(24);

/** Filters topics to existing unique nodeIds and drops invalid or empty topics instead of rejecting the chapter. */
export function sanitizeTopics(rawTopics: unknown[] | undefined, validNodeIds: Set<string>): Topic[] {
  if (!rawTopics || rawTopics.length === 0) return [];
  const kept: Topic[] = [];
  const seenTopics = new Set<string>();
  const claimedNodes = new Set<string>();

  for (const raw of rawTopics) {
    if (kept.length >= MAX_TOPICS) break;
    const parsed = TopicSchema.safeParse(raw);
    if (!parsed.success) continue;
    const topic = parsed.data;
    if (seenTopics.has(topic.id)) continue;

    const nodeIds: string[] = [];
    for (const id of topic.nodeIds) {
      if (!validNodeIds.has(id) || claimedNodes.has(id)) continue;
      claimedNodes.add(id);
      nodeIds.push(id);
    }
    if (nodeIds.length === 0) continue;

    seenTopics.add(topic.id);
    kept.push({ ...topic, nodeIds });
  }

  return kept;
}

export const BookPageSchema = z
  .object({
    page: z.number().int().min(1).max(MAX_PAGE_NUMBER),
    text: z.string().max(MAX_CHAPTER_CHARS),
    blocks: z.array(z.unknown()).max(500).optional(),
    warning: z.string().max(240).optional(),
  })
  .transform((page): BookPage => {
    const blocks = sanitizePageBlocks(page.text, page.blocks);
    const warning = page.warning?.trim();
    return {
      page: page.page,
      text: page.text,
      ...(blocks.length > 0 ? { blocks } : {}),
      ...(warning ? { warning } : {}),
    };
  });

export const PagesSchema = z
  .array(BookPageSchema)
  .min(1, "At least one page is required.")
  .max(MAX_PAGES, "Chapters must be 60 pages or fewer.")
  .refine(
    (pages) => pages.reduce((sum, page) => sum + page.text.length, 0) <= MAX_CHAPTER_CHARS,
    { message: "Chapter text must be 180,000 characters or fewer." },
  );

export const BookGraphSchema = z
  .object({
    id: z.string().min(1).max(120),
    title: z.string().min(1).max(200),
    chapter: z.string().min(1).max(200),
    author: z.string().max(200).optional(),
    year: z.string().max(40).optional(),
    sourceType: z.enum(["sample", "pdf", "photo", "text"]),
    sourceNote: z.string().max(500).optional(),
    mapAuthor: z.string().max(120),
    language: LangSchema,
    kind: z.literal("story").optional(),
    people: PeopleSchema.optional(),
    pages: PagesSchema,
    nodes: z.array(ConceptNodeSchema).min(1).max(MAX_NODES_PER_BOOK),
    edges: z.array(ConceptEdgeSchema).max(300),
    topics: z.array(z.unknown()).max(60).optional(),
    droppedUngroundedCount: z.number().int().min(0).max(1000),
  })
  .transform(({ topics: rawTopics, ...book }): BookGraph => {
    const topics = rawTopics ? sanitizeTopics(rawTopics, new Set(book.nodes.map((node) => node.id))) : [];
    return topics.length > 0 ? { ...book, topics } : book;
  });

export const BookRefSchema = z.union([
  z.object({ bookId: BookIdSchema }),
  z.object({ book: BookGraphSchema }),
]);

export const MasteryLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const NodeStatusSchema = z.enum([
  "unknown",
  "mentioned",
  "partial",
  "mastered",
  "misconception",
]);

export const SocraticActionSchema = z.enum([
  "diagnostic",
  "next_bottleneck",
  "probe_narrower",
  "point_to_passage",
  "reveal_and_retest",
  "devils_advocate",
  "interleaved_review",
  "complete",
]);

export const NodeBeliefSchema = z.object({
  nodeId: z.string().min(1).max(120),
  belief: z.number().min(0).max(1),
  level: MasteryLevelSchema,
  status: NodeStatusSchema,
  independentChecks: z.number().int().min(0).max(1000),
  passedDevilsAdvocate: z.boolean(),
  attempts: z.number().int().min(0).max(3),
  lastRevealTurn: z.number().int().min(0).nullable(),
  lastCheckedTurn: z.number().int().min(0).nullable(),
  evidenceSpan: z.string().max(MAX_TRANSCRIPT_CHARS).optional(),
  misconceptionSpan: z.string().max(MAX_TRANSCRIPT_CHARS).optional(),
});

export const ScoredNodeSchema = z.object({
  nodeId: z.string().min(1).max(120),
  explained: z.number().min(0).max(1),
  mentioned: z.number().min(0).max(1),
  contradicted: z.number().min(0).max(1),
  absent: z.number().min(0).max(1),
  evidence: z.string().max(MAX_TRANSCRIPT_CHARS).optional(),
  capped: z.boolean().optional(),
});

export const LevelChangeSchema = z.object({
  nodeId: z.string().min(1).max(120),
  from: MasteryLevelSchema,
  to: MasteryLevelSchema,
  reason: z.string().max(400),
});

export const TurnRecordSchema = z.object({
  turn: z.number().int().min(0),
  transcript: z.string().max(MAX_TRANSCRIPT_CHARS),
  source: z.enum(["speech", "typed", "example"]),
  action: SocraticActionSchema,
  targetNodeId: z.string().max(120).nullable(),
  scored: z.array(ScoredNodeSchema).max(MAX_NODES_PER_BOOK),
  cheatBlocked: z.boolean(),
  levelChanges: z.array(LevelChangeSchema).max(MAX_NODES_PER_BOOK),
  prismMs: z.number().min(0).nullable(),
});

export const SessionStateSchema = z.object({
  bookId: z.string().min(1).max(120),
  turn: z.number().int().min(0).max(10_000),
  rigor: z.enum(["easier", "normal", "harder"]),
  beliefs: z.record(z.string(), NodeBeliefSchema),
  currentAction: SocraticActionSchema,
  currentNodeId: z.string().max(120).nullable(),
  topicId: z.string().min(1).max(120).nullable().optional(),
  topicTurns: z.number().int().min(0).max(1_000).optional(),
  turnsSinceReview: z.number().int().min(0).max(10_000),
  history: z.array(TurnRecordSchema).max(200),
});

export const TurnRequestSchema = z.object({
  ref: BookRefSchema,
  session: SessionStateSchema,
  transcript: z
    .string()
    .trim()
    .min(1, "Transcript cannot be empty.")
    .max(MAX_TRANSCRIPT_CHARS, "Transcript must be 2,000 characters or fewer."),
  source: z.enum(["speech", "typed", "example"]),
});

export const AskRequestSchema = z.object({
  ref: BookRefSchema,
  session: SessionStateSchema,
  lang: LangSchema,
});

export const FollowRequestSchema = z.object({
  ref: BookRefSchema,
  window: z
    .string()
    .max(MAX_FOLLOW_WINDOW_CHARS, "Window text must be 2,000 characters or fewer."),
  topicId: z.string().min(1).max(120).nullable().optional(),
});

export const ActRequestSchema = z.object({
  ref: BookRefSchema,
  text: z
    .string()
    .max(MAX_TRANSCRIPT_CHARS, "Text must be 2,000 characters or fewer."),
  currentNodeId: z.string().min(1).max(120).nullable(),
  topicId: z.string().min(1).max(120).nullable().optional(),
});

export const ExplainRequestSchema = z.object({
  ref: BookRefSchema,
  quote: z
    .string()
    .trim()
    .min(1, "Highlighted quote cannot be empty.")
    .max(MAX_EXPLAIN_QUOTE_CHARS, "Quote must be 2,000 characters or fewer."),
  question: z
    .string()
    .trim()
    .min(1, "Question cannot be empty.")
    .max(MAX_EXPLAIN_QUESTION_CHARS, "Question must be 1,000 characters or fewer."),
  lang: LangSchema,
});

export const SpeakRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text cannot be empty.")
    .max(MAX_TTS_CHARS, "Speech text must be 2,500 characters or fewer."),
  lang: LangSchema,
  voice: z.enum(STAGE_VOICES).optional(),
});

/** A belief is a sentence or two, not an essay. */
const MAX_BELIEF_CHARS = 600;
export const MAX_OWN_LINES = 24;
export const MAX_OWN_PASSAGE_CHARS = 300;
export const MAX_WORDS_PART_PAGES = 16;
export const MAX_WORDS_PART_CHARS = 32_000;

const HTML_RE = /<\/?[a-z][\w:-]*(?:[\s/][^>]*)?>|<!--|<\s*script\b/i;
/** True when text holds HTML markup or an unclosed script tag. Plain math like "a < b" stays allowed. */
export const hasHtml = (text: string): boolean => HTML_RE.test(text);

const OWN_BOOK_ID_RE = /^(?:own|shared)-[a-z0-9][a-z0-9_-]{0,70}$/;

const plainString = (max: number, min = 1) =>
  z.string().trim().min(min).max(max).refine((s) => !hasHtml(s), "HTML is not allowed.");

export const OwnLineSchema = z.object({
  id: z.string().regex(OWN_BOOK_ID_RE, "Invalid book id."),
  node: plainString(120),
  title: plainString(200),
  passage: plainString(MAX_OWN_PASSAGE_CHARS, 10),
});

export const AnswerBackRequestSchema = z.object({
  text: z.string().trim().min(3, "Say a little more.").max(MAX_BELIEF_CHARS, "Keep it to 600 characters or fewer."),
  own: z.array(OwnLineSchema).max(MAX_OWN_LINES).optional(),
});

export const KnowRequestSchema = z.object({
  ref: BookRefSchema,
  text: z.string().trim().min(3, "Say a little more.").max(MAX_TRANSCRIPT_CHARS, "Keep it to 2,000 characters or fewer."),
});

export const TranslateRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text cannot be empty.")
    .max(MAX_TRANSLATE_CHARS, "Translation text must be 1,000 characters or fewer."),
  from: z.union([LangSchema, z.literal("auto")]).optional(),
  to: LangSchema,
});

export const NoteRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Note cannot be empty.")
    .max(MAX_NOTE_CHARS, "Note must be 240 characters or fewer."),
  line: z
    .string()
    .trim()
    .max(MAX_NOTE_LINE_CHARS, "Line must be 600 characters or fewer."),
  to: LangSchema,
});

export const CompileRequestSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200),
  pages: PagesSchema,
  language: LangSchema,
  sourceType: z.enum(["pdf", "photo", "text"]),
});

export const FurnishRequestSchema = z.object({
  title: z.string().trim().min(1).max(200),
  language: LangSchema,
  pages: PagesSchema,
  ideas: z.array(z.object({
    id: z.string().min(1).max(120),
    title: z.string().min(1).max(160),
    line: z.string().min(1).max(2_000),
    page: z.number().int().min(1).max(MAX_PAGE_NUMBER).nullable(),
    part: z.number().int().min(0).max(MAX_NODES_PER_BOOK),
  })).min(1).max(MAX_NODES_PER_BOOK),
});

export const WordsRequestSchema = z.object({
  title: plainString(200),
  language: LangSchema,
  pages: z
    .array(z.object({
      page: z.number().int().min(1).max(MAX_PAGE_NUMBER),
      text: z.string().min(1).max(MAX_WORDS_PART_CHARS).refine((s) => !hasHtml(s), "HTML is not allowed."),
    }))
    .min(1, "At least one page is required.")
    .max(MAX_WORDS_PART_PAGES, "At most 16 pages per part.")
    .refine(
      (pages) => pages.reduce((sum, page) => sum + page.text.length, 0) <= MAX_WORDS_PART_CHARS,
      { message: "Part text must be 32,000 characters or fewer." },
    ),
});

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    const location = first?.path.length ? `${first.path.join(".")}: ` : "";
    const message = first ? `${location}${first.message}` : "Invalid request body.";
    throw new HttpError(400, "INVALID_INPUT", message);
  }
  return result.data;
}

const DOC_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/tiff",
]);

const DOC_EXTENSIONS = new Map<string, string>([
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".tif", "image/tiff"],
  [".tiff", "image/tiff"],
]);

const AUDIO_EXTENSIONS = new Map<string, string>([
  [".wav", "audio/wav"],
  [".mp3", "audio/mpeg"],
  [".m4a", "audio/mp4"],
  [".mp4", "audio/mp4"],
  [".ogg", "audio/ogg"],
  [".opus", "audio/opus"],
  [".webm", "audio/webm"],
  [".flac", "audio/flac"],
  [".aac", "audio/aac"],
  [".pcm", "audio/pcm"],
]);

function baseMime(raw: string): string {
  return raw.split(";")[0]?.trim().toLowerCase() ?? "";
}

function sanitizeFilename(rawName: string, fallback: string): string {
  const base = path.basename(rawName || fallback);
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, "_");
  if (/^\.*$/.test(cleaned)) return fallback;
  // The ending decides what kind of file it is, so a long name is cut before it.
  const ext = path.extname(cleaned).slice(0, 12);
  return cleaned.length <= 120 ? cleaned : cleaned.slice(0, 120 - ext.length) + ext;
}

export async function validateUploadFile(
  value: FormDataEntryValue | null,
  kind: "document" | "audio",
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  if (!(value instanceof File)) {
    throw new HttpError(400, "MISSING_FILE", "Attach a file in the file field.");
  }
  if (value.size === 0) {
    throw new HttpError(400, "EMPTY_FILE", "The uploaded file is empty.");
  }
  if (value.size > MAX_FILE_BYTES) {
    throw new HttpError(413, "FILE_TOO_LARGE", "Files must be 4 MB or smaller.");
  }

  const fallbackName = kind === "document" ? "chapter.pdf" : "audio.wav";
  const filename = sanitizeFilename(value.name, fallbackName);
  const ext = path.extname(filename).toLowerCase();
  const mime = baseMime(value.type);

  let contentType = mime;
  if (kind === "document") {
    if (!DOC_MIME_TYPES.has(mime)) {
      const inferred = (mime === "" || mime === "application/octet-stream") ? DOC_EXTENSIONS.get(ext) : undefined;
      if (!inferred) {
        throw new HttpError(
          415,
          "UNSUPPORTED_FILE_TYPE",
          "Upload a PDF, PNG, JPEG, or TIFF file.",
        );
      }
      contentType = inferred;
    } else if (mime === "image/jpg") {
      contentType = "image/jpeg";
    }
  } else {
    const isAllowedAudioMime =
      mime.startsWith("audio/") || mime === "application/ogg" || mime === "video/webm" || mime === "video/mp4";
    if (!isAllowedAudioMime) {
      const inferred = (mime === "" || mime === "application/octet-stream") ? AUDIO_EXTENSIONS.get(ext) : undefined;
      if (!inferred) {
        throw new HttpError(
          415,
          "UNSUPPORTED_FILE_TYPE",
          "Upload a supported audio clip (WAV, MP3, M4A, OGG, Opus, WebM, FLAC, AAC, or PCM).",
        );
      }
      contentType = inferred;
    }
  }

  const arrayBuffer = await value.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new HttpError(413, "FILE_TOO_LARGE", "Files must be 4 MB or smaller.");
  }
  return { buffer, filename, contentType };
}