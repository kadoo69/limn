import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { CITADEL_ID } from "@/lib/citadel/types";
import type { BookGraph } from "@/lib/types";
import type { CitadelStore, StoredCitadel } from "./store";

const MAX_CITADELS = 2_000;
const HOUR_MS = 60 * 60 * 1000;
export const SHARED_BOOK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** LIMN_CITADEL_DIR, or a folder beside the app that git ignores. */
const folder = () => process.env.LIMN_CITADEL_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "citadels");

// On globalThis because routes can be bundled apart, and each bundle would otherwise keep a queue of its own.
// It holds for one server process. Two processes on one folder need the database.
const shared = globalThis as typeof globalThis & { limnCitadelQueues?: Map<string, Promise<void>> };
const queues = (shared.limnCitadelQueues ??= new Map<string, Promise<void>>());

/** Runs work after everything already waiting on the same key. */
async function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const mine = (queues.get(key) ?? Promise.resolve()).then(work);
  const done = mine.then(() => {}, () => {});
  queues.set(key, done);
  try {
    return await mine;
  } finally {
    if (queues.get(key) === done) queues.delete(key);
  }
}

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

/** A shared brought book goes at the latest 30 days after it was last opened. */
const isExpired = (citadel: StoredCitadel, now = Date.now()) =>
  citadel.bookId.startsWith("shared-") && now - (citadel.touched ?? citadel.made) > SHARED_BOOK_TTL_MS;

export function fileStore(dir = folder(), max = MAX_CITADELS): CitadelStore {
  /** The only place an id becomes a path. Anything but 32 hex digits stops here. */
  const pathOf = (id: string) => {
    if (!CITADEL_ID.test(id)) throw new Error("Not a citadel id.");
    return path.join(/* turbopackIgnore: true */ dir, `${id}.json`);
  };

  /** Kept beside the citadel file so live ticks never read or write the book text. */
  const bookPathOf = (id: string) => {
    if (!CITADEL_ID.test(id)) throw new Error("Not a citadel id.");
    return path.join(/* turbopackIgnore: true */ dir, `${id}.book.json`);
  };

  async function readRaw(id: string): Promise<StoredCitadel | null> {
    try {
      return JSON.parse(await readFile(pathOf(id), "utf8")) as StoredCitadel;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async function dropFiles(id: string) {
    await rm(pathOf(id), { force: true });
    await rm(bookPathOf(id), { force: true });
  }

  /** Written beside the old copy and then moved over it, so a crash leaves the old one or the new one and never half. */
  async function saveJson(to: string, value: unknown) {
    const beside = `${to}.${randomBytes(6).toString("hex")}.tmp`;
    try {
      const file = await open(beside, "wx", 0o600);
      try {
        await file.writeFile(JSON.stringify(value), "utf8");
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(beside, to);
    } catch (error) {
      await rm(beside, { force: true }).catch(() => {});
      throw error;
    }
  }

  const change: CitadelStore["change"] = (id, work) =>
    inTurn(pathOf(id), async () => {
      const now = await readRaw(id);
      if (!now) return null;
      if (isExpired(now)) {
        await dropFiles(id);
        return null;
      }
      const { keep, give } = work(now);
      if (keep) await saveJson(pathOf(keep.id), keep);
      else await dropFiles(id);
      return { give };
    });

  async function read(id: string): Promise<StoredCitadel | null> {
    const citadel = await readRaw(id);
    if (!citadel) return null;
    if (!isExpired(citadel)) return citadel;
    // Drop under the per-id queue so a concurrent open is never raced.
    await change(id, (c) => ({ keep: c, give: null }));
    return readRaw(id);
  }

  async function readBook(id: string): Promise<BookGraph | null> {
    const citadel = await read(id);
    if (!citadel) return null;
    try {
      return JSON.parse(await readFile(bookPathOf(id), "utf8")) as BookGraph;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  const ids = async () => (await readdir(dir)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).filter((id) => CITADEL_ID.test(id));

  /** Lets go of citadels that were made and never entered, and shared books past 30 days. */
  async function sweep(now: number) {
    for (const id of await ids()) {
      const old = await readRaw(id);
      if (!old) continue;
      const empty = old.people.length === 0 && now - old.made >= HOUR_MS;
      const expired = isExpired(old, now);
      if (!empty && !expired) continue;
      // Asked again inside the turn, because somebody may have come in since.
      await change(id, (c) => ({
        keep: isExpired(c, now) || (c.people.length === 0 && now - c.made >= HOUR_MS) ? null : c,
        give: null,
      }));
    }
  }

  return {
    read,
    readBook,
    change,
    add: (citadel, book) =>
      inTurn(`${dir}:add`, async () => {
        await mkdir(dir, { recursive: true, mode: 0o700 });
        // Whoever shares a book also clears away the ones whose 30 days are over.
        if (book || (await ids()).length >= max) await sweep(citadel.made);
        if ((await ids()).length >= max) return false;
        if (book) {
          try {
            await saveJson(bookPathOf(citadel.id), book);
            await saveJson(pathOf(citadel.id), citadel);
          } catch (error) {
            await dropFiles(citadel.id);
            throw error;
          }
        } else {
          await saveJson(pathOf(citadel.id), citadel);
        }
        return true;
      }),
  };
}
