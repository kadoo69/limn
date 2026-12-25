import { afterEach, describe, expect, it, vi } from "vitest";

const DAY_MS = 24 * 60 * 60 * 1000;

interface StoredDraft {
  id: string;
  at: number;
  value: unknown;
}

class FakeRange {
  constructor(readonly lower: string, readonly upper: string) {}
}

function setupFakeStorage(initial: StoredDraft[]) {
  const rows = new Map<string, StoredDraft>(initial.map((entry) => [entry.id, entry]));
  const session = new Map<string, string>();
  const opened: Array<{ closeCalls: number; onversionchange: (() => void) | null }> = [];
  let cursorCalls = 0;
  let getAllCalls = 0;

  const store = {
    put(entry: StoredDraft) {
      rows.set(entry.id, entry);
      return {};
    },
    delete(key: string | FakeRange) {
      if (key instanceof FakeRange) {
        for (const id of [...rows.keys()]) {
          if (id >= key.lower && id <= key.upper) rows.delete(id);
        }
      } else {
        rows.delete(key);
      }
      return {};
    },
    getAll() {
      getAllCalls += 1;
      return { result: [...rows.values()] };
    },
    openCursor() {
      cursorCalls += 1;
      const items = [...rows.values()];
      let index = 0;
      const req: { result: unknown; onsuccess: (() => void) | null } = { result: null, onsuccess: null };
      const step = (done: () => void) => {
        queueMicrotask(() => {
          if (index < items.length) {
            const item = items[index++];
            req.result = {
              value: item,
              delete: () => {
                rows.delete(item.id);
              },
              continue: () => step(done),
            };
            req.onsuccess?.();
          } else {
            req.result = null;
            req.onsuccess?.();
            done();
          }
        });
      };
      activeTx?.track((done) => step(done));
      return req;
    },
  };

  let activeTx: { track: (run: (done: () => void) => void) => void } | null = null;

  const fakeIndexedDb = {
    open() {
      const db = {
        closeCalls: 0,
        onversionchange: null as (() => void) | null,
        close() {
          db.closeCalls += 1;
        },
        transaction() {
          let pending = 0;
          const tx = {
            oncomplete: null as (() => void) | null,
            onerror: null as (() => void) | null,
            onabort: null as (() => void) | null,
            error: null,
            objectStore: () => store,
          };
          const finish = () => {
            if (pending === 0) tx.oncomplete?.();
          };
          activeTx = {
            track(run) {
              pending += 1;
              run(() => {
                pending -= 1;
                finish();
              });
            },
          };
          queueMicrotask(() => {
            activeTx = null;
            finish();
          });
          return tx;
        },
      };
      opened.push(db);
      const req = {
        result: db,
        error: null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  };

  vi.stubGlobal("indexedDB", fakeIndexedDb);
  vi.stubGlobal("IDBKeyRange", { bound: (lower: string, upper: string) => new FakeRange(lower, upper) });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => session.get(key) ?? null,
    setItem: (key: string, value: string) => void session.set(key, value),
    removeItem: (key: string) => void session.delete(key),
  });

  return {
    rows,
    opened,
    session,
    counts: () => ({ cursorCalls, getAllCalls }),
  };
}

describe("draft storage cleanup", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("uses openCursor in dropDraft without calling getAll and deletes old and matching drafts", async () => {
    const now = Date.now();
    const env = setupFakeStorage([
      { id: "drop-me", at: now, value: { main: true } },
      { id: "drop-me:part:1", at: now, value: { part: 1 } },
      { id: "old-orphan", at: now - 2 * DAY_MS, value: { old: true } },
      { id: "keep-me", at: now, value: { keep: true } },
    ]);
    env.session.set("deepread:adding", "drop-me");

    const { dropDraft } = await import("@/lib/client/storage");
    await dropDraft("drop-me");

    expect(env.counts()).toEqual({ cursorCalls: 1, getAllCalls: 0 });
    expect([...env.rows.keys()]).toEqual(["keep-me"]);
    expect(env.session.has("deepread:adding")).toBe(false);
  });

  it("sweeps old drafts once on first database open and closes on versionchange", async () => {
    const now = Date.now();
    const env = setupFakeStorage([
      { id: "old-orphan", at: now - 2 * DAY_MS, value: { old: true } },
      { id: "recent", at: now, value: { ok: true } },
    ]);

    const { keepDraft } = await import("@/lib/client/storage");
    await keepDraft("first", { step: 1 });
    expect(env.rows.has("old-orphan")).toBe(false);
    expect(env.rows.has("recent")).toBe(true);
    expect(env.rows.has("first")).toBe(true);
    expect(env.counts().cursorCalls).toBe(1);

    await keepDraft("second", { step: 2 });
    expect(env.counts().cursorCalls).toBe(1);

    const db = env.opened[0];
    const closesBefore = db.closeCalls;
    db.onversionchange?.();
    expect(db.closeCalls).toBe(closesBefore + 1);
  });
});
