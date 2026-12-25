import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as make } from "@/app/api/citadel/route";
import { GET as read } from "@/app/api/citadel/[id]/route";
import { GET as look, POST as join } from "@/app/api/citadel/[id]/join/route";
import { POST as leave } from "@/app/api/citadel/[id]/leave/route";
import { GET as live } from "@/app/api/citadel/[id]/live/route";
import { GET as getMarks, PUT as putMarks } from "@/app/api/citadel/[id]/marks/route";
import { PUT as putPlace } from "@/app/api/citadel/[id]/place/route";
import { POST as translatePost } from "@/app/api/translate/route";
import { palaceBook } from "@/lib/citadel/book";
import { SECRET_HEADER } from "@/lib/citadel/types";
import { createSseParser } from "@/lib/client/togetherStream";
import { fileStore } from "@/lib/server/citadel/files";
import type { StoredCitadel } from "@/lib/server/citadel/store";
import { resetRateLimits } from "@/lib/server/rateLimit";
import { togetherHub } from "@/lib/server/together/hub";
import {
  MAX_HIGHLIGHTS, MAX_NOTE, MAX_NOTES, MAX_QUOTE,
  type Highlight, type LiveEvent, type MarksChange, type PageNote, type PageView, type Place,
} from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";

const habit = palaceBook(JSON.parse(readFileSync("data/samples/william-james-habit.json", "utf8")) as BookGraph);
const { plan } = habit;
const BOOK = plan.bookId;
const [ASHA, RAVI, PRIYA, DEV] = ["a".repeat(64), "b".repeat(64), "c".repeat(64), "d".repeat(64)];

type RouteHandler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

const ROUTES: [RegExp, string, RouteHandler][] = [
  [/^\/api\/citadel$/, "POST", (req) => make(req)],
  [/^\/api\/citadel\/([^/]+)$/, "GET", read],
  [/^\/api\/citadel\/([^/]+)\/join$/, "GET", look],
  [/^\/api\/citadel\/([^/]+)\/join$/, "POST", join],
  [/^\/api\/citadel\/([^/]+)\/leave$/, "POST", leave],
  [/^\/api\/citadel\/([^/]+)\/live$/, "GET", live],
  [/^\/api\/citadel\/([^/]+)\/marks$/, "GET", getMarks],
  [/^\/api\/citadel\/([^/]+)\/marks$/, "PUT", putMarks],
  [/^\/api\/citadel\/([^/]+)\/place$/, "PUT", putPlace],
];

const mark = (id: string, quote = "Habit sticks", cell = "1-0", start = 0, end = 5): Highlight => ({
  id, cell, start, end, quote,
});

const note = (id: string, text = "Good point", at = "1-0/0", to: string | null = null): PageNote => ({
  id, at, line: "Plasticity means yielding slowly.", text, tint: 0, to,
});

let dir: string;
const cleanups: (() => void | Promise<void>)[] = [];
const ORIGINAL_KEY = process.env.SARVAM_API_KEY;

function track(fn: () => void | Promise<void>) {
  cleanups.push(fn);
}

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "together-"));
  vi.stubEnv("LIMN_CITADEL_DIR", dir);
  resetRateLimits();
});

afterEach(async () => {
  vi.useRealTimers();
  while (cleanups.length > 0) {
    const fn = cleanups.pop();
    try {
      await fn?.();
    } catch {
      // Already cleaned up.
    }
  }
  await new Promise((done) => setTimeout(done, 20));
  if (ORIGINAL_KEY === undefined) delete process.env.SARVAM_API_KEY;
  else process.env.SARVAM_API_KEY = ORIGINAL_KEY;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

async function callRoute(
  handler: RouteHandler,
  id: string,
  method: string,
  secret: string | null,
  body?: unknown,
  extraHeaders?: Record<string, string>,
) {
  const headers: Record<string, string> = { ...(extraHeaders ?? {}) };
  if (secret) headers[SECRET_HEADER] = secret;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await handler(
    new Request(`http://localhost/api/citadel/${id}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
  const text = await res.text();
  return { status: res.status, text, json: text ? (JSON.parse(text) as unknown) : null };
}

async function makeCitadelId(): Promise<string> {
  const res = await make(
    new Request("http://localhost/api/citadel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bookId: BOOK }),
    }),
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

const joinAs = (id: string, secret: string, name: string) =>
  callRoute(join, id, "POST", secret, { bookId: BOOK, name, rooms: {}, lamps: {} });

async function openLiveStream(id: string, secret: string) {
  const controller = new AbortController();
  const res = await live(
    new Request(`http://localhost/api/citadel/${id}/live`, {
      method: "GET",
      headers: { [SECRET_HEADER]: secret },
      signal: controller.signal,
    }),
    { params: Promise.resolve({ id }) },
  );
  expect(res.status).toBe(200);
  const reader = res.body!.getReader();
  const parser = createSseParser();
  const pending: LiveEvent[] = [];
  const rawChunks: string[] = [];
  const rawDecoder = new TextDecoder();

  const close = async () => {
    controller.abort();
    await reader.cancel().catch(() => {});
  };
  track(close);

  return {
    res,
    rawChunks,
    close,
    async next(): Promise<LiveEvent> {
      while (pending.length === 0) {
        const { value, done } = await reader.read();
        if (done) {
          pending.push(...parser.end());
          if (pending.length === 0) throw new Error("SSE stream closed before next event.");
          break;
        }
        if (value) {
          rawChunks.push(rawDecoder.decode(value, { stream: true }));
          pending.push(...parser.push(value));
        }
      }
      return pending.shift()!;
    },
  };
}

/** One simulated browser with isolated localStorage, visibility, online state, and real API routes. */
class Browser {
  readonly kept = new Map<string, string>();
  blocked = false;
  online = true;
  readonly page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  readonly win = new EventTarget();
  readonly requests: { method: string; url: string; body?: unknown }[] = [];
  private activeDrops: (() => void)[] = [];

  readonly storage = {
    getItem: (k: string) => {
      this.check();
      return this.kept.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      this.check();
      this.kept.set(k, v);
    },
    removeItem: (k: string) => {
      this.check();
      this.kept.delete(k);
    },
  };

  private check() {
    if (this.blocked) throw new Error("SecurityError");
  }

  dropLiveStreams() {
    while (this.activeDrops.length > 0) this.activeDrops.pop()?.();
  }

  readonly fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init.method ?? "GET").toUpperCase();
    const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    this.requests.push({ method, url, body });
    if (!this.online) throw new TypeError("offline");

    for (const [pattern, routeMethod, handler] of ROUTES) {
      const found = pattern.exec(url);
      if (!found || routeMethod !== method) continue;

      if (url.endsWith("/live")) {
        const upstreamAbort = new AbortController();
        const combined = init.signal ? AbortSignal.any([init.signal, upstreamAbort.signal]) : upstreamAbort.signal;
        const res = await handler(new Request(`http://localhost${url}`, { ...init, signal: combined }), {
          params: Promise.resolve({ id: found[1] ?? "" }),
        });
        if (!res.ok || !res.body) return res;

        const upstreamReader = res.body.getReader();
        let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
        const drop = () => {
          upstreamAbort.abort();
          upstreamReader.cancel().catch(() => {});
          try {
            streamController?.error(new TypeError("connection dropped"));
          } catch {
            // Stream already closed.
          }
        };
        this.activeDrops.push(drop);

        const wrapped = new ReadableStream<Uint8Array>({
          start(controller) {
            streamController = controller;
          },
          async pull(controller) {
            try {
              const { value, done } = await upstreamReader.read();
              if (done) {
                controller.close();
                return;
              }
              if (value) controller.enqueue(value);
            } catch (err) {
              try {
                controller.error(err);
              } catch {
                // Already errored.
              }
            }
          },
          cancel() {
            upstreamAbort.abort();
            return upstreamReader.cancel();
          },
        });
        return new Response(wrapped, { status: res.status, headers: res.headers });
      }

      return handler(new Request(`http://localhost${url}`, init), {
        params: Promise.resolve({ id: found[1] ?? "" }),
      });
    }
    throw new Error(`No route for ${method} ${url}`);
  };

  async load() {
    vi.stubGlobal("localStorage", this.storage);
    vi.stubGlobal("document", this.page);
    vi.stubGlobal("window", this.win);
    vi.stubGlobal("fetch", this.fetch);
    vi.resetModules();
    return import("@/lib/client/together");
  }
}

describe("reading together", () => {
  it("shows a friend's highlight live, emits page on join/leave, reads older files, and never leaks secrets or hashes", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");

    const raviStream = await openLiveStream(id, RAVI);
    expect(raviStream.res.headers.get("content-type")).toContain("text/event-stream");
    expect(raviStream.res.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(raviStream.res.headers.get("x-accel-buffering")).toBe("no");

    const initial = await raviStream.next();
    expect(initial.type).toBe("page");
    if (initial.type !== "page") throw new Error("Expected page");
    expect(initial.view.mates).toHaveLength(1);
    expect(initial.view.mates[0].key).toMatch(/^[0-9a-f]{16}$/);

    const put = await callRoute(putMarks, id, "PUT", ASHA, {
      put: { highlight: mark("h1", "  Organic matter  ", "1-0", 0, 14) },
    } satisfies MarksChange);
    expect(put.status).toBe(200);
    expect((put.json as { rev: number }).rev).toBeGreaterThan(initial.view.rev);

    const updated = await raviStream.next();
    expect(updated.type).toBe("marks");
    if (updated.type !== "marks") throw new Error("Expected marks");
    expect(updated.key).toBe(initial.view.mates[0].key);
    expect(updated.rev).toBe((put.json as { rev: number }).rev);
    expect(updated.change).toEqual({ put: { highlight: mark("h1", "Organic matter", "1-0", 0, 14) } });

    // Joining and leaving both emit a new page event to connected friends.
    await joinAs(id, PRIYA, "Priya");
    const afterJoin = await raviStream.next();
    expect(afterJoin.type).toBe("page");
    if (afterJoin.type !== "page") throw new Error("Expected page");
    expect(afterJoin.view.mates.map((m) => m.name)).toEqual(["Asha", "Priya"]);

    await callRoute(leave, id, "POST", PRIYA, {});
    const afterLeave = await raviStream.next();
    expect(afterLeave.type).toBe("page");
    if (afterLeave.type !== "page") throw new Error("Expected page");
    expect(afterLeave.view.mates.map((m) => m.name)).toEqual(["Asha"]);

    const snapshot = await callRoute(getMarks, id, "GET", RAVI);
    expect(snapshot.status).toBe(200);

    // Secrets never appear on disk or on the wire, and stored hashes never appear in answers.
    const [file] = readdirSync(dir);
    const disk = readFileSync(path.join(dir, file), "utf8");
    const stored = JSON.parse(disk) as StoredCitadel;
    const wire = [put.text, snapshot.text, ...raviStream.rawChunks];
    for (const secret of [ASHA, RAVI, PRIYA]) {
      expect(disk).not.toContain(secret);
      for (const text of wire) expect(text).not.toContain(secret);
    }
    for (const person of stored.people) {
      for (const text of wire) expect(text).not.toContain(person.hash);
    }

    // Older files without rev or marks stay readable.
    const legacy: StoredCitadel = {
      id: stored.id,
      bookId: stored.bookId,
      made: stored.made,
      people: stored.people.map(({ hash, name, tint, rooms, lamps }) => ({ hash, name, tint, rooms, lamps })),
    };
    writeFileSync(path.join(dir, file), JSON.stringify(legacy), "utf8");
    const legacyPage = await callRoute(getMarks, id, "GET", RAVI);
    expect(legacyPage.status).toBe(200);
    expect((legacyPage.json as PageView).rev).toBe(0);
    expect((legacyPage.json as PageView).me.highlights).toEqual([]);
  });

  it("drops only your own marks and removes replies when their parent note goes", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");

    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { highlight: mark("h1") } })).status).toBe(200);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { note: note("n1", "  Parent note  ") } })).status).toBe(200);
    // Replies must point to a note that exists on this link.
    expect((await callRoute(putMarks, id, "PUT", RAVI, { put: { note: note("bad", "Orphan", "1-0/0", "missing") } })).status).toBe(400);
    expect((await callRoute(putMarks, id, "PUT", RAVI, { put: { note: note("n2", "Reply", "1-0/0", "n1") } })).status).toBe(200);

    // Ravi cannot drop Asha's highlight or note.
    expect((await callRoute(putMarks, id, "PUT", RAVI, { drop: { highlight: "h1" } })).status).toBe(403);
    expect((await callRoute(putMarks, id, "PUT", RAVI, { drop: { note: "n1" } })).status).toBe(403);

    const before = (await callRoute(getMarks, id, "GET", RAVI)).json as PageView;
    expect(before.mates[0].highlights.map((h) => h.id)).toEqual(["h1"]);
    expect(before.mates[0].notes).toEqual([note("n1", "Parent note")]);
    expect(before.me.notes.map((n) => n.id)).toEqual(["n2"]);

    // When Asha drops her note, Ravi's reply goes with it.
    expect((await callRoute(putMarks, id, "PUT", ASHA, { drop: { note: "n1" } })).status).toBe(200);
    const after = (await callRoute(getMarks, id, "GET", RAVI)).json as PageView;
    expect(after.mates[0].notes).toEqual([]);
    expect(after.me.notes).toEqual([]);

    // Dropping own highlight works and repeating it is harmless.
    expect((await callRoute(putMarks, id, "PUT", ASHA, { drop: { highlight: "h1" } })).status).toBe(200);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { drop: { highlight: "h1" } })).status).toBe(200);
  });

  it("enforces mark bounds, fits four full readers, and refuses over-limit marks", async () => {
    const id = await makeCitadelId();
    for (const [secret, name] of [[ASHA, "Asha"], [RAVI, "Ravi"], [PRIYA, "Priya"], [DEV, "Dev"]] as const) {
      expect((await joinAs(id, secret, name)).status).toBe(200);
    }

    // Bad shapes and lengths are rejected.
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { highlight: mark("h1", "ok", "1-0", 5, 5) } })).status).toBe(400);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { highlight: mark("../bad") } })).status).toBe(400);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { highlight: mark("h1", "x".repeat(MAX_QUOTE + 1)) } })).status).toBe(400);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { note: note("n1", "x".repeat(MAX_NOTE + 1)) } })).status).toBe(400);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { note: note("n1", "   ") } })).status).toBe(400);

    // Seed all four people one mark shy of MAX_HIGHLIGHTS and MAX_NOTES using 3-byte Indic text.
    const store = fileStore(dir);
    const bigQuote = "अ".repeat(MAX_QUOTE);
    const bigText = "अ".repeat(MAX_NOTE);
    await store.change(id, (citadel) => ({
      keep: {
        ...citadel,
        people: citadel.people.map((p, idx) => ({
          ...p,
          marks: {
            highlights: Array.from({ length: MAX_HIGHLIGHTS - 1 }, (_, i) => mark(`h${idx}-${i}`, bigQuote, "1-0", 0, 1200)),
            notes: Array.from({ length: MAX_NOTES - 1 }, (_, i) => ({
              id: `n${idx}-${i}`, at: "1-0/0", line: bigQuote, text: bigText, tint: idx, to: null,
            })),
          },
        })),
      },
      give: null,
    }));

    // All four people fit their final highlight and note within the file size cap.
    for (const [idx, secret] of [ASHA, RAVI, PRIYA, DEV].entries()) {
      expect((await callRoute(putMarks, id, "PUT", secret, { put: { highlight: mark(`h${idx}-last`, bigQuote, "1-0", 0, 1200) } })).status).toBe(200);
      expect((await callRoute(putMarks, id, "PUT", secret, {
        put: { note: { id: `n${idx}-last`, at: "1-0/0", line: bigQuote, text: bigText, tint: idx, to: null } },
      })).status).toBe(200);
    }

    // One past MAX_HIGHLIGHTS or MAX_NOTES is refused.
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { highlight: mark("h-over", "x") } })).status).toBe(400);
    expect((await callRoute(putMarks, id, "PUT", ASHA, { put: { note: note("n-over", "x") } })).status).toBe(400);

  }, 20_000);

  it("lets two people behind one address move 4 times a second, and stops abuse", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");
    const placeBody: Place = { part: "t1", at: "1-0/0", writing: null };
    for (let i = 0; i < 80; i += 1) {
      const res = await callRoute(putPlace, id, "PUT", i % 2 === 0 ? ASHA : RAVI, placeBody, { "x-forwarded-for": "10.0.0.5" });
      expect(res.status).toBe(200);
    }
    let blocked = false;
    for (let i = 0; i < 30; i += 1) {
      const res = await callRoute(putPlace, id, "PUT", ASHA, placeBody, { "x-forwarded-for": "10.0.0.5" });
      if (res.status === 429) {
        blocked = true;
        break;
      }
    }
    expect(blocked).toBe(true);
  });

  it("clears presence only when a person's last stream closes, sends place only to others, and never stores it", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");

    const ravi = await openLiveStream(id, RAVI);
    const raviInit = await ravi.next();
    expect(raviInit.type).toBe("page");
    if (raviInit.type !== "page") throw new Error("Expected page");
    const ashaKey = raviInit.view.mates[0].key;
    expect(raviInit.view.mates[0].place).toBeNull();

    const ashaTab1 = await openLiveStream(id, ASHA);
    await ashaTab1.next();
    expect(await ravi.next()).toEqual({ type: "place", key: ashaKey, place: { part: null, at: null, writing: null } });

    const ashaTab2 = await openLiveStream(id, ASHA);
    await ashaTab2.next();

    const moved: Place = { part: "topic-1", at: "2-1/3", writing: "2-1/3" };
    const placeRes = await callRoute(putPlace, id, "PUT", ASHA, moved);
    expect(placeRes.status).toBe(200);
    expect(placeRes.json).toEqual({});
    expect(await ravi.next()).toEqual({ type: "place", key: ashaKey, place: moved });

    // Asha's own second tab does not receive Asha's place; the next event on Tab 2 is Ravi's place.
    const raviPlace: Place = { part: "topic-1", at: "1-0/1", writing: null };
    await callRoute(putPlace, id, "PUT", RAVI, raviPlace);
    const tab2Next = await ashaTab2.next();
    expect(tab2Next).toEqual({ type: "place", key: raviInit.view.me.key, place: raviPlace });

    // Presence is never persisted to disk.
    const disk = readFileSync(path.join(dir, `${id}.json`), "utf8");
    expect(disk).not.toContain("2-1/3");

    // Closing Tab 1 keeps Asha present because Tab 2 is still open.
    await ashaTab1.close();
    const midView = (await callRoute(getMarks, id, "GET", RAVI)).json as PageView;
    expect(midView.mates[0].place).toEqual(moved);

    // Closing Tab 2 (Asha's last stream) immediately clears presence to null.
    await ashaTab2.close();
    expect(await ravi.next()).toEqual({ type: "place", key: ashaKey, place: null });
    const endView = (await callRoute(getMarks, id, "GET", RAVI)).json as PageView;
    expect(endView.mates[0].place).toBeNull();
  });

  it("survives SSE chunks cut anywhere (including mid-UTF-8) and keeps snapshot identity stable", async () => {
    const id = "1".repeat(32);
    const browser = new Browser();
    browser.kept.set(`limn:citadel:${BOOK}`, JSON.stringify({
      rooms: {},
      lamps: {},
      unsent: false,
      shared: { id, secret: ASHA, name: "Asha", tint: 0, friends: [] },
    }));

    const pageEvent: LiveEvent = {
      type: "page",
      view: {
        rev: 1,
        bookId: BOOK,
        me: { key: "aaaa1111aaaa1111", name: "Asha", tint: 0, highlights: [], notes: [] },
        mates: [{
          key: "bbbb2222bbbb2222",
          name: "Ravi",
          tint: 1,
          highlights: [mark("h1", "नमस्ते दुनिया")],
          notes: [],
          place: null,
        }],
      },
    };
    const placeEvent: LiveEvent = {
      type: "place",
      key: "bbbb2222bbbb2222",
      place: { part: "p1", at: "2-1/0", writing: null },
    };
    const payload = new TextEncoder().encode(
      `data: ${JSON.stringify(pageEvent)}\r\n\r\n: keep-alive\n\ndata: ${JSON.stringify(placeEvent)}\n\n`,
    );

    vi.stubGlobal("localStorage", browser.storage);
    vi.stubGlobal("document", browser.page);
    vi.stubGlobal("window", browser.win);
    vi.stubGlobal("fetch", async () => {
      let offset = 0;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (offset >= payload.length) return;
          // Slice 3 bytes at a time to cut across multi-byte UTF-8, JSON, and CRLF boundaries.
          controller.enqueue(payload.slice(offset, offset + 3));
          offset += 3;
        },
      });
      return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
    });
    vi.resetModules();

    const { togetherOf } = await import("@/lib/client/together");
    const together = togetherOf(plan);
    expect(together.getOnServer()).toBe(together.getOnServer());
    const initial = together.get();
    expect(together.get()).toBe(initial);

    const close = together.open();
    track(close);

    await vi.waitFor(() => {
      expect(together.get().mates[0]?.place?.at).toBe("2-1/0");
    });
    const settled = together.get();
    expect(settled.mates[0].highlights[0].quote).toBe("नमस्ते दुनिया");
    expect(together.get()).toBe(settled);
  });

  it("never sends alone highlights, waits 3 s before away, sends offline changes once in order, and skips 4xx", async () => {
    const browser = new Browser();
    const { togetherOf } = await browser.load();
    const together = togetherOf(plan);

    const hAlone = mark("h-alone", "Made alone");
    together.highlight(hAlone);
    expect(together.get().highlights).toEqual([hAlone]);
    expect(browser.kept.get(`limn:highlights:${BOOK}`)).toContain("h-alone");

    const close = together.open();
    track(close);
    expect(await together.start("Asha")).toBeNull();
    await vi.waitFor(() => expect(together.get().me?.key).toMatch(/^[0-9a-f]{16}$/));

    const id = together.get().id!;
    const secret = (JSON.parse(browser.kept.get(`limn:citadel:${BOOK}`)!) as { shared: { secret: string } }).shared.secret;
    expect(browser.requests.filter((r) => r.url.endsWith("/marks"))).toHaveLength(0);

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    browser.online = false;
    browser.dropLiveStreams();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(together.get().phase).toBe("live");
    await vi.advanceTimersByTimeAsync(2_200);
    expect(together.get().phase).toBe("away");

    // While away, queue an invalid 4xx note followed by a valid shared highlight.
    const badReply = note("n-bad", "Bad reply", "1-0/0", "nonexistent");
    const hAway = mark("h-away", "Made while away");
    together.putNote(badReply);
    together.highlight(hAway);

    expect(together.get().highlights).toEqual([hAlone, hAway]);
    expect(browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks"))).toHaveLength(0);

    // Coming back online reconnects at once, drops the 4xx, and sends hAway exactly once.
    browser.online = true;
    browser.win.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(100);
    vi.useRealTimers();

    await vi.waitFor(() => {
      const puts = browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks"));
      expect(puts).toHaveLength(2);
      expect(together.get().phase).toBe("live");
      expect(together.get().notes).toEqual([]);
    }, { timeout: 4_000 });

    const markPuts = browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks"));
    expect(markPuts.map((r) => r.body)).toEqual([{ put: { note: badReply } }, { put: { highlight: hAway } }]);

    const serverView = (await callRoute(getMarks, id, "GET", secret)).json as PageView;
    expect(serverView.me.highlights).toEqual([hAway]);
    expect(serverView.me.notes).toEqual([]);
    expect(together.get().highlights).toEqual([hAlone, hAway]);
  });

  it("orders waitingIn by book cell, tracks opened up to 400, throttles at(), and marks gone on 404", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");
    await callRoute(putMarks, id, "PUT", RAVI, { put: { note: note("r-late", "Later note", "1-10/0") } });
    await callRoute(putMarks, id, "PUT", RAVI, { put: { note: note("r-early", "Earlier note", "1-2/0") } });

    const browser = new Browser();
    const { togetherOf, waitingIn } = await browser.load();

    // No link for this book: null immediately with zero network requests.
    expect(await waitingIn(BOOK)).toBeNull();
    expect(browser.requests).toHaveLength(0);

    browser.kept.set(`limn:citadel:${BOOK}`, JSON.stringify({
      rooms: {},
      lamps: {},
      unsent: false,
      shared: { id, secret: ASHA, name: "Asha", tint: 0, friends: [] },
    }));

    expect(await waitingIn(BOOK)).toEqual({ bookId: BOOK, count: 2, names: ["Ravi"], at: "1-2/0" });
    expect(browser.requests.filter((r) => r.method === "GET" && r.url.endsWith("/marks"))).toHaveLength(1);

    const together = togetherOf(plan);
    const close = together.open();
    track(close);
    await vi.waitFor(() => expect(together.get().mates).toHaveLength(1));

    // Opening a note persists under limn:opened:<id> and updates waitingIn.
    together.openNote("r-early");
    expect(JSON.parse(browser.kept.get(`limn:opened:${id}`)!)).toEqual(["r-early"]);
    expect(await waitingIn(BOOK)).toEqual({ bookId: BOOK, count: 1, names: ["Ravi"], at: "1-10/0" });
    for (let i = 0; i < 405; i += 1) together.openNote(`old-${i}`);
    expect(together.get().opened).toHaveLength(400);

    // at() sends nothing when nobody else is here.
    together.at({ part: "t1", at: "1-0/0", writing: null });
    expect(browser.requests.filter((r) => r.url.endsWith("/place"))).toHaveLength(0);

    // Connect Ravi so someone else is present, then verify hidden suppression and 3/s last-one-wins throttle.
    const raviStream = await openLiveStream(id, RAVI);
    await raviStream.next();
    await vi.waitFor(() => expect(together.get().mates[0].place).not.toBeNull());
    await new Promise((done) => setTimeout(done, 10));

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const countPlaces = () => browser.requests.filter((r) => r.url.endsWith("/place"));
    const beforeCount = countPlaces().length;

    browser.page.visibilityState = "hidden";
    browser.page.dispatchEvent(new Event("visibilitychange"));
    together.at({ part: "t1", at: "1-0/99", writing: null });
    await vi.advanceTimersByTimeAsync(500);
    expect(countPlaces().length).toBe(beforeCount);

    browser.page.visibilityState = "visible";
    browser.page.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(400);
    const burstStart = countPlaces().length;

    for (let i = 0; i < 10; i += 1) {
      together.at({ part: "t1", at: `2-0/${i}`, writing: null });
      await vi.advanceTimersByTimeAsync(20);
    }
    await vi.advanceTimersByTimeAsync(800);
    const sent = countPlaces().slice(burstStart);
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent.length).toBeLessThanOrEqual(3);
    expect((sent[sent.length - 1].body as Place).at).toBe("2-0/9");

    // 404 on reconnect transitions phase to "gone".
    vi.useRealTimers();
    await new Promise((done) => setTimeout(done, 20));
    await raviStream.close();
    rmSync(path.join(dir, `${id}.json`));
    browser.dropLiveStreams();
    await new Promise((done) => setTimeout(done, 10));
    browser.win.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(together.get().phase).toBe("gone"));
  });

  it("checks alone highlights purely, survives throwing storage, and auto-detects source language in /api/translate", async () => {
    const browser = new Browser();
    browser.blocked = true;
    const { checkHighlights, togetherOf } = await browser.load();

    const many = Array.from({ length: MAX_HIGHLIGHTS + 20 }, (_, i) => mark(`h-${i}`, "ok"));
    expect(checkHighlights(many)).toHaveLength(MAX_HIGHLIGHTS);
    expect(checkHighlights([
      "bad",
      { id: "a", cell: "1-0", start: 4, end: 4, quote: "equal" },
      { id: "b", cell: "1-0", start: -1, end: 2, quote: "neg" },
      { id: "c", cell: "1-0", start: 0, end: 2, quote: "   " },
      mark("good", "  kept  "),
      mark("good", "dup"),
    ])).toEqual([mark("good", "kept")]);

    const together = togetherOf(plan);
    together.highlight(mark("m1", "Survives blocked storage"));
    expect(together.get().highlights).toEqual([mark("m1", "Survives blocked storage")]);
    together.unhighlight("m1");
    expect(together.get().highlights).toEqual([]);

    // /api/translate accepts free text without `from` and asks Mayura for "auto" detection.
    process.env.SARVAM_API_KEY = "sk-live-test";
    let sentBody: Record<string, unknown> | null = null;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(JSON.stringify({ request_id: "tr1", translated_text: "A friend's note" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }));

    const res = await translatePost(
      new Request("http://localhost/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
        body: JSON.stringify({ text: "मित्र की टिप्पणी", to: "en-IN" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ text: "A friend's note" });
    expect(sentBody).toMatchObject({ source_language_code: "auto", target_language_code: "en-IN" });

    const badLang = await translatePost(
      new Request("http://localhost/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
        body: JSON.stringify({ text: "Hello", to: "fr-FR" }),
      }),
    );
    expect(badLang.status).toBe(400);
  });

  it("applies sequential marks deltas without fetching marks, and fetches GET marks once on a rev gap", async () => {
    const id = "2".repeat(32);
    const ashaKey = "aaaa1111aaaa1111";
    const raviKey = "bbbb2222bbbb2222";
    const browser = new Browser();
    browser.kept.set(`limn:citadel:${BOOK}`, JSON.stringify({
      rooms: {},
      lamps: {},
      unsent: false,
      shared: { id, secret: ASHA, name: "Asha", tint: 0, friends: [] },
    }));

    const encoder = new TextEncoder();
    let sseController: ReadableStreamDefaultController<Uint8Array> | null = null;
    const pushEvent = (event: LiveEvent) => {
      sseController?.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
    };
    let marksGets = 0;

    vi.stubGlobal("localStorage", browser.storage);
    vi.stubGlobal("document", browser.page);
    vi.stubGlobal("window", browser.win);
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      if (url.endsWith("/live")) {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            sseController = controller;
          },
        });
        return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
      }
      if (method === "GET" && url.endsWith("/marks")) {
        marksGets += 1;
        const view: PageView = {
          rev: 4,
          bookId: BOOK,
          me: { key: ashaKey, name: "Asha", tint: 0, highlights: [mark("h-me", "Caught up")], notes: [] },
          mates: [{
            key: raviKey,
            name: "Ravi",
            tint: 1,
            highlights: [mark("h2", "Sequential"), mark("h3", "Missed"), mark("h4", "After gap")],
            notes: [],
            place: null,
          }],
        };
        return new Response(JSON.stringify(view), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error(`Unexpected fetch ${method} ${url}`);
    });
    vi.resetModules();

    const { togetherOf } = await import("@/lib/client/together");
    const together = togetherOf(plan);
    const close = together.open();
    track(close);

    await vi.waitFor(() => expect(sseController).not.toBeNull());
    pushEvent({
      type: "page",
      view: {
        rev: 1,
        bookId: BOOK,
        me: { key: ashaKey, name: "Asha", tint: 0, highlights: [], notes: [] },
        mates: [{ key: raviKey, name: "Ravi", tint: 1, highlights: [], notes: [], place: null }],
      },
    });
    await vi.waitFor(() => expect(together.get().mates).toHaveLength(1));

    // Exact next rev (2) applies locally with zero GET /marks requests.
    pushEvent({ type: "marks", key: raviKey, rev: 2, change: { put: { highlight: mark("h2", "Sequential") } } });
    await vi.waitFor(() => expect(together.get().mates[0]?.highlights).toEqual([mark("h2", "Sequential")]));
    expect(marksGets).toBe(0);

    // Skipping rev 3 triggers one GET /marks resync that catches up both me and mates.
    pushEvent({ type: "marks", key: raviKey, rev: 4, change: { put: { highlight: mark("h4", "After gap") } } });
    await vi.waitFor(() => {
      expect(together.get().mates[0]?.highlights.map((h) => h.id)).toEqual(["h2", "h3", "h4"]);
      expect(together.get().highlights.map((h) => h.id)).toEqual(["h-me"]);
    });
    expect(marksGets).toBe(1);

    // Next sequential rev (5) applies cleanly without another GET /marks.
    pushEvent({ type: "marks", key: raviKey, rev: 5, change: { drop: { highlight: "h2" } } });
    await vi.waitFor(() => expect(together.get().mates[0]?.highlights.map((h) => h.id)).toEqual(["h3", "h4"]));
    expect(marksGets).toBe(1);
  });

  it("updates the sender's second tab via marks delta and sends page when a dropped note removes a friend's reply", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");

    const raviStream = await openLiveStream(id, RAVI);
    const raviInit = await raviStream.next();
    expect(raviInit.type).toBe("page");
    if (raviInit.type !== "page") throw new Error("Expected page");
    const ashaKey = raviInit.view.mates[0].key;
    const raviKey = raviInit.view.me.key;

    const browser = new Browser();
    browser.kept.set(`limn:citadel:${BOOK}`, JSON.stringify({
      rooms: {},
      lamps: {},
      unsent: false,
      shared: { id, secret: ASHA, name: "Asha", tint: 0, friends: [] },
    }));

    const tab1 = (await browser.load()).togetherOf(plan);
    track(tab1.open());
    await vi.waitFor(() => expect(tab1.get().mates).toHaveLength(1));
    expect(await raviStream.next()).toEqual({ type: "place", key: ashaKey, place: { part: null, at: null, writing: null } });

    const tab2 = (await browser.load()).togetherOf(plan);
    track(tab2.open());
    await vi.waitFor(() => expect(tab2.get().mates).toHaveLength(1));
    expect(tab2.get().highlights).toEqual([]);

    const getsBefore = browser.requests.filter((r) => r.method === "GET" && r.url.endsWith("/marks")).length;
    const hTab1 = mark("h-tab1", "From first tab");
    tab1.highlight(hTab1);

    await vi.waitFor(() => expect(tab2.get().highlights).toEqual([hTab1]));
    expect(tab1.get().highlights).toEqual([hTab1]);
    const raviMark = await raviStream.next();
    expect(raviMark).toMatchObject({ type: "marks", key: ashaKey, change: { put: { highlight: hTab1 } } });
    expect(browser.requests.filter((r) => r.method === "GET" && r.url.endsWith("/marks")).length).toBe(getsBefore);

    // Dropping a note with a friend's reply emits a full page event so both people's notes stay consistent.
    const parentNote = note("n-parent", "Asha parent");
    tab1.putNote(parentNote);
    await vi.waitFor(() => expect(tab2.get().notes).toEqual([parentNote]));
    expect((await raviStream.next()).type).toBe("marks");

    const replyNote = note("n-reply", "Ravi reply", "1-0/0", "n-parent");
    expect((await callRoute(putMarks, id, "PUT", RAVI, { put: { note: replyNote } })).status).toBe(200);
    expect(await raviStream.next()).toMatchObject({ type: "marks", key: raviKey, change: { put: { note: replyNote } } });
    await vi.waitFor(() => expect(tab2.get().mates[0]?.notes).toEqual([replyNote]));

    tab1.dropNote("n-parent");
    const afterDrop = await raviStream.next();
    expect(afterDrop.type).toBe("page");
    if (afterDrop.type !== "page") throw new Error("Expected page");
    expect(afterDrop.view.me.notes).toEqual([]);
    expect(afterDrop.view.mates[0].notes).toEqual([]);
    await vi.waitFor(() => {
      expect(tab2.get().notes).toEqual([]);
      expect(tab2.get().mates[0]?.notes).toEqual([]);
    });
  });
  it("rejects /live if a reader leaves mid-handshake and replays newer marks sent during the read", async () => {
    const id = await makeCitadelId();
    await joinAs(id, ASHA, "Asha");
    await joinAs(id, RAVI, "Ravi");

    const raviStream = await openLiveStream(id, RAVI);
    const raviInit = await raviStream.next();
    expect(raviInit.type).toBe("page");
    if (raviInit.type !== "page") throw new Error("Expected page");
    const ashaKey = raviInit.view.mates[0].key;
    const raviKey = raviInit.view.me.key;
    const baseRev = raviInit.view.rev;

    // 1. If leave removes Asha while /live is still reading disk, /live returns 403 and leaves no ghost presence.
    const hub = togetherHub();
    const realPrepare = hub.prepare.bind(hub);
    const leaveSpy = vi.spyOn(hub, "prepare").mockImplementationOnce(async (cid, key, listener) => {
      const prepared = await realPrepare(cid, key, listener);
      queueMicrotask(() => void hub.removePerson(cid, key));
      return prepared;
    });
    const rejected = await live(
      new Request(`http://localhost/api/citadel/${id}/live`, {
        method: "GET",
        headers: { [SECRET_HEADER]: ASHA },
      }),
      { params: Promise.resolve({ id }) },
    );
    leaveSpy.mockRestore();
    expect(rejected.status).toBe(403);
    expect((await hub.placesOf(id)).get(ashaKey)).toBeUndefined();
    expect(await hub.move(id, ashaKey, { part: "p1", at: "1-0/0", writing: null })).toBe(false);

    // 2. If Ravi broadcasts marks while /live is reading disk, Asha gets page then only newer marks.
    const newerChange: MarksChange = { put: { highlight: mark("h-race", "Mid-handshake mark") } };
    const staleChange: MarksChange = { put: { highlight: mark("h-old", "Already in snapshot") } };
    const marksSpy = vi.spyOn(hub, "prepare").mockImplementationOnce(async (cid, key, listener) => {
      const prepared = await realPrepare(cid, key, listener);
      queueMicrotask(() => {
        void hub.broadcastMarks(cid, raviKey, baseRev, staleChange);
        void hub.broadcastMarks(cid, raviKey, baseRev + 1, newerChange);
      });
      return prepared;
    });
    const ashaStream = await openLiveStream(id, ASHA);
    marksSpy.mockRestore();

    const first = await ashaStream.next();
    expect(first.type).toBe("page");
    const second = await ashaStream.next();
    expect(second).toEqual({ type: "marks", key: raviKey, rev: baseRev + 1, change: newerChange });
  });

  it("keeps alone, sent, and queued highlights on citadel.leave() and stops mark retries while closed", async () => {
    const browser = new Browser();
    let failMarks = false;
    const baseFetch = browser.fetch;
    vi.stubGlobal("localStorage", browser.storage);
    vi.stubGlobal("document", browser.page);
    vi.stubGlobal("window", browser.win);
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init.method ?? "GET").toUpperCase();
      if (failMarks && method === "PUT" && url.endsWith("/marks")) {
        browser.requests.push({ method, url });
        return new Response(JSON.stringify({ error: { message: "boom" } }), { status: 500 });
      }
      return baseFetch(input, init);
    });
    vi.resetModules();

    const { togetherOf } = await import("@/lib/client/together");
    const { citadelOf } = await import("@/lib/client/citadel");
    const together = togetherOf(plan);

    const hAlone = mark("h-alone", "Made alone");
    const hSent = mark("h-sent", "Sent while shared");
    const hQueued = mark("h-queued", "Queued while failing");
    together.highlight(hAlone);

    let close = together.open();
    expect(await together.start("Asha")).toBeNull();
    await vi.waitFor(() => expect(together.get().me?.key).toMatch(/^[0-9a-f]{16}$/));
    const firstId = together.get().id!;

    together.highlight(hSent);
    together.putNote(note("n1", "Stays behind"));
    await vi.waitFor(() => {
      const kept = JSON.parse(browser.kept.get(`limn:together:${firstId}`) ?? "{}") as { queue?: unknown[] };
      expect(browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks"))).toHaveLength(2);
      expect(kept.queue).toEqual([]);
    });

    // Queue a highlight while /marks returns 500, then close: retries must stop while no page is open.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    failMarks = true;
    together.highlight(hQueued);
    await vi.advanceTimersByTimeAsync(10);
    const putsBeforeClose = browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks")).length;
    expect(putsBeforeClose).toBe(3);

    close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks")).length).toBe(putsBeforeClose);

    // Leaving via citadel.leave() (the palace leave button) keeps alone, sent, and queued highlights.
    vi.useRealTimers();
    expect(await citadelOf(plan).leave()).toBeNull();
    expect(together.get().phase).toBe("alone");
    expect(together.get().highlights).toEqual([hAlone, hSent, hQueued]);
    expect(together.get().notes).toEqual([]);
    expect(browser.kept.has(`limn:together:${firstId}`)).toBe(false);

    // Reopening a shared book flushes marks that were queued before the page closed.
    close = together.open();
    expect(await together.start("Asha")).toBeNull();
    await vi.waitFor(() => expect(together.get().me?.key).toMatch(/^[0-9a-f]{16}$/));
    const secondId = together.get().id!;
    const hReopen = mark("h-reopen", "Flushed on reopen");
    together.highlight(hReopen);
    await vi.waitFor(() => {
      expect(browser.requests.filter((r) => r.method === "PUT" && r.url.endsWith("/marks")).length).toBe(putsBeforeClose + 1);
    });
    close();

    failMarks = false;
    close = together.open();
    track(close);
    await vi.waitFor(() => {
      const kept = JSON.parse(browser.kept.get(`limn:together:${secondId}`) ?? "{}") as { queue?: unknown[]; me?: { highlights?: Highlight[] } };
      expect(kept.queue).toEqual([]);
      expect(kept.me?.highlights).toEqual([hReopen]);
    });
  });
});
