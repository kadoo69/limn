import "server-only";

import type { Lamps, Rooms } from "@/lib/citadel/types";
import type { Marks } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";
import { HttpError } from "../http";
import { redisConfig } from "../redis";
import { fileStore } from "./files";
import { redisStore } from "./redis";

export const SHARING_UNAVAILABLE_MESSAGE = "Reading together is not set up here.";

export interface StoredPerson {
  /** SHA-256 of their secret. The secret itself is never kept. */
  hash: string;
  name: string;
  tint: number;
  rooms: Rooms;
  lamps: Lamps;
  marks?: Marks;
}

export interface StoredCitadel {
  id: string;
  bookId: string;
  made: number;
  /** Last time this citadel was opened or changed, used to expire shared books after 30 days. */
  touched?: number;
  /** Title and valid room ids of a shared brought book, kept here so reads need not load the book file. */
  bookTitle?: string;
  nodeIds?: string[];
  rev?: number;
  people: StoredPerson[];
}

/** Where shared citadels are kept. This is all the rest of the server knows, so a database can take its place. */
export interface CitadelStore {
  /** False when there is no space for another one. */
  add(citadel: StoredCitadel, book?: BookGraph): Promise<boolean>;
  read(id: string): Promise<StoredCitadel | null>;
  readBook(id: string): Promise<BookGraph | null>;
  /**
   * One change at a time for each citadel. work gets the newest copy and says what to keep, where null removes it.
   * If work throws, nothing changes. Resolves to null when there is no such citadel.
   */
  change<T>(id: string, work: (citadel: StoredCitadel) => { keep: StoredCitadel | null; give: T }): Promise<{ give: T } | null>;
}

/** Refuses local file sharing on Vercel, where instances do not share a writable disk. */
export function assertSharingAvailable(): void {
  if (process.env.VERCEL && !redisConfig()) {
    throw new HttpError(503, "SHARING_UNAVAILABLE", SHARING_UNAVAILABLE_MESSAGE);
  }
}

export const citadelStore = (): CitadelStore => {
  const config = redisConfig();
  if (config) return redisStore(config);
  assertSharingAvailable();
  return fileStore();
};
