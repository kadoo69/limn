import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as make } from "@/app/api/citadel/route";
import { GET as read } from "@/app/api/citadel/[id]/route";
import { GET as look, POST as join } from "@/app/api/citadel/[id]/join/route";
import { PUT as room } from "@/app/api/citadel/[id]/room/route";
import { PUT as lamps } from "@/app/api/citadel/[id]/lamps/route";
import { POST as leave } from "@/app/api/citadel/[id]/leave/route";
import { palaceBook } from "@/lib/citadel/book";
import { resetRateLimits } from "@/lib/server/rateLimit";
import type { BookGraph } from "@/lib/types";

const habit = palaceBook(JSON.parse(readFileSync("data/samples/william-james-habit.json", "utf8")) as BookGraph);
const { plan } = habit;
const [first, second] = plan.towers[0].rooms.map((r) => r.nodeId);
const key = (words: string) => ({ object: "key", words });

type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
const ROUTES: [RegExp, string, Handler][] = [
  [/^\/api\/citadel$/, "POST", (req) => make(req)],
  [/^\/api\/citadel\/([^/]+)$/, "GET", read],
  [/^\/api\/citadel\/([^/]+)\/join$/, "GET", look],
  [/^\/api\/citadel\/([^/]+)\/join$/, "POST", join],
  [/^\/api\/citadel\/([^/]+)\/room$/, "PUT", room],
  [/^\/api\/citadel\/([^/]+)\/lamps$/, "PUT", lamps],
  [/^\/api\/citadel\/([^/]+)\/leave$/, "POST", leave],
];

/** One browser: its own storage, its own page, and the real routes behind fetch. */
class Browser {
  readonly kept = new Map<string, string>();
  blocked = false;
  online = true;
  /** The request arrives, but its answer never comes back. */
  deaf = false;
  asked = 0;
  readonly page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  readonly storage = {
    getItem: (k: string) => { this.check(); return this.kept.get(k) ?? null; },
    setItem: (k: string, v: string) => { this.check(); this.kept.set(k, v); },
    removeItem: (k: string) => { this.check(); this.kept.delete(k); },
  };
  private check() {
    if (this.blocked) throw new Error("SecurityError");
  }
  readonly fetch = async (url: string, init: RequestInit) => {
    this.asked += 1;
    if (!this.online) throw new TypeError("offline");
    for (const [pattern, method, handler] of ROUTES) {
      const found = pattern.exec(url);
      if (!found || method !== init.method) continue;
      const res = await handler(new Request(`http://localhost${url}`, init), { params: Promise.resolve({ id: found[1] ?? "" }) });
      if (this.deaf) throw new TypeError("lost");
      return res;
    }
    throw new Error(`No route for ${init.method} ${url}`);
  };
  /** Opens the page anew, as a reload does. */
  async open() {
    vi.stubGlobal("localStorage", this.storage);
    vi.stubGlobal("document", this.page);
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("fetch", this.fetch);
    vi.resetModules();
    const { citadelOf } = await import("@/lib/client/citadel");
    const { palaceOf } = await import("@/lib/client/palace");
    const { passLine } = await import("@/lib/client/passed");
    return { citadel: citadelOf(plan), palaceOf, passLine: (id: string) => passLine(plan.bookId, id) };
  }
}

const settled = (check: () => void) => vi.waitFor(check, { timeout: 3_000, interval: 5 });

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "citadel-"));
  vi.stubEnv("LIMN_CITADEL_DIR", dir);
  resetRateLimits();
});
afterEach(async () => {
  vi.useRealTimers();
  // A look that is still on its way would ask the next test's browser instead of this one's.
  await new Promise((done) => setTimeout(done, 30));
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

describe("a reader alone", () => {
  it("fills a room once its line is read, keeps it across a reload and asks the server nothing", async () => {
    const me = new Browser();
    const { citadel, passLine } = await me.open();
    expect(citadel.fill(first, key("It bends"))).toBeTypeOf("string");
    passLine(first);
    expect(citadel.fill(first, key("It bends"))).toBeNull();
    citadel.recall(first, true);
    const again = (await me.open()).citadel.get();
    expect(again).toMatchObject({ rooms: { [first]: key("It bends") }, shared: null, safe: true, waiting: false });
    expect(again.walk).toEqual([{ nodeId: first, object: "key", due: false }]);
    expect(again.scene.towers[0].rooms[0]).toMatchObject({ object: "key", open: true, lamps: [{ tint: 0, lit: "bright" }] });
    expect(me.asked).toBe(0);
  });

  it("gives React the same state until something changes", async () => {
    const { citadel, passLine } = await new Browser().open();
    const state = citadel.get();
    expect(citadel.get()).toBe(state);
    passLine(first);
    expect(citadel.get()).not.toBe(state);
    expect(citadel.getOnServer()).toBe(citadel.getOnServer());
  });

  it("works with storage blocked, says so, and will not share what it cannot come back to", async () => {
    const me = new Browser();
    me.blocked = true;
    const { citadel, passLine } = await me.open();
    passLine(first);
    expect(citadel.fill(first, key("It bends"))).toBeNull();
    expect(citadel.get()).toMatchObject({ rooms: { [first]: key("It bends") }, safe: false });
    expect(await citadel.share("Asha")).toBeTypeOf("string");
    expect(me.asked).toBe(0);
  });

  it("touches storage once for a line, however often the page scrolls past it", async () => {
    const me = new Browser();
    const { passLine } = await me.open();
    const set = vi.spyOn(me.storage, "setItem");
    const get = vi.spyOn(me.storage, "getItem");
    for (let i = 0; i < 1_000; i += 1) passLine(first);
    expect([set.mock.calls.length, get.mock.calls.length]).toEqual([1, 1]);
  });
});

describe("reading together", () => {
  /** Asha has filled two rooms alone and then shared the book. */
  async function shared() {
    const asha = new Browser();
    const { citadel, passLine } = await asha.open();
    [first, second].forEach(passLine);
    citadel.fill(first, key("It bends"));
    citadel.fill(second, key("It lasts"));
    citadel.recall(first, true);
    const alone = citadel.get();
    expect(await citadel.share("Asha")).toBeNull();
    await settled(() => expect(asha.asked).toBe(3)); // make, join, and one look
    return { asha, citadel, alone, id: citadel.get().shared!.id };
  }
  const onDisk = (id: string) => (JSON.parse(readFileSync(path.join(dir, `${id}.json`), "utf8")) as { people: { rooms: object; lamps: object }[] }).people;

  it("keeps everything when a citadel made alone is shared, and again when its reader leaves", async () => {
    const { citadel, alone } = await shared();
    expect(citadel.get()).toMatchObject({ rooms: alone.rooms, walk: alone.walk, shared: { name: "Asha", tint: 0 }, waiting: false });
    expect(await citadel.leave()).toBeNull();
    expect(citadel.get()).toEqual(alone);
  });

  it("opens a friend's room after the reader has filled their own", async () => {
    const { id } = await shared();
    const { citadel, passLine, palaceOf } = await new Browser().open();
    expect(await citadel.join(id, "Ravi")).toBeNull();
    expect(citadel.get().friends).toEqual([{ name: "Asha", tint: 0, lamps: { [first]: "bright" }, rooms: {} }]);
    passLine(first);
    citadel.fill(first, key("I see it otherwise"));
    await settled(() => expect(citadel.get().friends[0].rooms).toEqual({ [first]: key("It bends") }));
    expect(palaceOf([habit]).get()).toEqual([{ book: habit, scene: citadel.get().scene, with: [{ name: "Asha", tint: 0 }], tint: 1, due: 1 }]);
  });

  it("goes on without a connection and sends later, even after a reload", async () => {
    const { asha, citadel, id } = await shared();
    asha.online = false;
    citadel.fill(first, key("Said offline"));
    citadel.recall(second, true);
    await settled(() => expect(citadel.get()).toMatchObject({ waiting: true, trouble: "offline", rooms: { [first]: key("Said offline") } }));

    const later = (await asha.open()).citadel;
    asha.online = true;
    const stop = later.subscribe(() => {});
    await settled(() => expect(later.get()).toMatchObject({ waiting: false, trouble: null }));
    stop();
    expect(onDisk(id)[0].rooms).toMatchObject({ [first]: key("Said offline") });
    expect(Object.keys(onDisk(id)[0].lamps).sort()).toEqual([first, second].sort());
  });

  it("does not become two people when the answer to joining is lost", async () => {
    const { id } = await shared();
    const ravi = new Browser();
    const { citadel } = await ravi.open();
    ravi.deaf = true;
    expect(await citadel.join(id, "Ravi")).toBeTypeOf("string");
    expect(onDisk(id)).toHaveLength(2);
    ravi.deaf = false;
    expect(await citadel.join(id, "Ravi")).toBeNull();
    expect(onDisk(id)).toHaveLength(2);
  });

  it("looks for news only while the page can be seen", async () => {
    const { asha, citadel } = await shared();
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const stop = citadel.subscribe(() => {});
    await settled(() => expect(asha.asked).toBe(4));
    vi.advanceTimersByTime(30_000);
    await settled(() => expect(asha.asked).toBe(5));
    asha.page.visibilityState = "hidden";
    asha.page.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(600_000);
    asha.page.visibilityState = "visible";
    asha.page.dispatchEvent(new Event("visibilitychange"));
    await settled(() => expect(asha.asked).toBe(6));
    stop();
    vi.advanceTimersByTime(600_000);
    expect(asha.asked).toBe(6);
  });

  it("keeps everything here when the shared citadel is gone", async () => {
    const { citadel, alone, id } = await shared();
    rmSync(path.join(dir, `${id}.json`));
    citadel.recall(second, true);
    await settled(() => expect(citadel.get().trouble).toBe("gone"));
    expect(citadel.get().rooms).toEqual(alone.rooms);
    expect(await citadel.leave()).toBeNull();
    expect(citadel.get()).toMatchObject({ rooms: alone.rooms, shared: null, trouble: null });
  });
});

describe("the palace", () => {
  it("lists only the books begun here, and asks the server nothing", async () => {
    const me = new Browser();
    const { palaceOf, passLine } = await me.open();
    const palace = palaceOf([{ ...habit, title: "Not begun", plan: { ...plan, bookId: "other" } }, habit]);
    expect(palace.get()).toEqual([]);
    passLine(first);
    expect(palace.get().map((b) => [b.book.title, b.with])).toEqual([[habit.title, []]]);
    expect(palace.get()).toBe(palace.get());
    expect(me.asked).toBe(0);
  });

  it("puts chapters the reader added after the shelf, oldest first, so nothing already standing moves", async () => {
    const me = new Browser();
    const own = JSON.parse(readFileSync("data/samples/bacon-essays.json", "utf8")) as BookGraph;
    for (const id of ["own-1", "own-2"]) me.kept.set(`deepread:book:${id}`, JSON.stringify({ ...own, id, title: id }));
    me.kept.set("deepread:shelf", JSON.stringify([{ id: "own-2", title: "Newer", ideas: 12 }, { id: "own-1", title: "Older", ideas: 12 }]));
    for (const id of ["own-1", "own-2"]) me.kept.set(`limn:passed:${id}`, JSON.stringify([own.nodes[0].id]));
    const { palaceOf, passLine } = await me.open();
    passLine(first);
    expect(palaceOf([habit]).get().map((b) => b.book.title)).toEqual([habit.title, "own-1", "own-2"]);
  });
});
