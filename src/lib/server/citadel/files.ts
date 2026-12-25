import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { CITADEL_ID } from "@/lib/citadel/types";
import type { CitadelStore, StoredCitadel } from "./store";

const MAX_CITADELS = 2_000;
const HOUR_MS = 60 * 60 * 1000;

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

export function fileStore(dir = folder(), max = MAX_CITADELS): CitadelStore {
  /** The only place an id becomes a path. Anything but 32 hex digits stops here. */
  const pathOf = (id: string) => {
    if (!CITADEL_ID.test(id)) throw new Error("Not a citadel id.");
    return path.join(/* turbopackIgnore: true */ dir, `${id}.json`);
  };

  async function read(id: string): Promise<StoredCitadel | null> {
    try {
      return JSON.parse(await readFile(pathOf(id), "utf8")) as StoredCitadel;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  /** Written beside the old copy and then moved over it, so a crash leaves the old one or the new one and never half. */
  async function save(citadel: StoredCitadel) {
    const to = pathOf(citadel.id);
    const beside = `${to}.${randomBytes(6).toString("hex")}.tmp`;
    try {
      const file = await open(beside, "wx", 0o600);
      try {
        await file.writeFile(JSON.stringify(citadel), "utf8");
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
      const now = await read(id);
      if (!now) return null;
      const { keep, give } = work(now);
      if (keep) await save(keep);
      else await rm(pathOf(id), { force: true });
      return { give };
    });

  const ids = async () => (await readdir(dir)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).filter((id) => CITADEL_ID.test(id));

  /** Lets go of citadels that were made and never entered. They hold nobody's things. */
  async function sweep(now: number) {
    for (const id of await ids()) {
      const old = await read(id);
      if (!old || old.people.length > 0 || now - old.made < HOUR_MS) continue;
      // Asked again inside the turn, because somebody may have come in since.
      await change(id, (c) => ({ keep: c.people.length > 0 ? c : null, give: null }));
    }
  }

  return {
    read,
    change,
    add: (citadel) =>
      inTurn(`${dir}:add`, async () => {
        await mkdir(dir, { recursive: true, mode: 0o700 });
        if ((await ids()).length >= max) await sweep(citadel.made);
        if ((await ids()).length >= max) return false;
        await save(citadel);
        return true;
      }),
  };
}
