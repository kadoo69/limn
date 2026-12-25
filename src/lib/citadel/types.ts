// Shared shapes of the Citadel. Only types and limits live here, so the server, the page and the drawing can all use them.

import type { BookPage, ConceptNode, Lang, StoryPerson, Topic } from "@/lib/types";

// ---- What the drawing needs.

/** read: a window of a story, whose scene has been read. It is lit by that alone. */
export interface SceneRoom { nodeId: string; title: string; object: string | null; lamps: { tint: number; lit: "bright" | "dim" | "out" }[]; open: boolean; read?: true }
export interface SceneTower { topicId: string; title: string; rooms: SceneRoom[] }
export interface SceneCitadel { bookId: string; kind?: "story"; towers: SceneTower[]; joins: { from: string; to: string }[] }

export type Light = SceneRoom["lamps"][number]["lit"];

// ---- The place, worked out from the book alone.

export interface PlanRoom { nodeId: string; title: string }
/** unread: what a part of a story is called until it has been read, when its own title was not printed in the book. */
export interface PlanTower { topicId: string; title: string; rooms: PlanRoom[]; unread?: string }
export interface Plan { bookId: string; kind?: "story"; towers: PlanTower[]; joins: { from: string; to: string }[] }

// ---- What one person puts in it.

/** The object a reader chose for an idea, and their own words. */
export interface Room { object: string; words: string }

export type Gap = 1 | 3 | 7 | 21;

export interface Lamp {
  /** Days until it is due again. */
  gap: Gap;
  /** The moment the due day begins on the reader's own calendar, in milliseconds. A moment means the same thing on every clock. */
  due: number;
  /** How it burns until that day. "out" is a lamp that has never been lit. */
  glow: Light;
}

export type Rooms = Record<string, Room>;
export type Lamps = Record<string, Lamp>;

export interface Things { rooms: Rooms; lamps: Lamps }

/** Everything one reader has in one citadel. passed: ideas whose line they have read, which never leaves the browser. */
export interface Mine extends Things { passed: string[] }

/** One stop on the walk. */
export interface Step { nodeId: string; object: string; due: boolean }

// ---- What people see of each other.

/** A friend as this reader may see them: every lamp that burns, and only the rooms this reader has filled too. */
export interface Friend { name: string; tint: number; lamps: Record<string, "bright" | "dim">; rooms: Rooms }

/** One person's view of a shared citadel. */
export interface CitadelView { id: string; bookId: string; me: Things & { name: string; tint: number }; friends: Friend[] }

/** What somebody holding the link is told before they join. title is filled for a shared brought book. */
export interface Invitation { bookId: string; names: string[]; full: boolean; title?: string }

/** Only the pages, layout blocks, topics and points of a brought book. No file name and no reader data. */
export interface SharedBook {
  title: string;
  chapter: string;
  language: Lang;
  kind?: "story";
  people?: StoryPerson[];
  pages: BookPage[];
  topics?: Topic[];
  nodes: ConceptNode[];
}

// ---- Requests.

export type MakeCitadel = { bookId: string } | { book: SharedBook };
export interface MadeCitadel { id: string; bookId?: string }
export interface JoinCitadel extends Things { bookId: string; name: string }
export interface PutRoom { nodeId: string; room: Room }
export interface PutLamps { lamps: Lamps }

/** Each person's secret travels in this header and nowhere else. */
export const SECRET_HEADER = "x-citadel-secret";

export const MAX_PEOPLE = 4;
export const MAX_NAME = 24;
export const MIN_WORDS = 3;
export const MAX_WORDS = 280;

/** 128 bits in lower-case hex, because some file systems cannot tell A from a. */
export const CITADEL_ID = /^[0-9a-f]{32}$/;
/** 256 bits. */
export const SECRET = /^[0-9a-f]{64}$/;
/** The name of a paper cut-out. */
export const OBJECT_ID = /^[a-z][a-z0-9-]{0,31}$/;
/** Server-assigned id for a brought book kept beside a shared link. */
export const SHARED_BOOK_ID = /^shared-[0-9a-f]{16}$/;
/** Size cap for a brought book kept beside a shared link. */
export const MAX_SHARED_BOOK_BYTES = 400 * 1024;
