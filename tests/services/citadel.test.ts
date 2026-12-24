import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as make } from "@/app/api/citadel/route";
import { GET as read } from "@/app/api/citadel/[id]/route";
import { GET as look, POST as join } from "@/app/api/citadel/[id]/join/route";
import { PUT as room } from "@/app/api/citadel/[id]/room/route";
import { PUT as lamps } from "@/app/api/citadel/[id]/lamps/route";
import { POST as leave } from "@/app/api/citadel/[id]/leave/route";
import type { CitadelView, Lamp } from "@/lib/citadel/types";
import { fileStore } from "@/lib/server/citadel/files";
import { resetRateLimits } from "@/lib/server/rateLimit";

const BOOK = "william-james-habit";
const [ASHA, RAVI] = ["a".repeat(64), "b".repeat(64)];
const key = (words: string) => ({ object: "key", words });
const DAY_MS = 24 * 60 * 60 * 1000;
const bright = (): Lamp => ({ gap: 3, due: Date.now() + DAY_MS, glow: "bright" });

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "citadel-"));
  vi.stubEnv("LIMN_CITADEL_DIR", dir);
  resetRateLimits();
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
async function ask(handler: Handler, id: string, secret: string | null, body?: unknown) {
  const res = await handler(new Request("http://localhost/api/citadel", {
    method: body === undefined ? "GET" : "POST",
    headers: secret ? { "x-citadel-secret": secret } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
  const text = await res.text();
  return { status: res.status, text, view: JSON.parse(text) as CitadelView };
}
const makeFor = (bookId: string) => make(new Request("http://localhost/api/citadel", { method: "POST", body: JSON.stringify({ bookId }) }));
const made = async () => {
  const res = await makeFor(BOOK);
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};
const enter = (id: string, secret: string, name: string, things: object = {}) => ask(join, id, secret, { bookId: BOOK, name, rooms: {}, lamps: {}, ...things });

describe("shared citadels", () => {
  it("brings in everything made alone, and joining twice with one key is one person", async () => {
    const id = await made();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    const things = { rooms: { plasticity: key("It bends") }, lamps: { plasticity: bright() } };
    const first = await enter(id, ASHA, "Asha", things);
    expect(first.view.me).toEqual({ name: "Asha", tint: 0, ...things });
    const again = await enter(id, ASHA, "Asha", things);
    expect(again.view).toEqual(first.view);
    expect((await ask(look, id, null)).view).toEqual({ bookId: BOOK, names: ["Asha"], full: false });
  });

  it("hides a friend's room until the reader has filled their own, and never says more than the lamp's state", async () => {
    const id = await made();
    await enter(id, ASHA, "Asha", { rooms: { plasticity: key("Hidden thought") } });
    await enter(id, RAVI, "Ravi");
    await ask(lamps, id, ASHA, { lamps: { plasticity: { gap: 1, due: 1, glow: "out" } } });
    const before = await ask(read, id, RAVI);
    expect(before.view.friends).toEqual([{ name: "Asha", tint: 0, lamps: {}, rooms: {} }]);
    expect(before.text).not.toContain("Hidden thought");

    await ask(lamps, id, ASHA, { lamps: { plasticity: { gap: 1, due: Date.now() + DAY_MS, glow: "dim" } } });
    const after = await ask(room, id, RAVI, { nodeId: "plasticity", room: key("My own view") });
    expect(after.view.friends).toEqual([{ name: "Asha", tint: 0, lamps: { plasticity: "dim" }, rooms: { plasticity: key("Hidden thought") } }]);
  });

  it("dims a friend's lamp when it comes due, without being told", async () => {
    const id = await made();
    await enter(id, ASHA, "Asha", { rooms: { plasticity: key("It bends") }, lamps: { plasticity: { ...bright(), due: Date.now() - 1 } } });
    expect((await enter(id, RAVI, "Ravi")).view.friends[0].lamps).toEqual({ plasticity: "dim" });
  });

  it("keeps secrets out of every answer and off the disk", async () => {
    const id = await made();
    const answers = [await enter(id, ASHA, "Asha"), await enter(id, RAVI, "Ravi"), await ask(read, id, RAVI), await ask(look, id, null)];
    const [file] = readdirSync(dir);
    const disk = readFileSync(path.join(dir, file), "utf8");
    const { people } = JSON.parse(disk) as { people: { hash: string }[] };
    for (const text of [disk, ...answers.map((a) => a.text)]) for (const secret of [ASHA, RAVI]) expect(text).not.toContain(secret);
    for (const { text } of answers) for (const { hash } of people) expect(text).not.toContain(hash);
  });

  it("answers nobody without the right key", async () => {
    const id = await made();
    await enter(id, ASHA, "Asha");
    expect((await ask(read, id, null)).status).toBe(401);
    expect((await ask(read, id, RAVI)).status).toBe(403);
    expect((await ask(room, id, RAVI, { nodeId: "plasticity", room: key("Not mine") })).status).toBe(403);
    expect((await ask(leave, id, RAVI, {})).status).toBe(403);
    for (const bad of ["../../package", "A".repeat(32), "", "0".repeat(32)]) expect((await ask(read, bad, ASHA)).status).toBe(404);
  });

  it("takes only sample books, real rooms, first names and short plain text, from four people", async () => {
    for (const bookId of ["own-abc", "examples", "../x"]) expect([400, 404]).toContain((await makeFor(bookId)).status);
    const id = await made();
    expect((await enter(id, ASHA, "a@b.co")).status).toBe(400);
    expect((await enter(id, ASHA, "Asha", { bookId: "bacon-essays" })).status).toBe(409);
    expect((await enter(id, ASHA, "Asha", { rooms: { nowhere: key("Hello") } })).status).toBe(400);
    await enter(id, ASHA, "Asha");
    const put = (nodeId: string, value: object) => ask(room, id, ASHA, { nodeId, room: value });
    expect((await put("__proto__", key("Hello"))).status).toBe(400);
    expect((await put("plasticity", key("x".repeat(281)))).status).toBe(400);
    expect((await put("plasticity", { object: "<b>", words: "Hello" })).status).toBe(400);
    expect((await put("plasticity", { ...key(" one\x00\n two "), extra: 1 })).view.me.rooms.plasticity).toEqual(key("one two"));
    expect((await ask(lamps, id, ASHA, { lamps: { plasticity: { gap: 2, due: 1, glow: "bright" } } })).status).toBe(400);
    expect((await put("plasticity", { ...key("Hello"), pad: "x".repeat(200_000) })).status).toBe(413);
    for (const c of ["b", "c", "d"]) expect((await enter(id, c.repeat(64), "Friend")).status).toBe(200);
    expect((await enter(id, "e".repeat(64), "Fifth")).status).toBe(409);
  });

  it("gives a leaver all of theirs and keeps none, and the last one out takes it down", async () => {
    const id = await made();
    await enter(id, ASHA, "Asha", { rooms: { plasticity: key("Take me along") } });
    await enter(id, RAVI, "Ravi");
    expect(JSON.parse((await ask(leave, id, ASHA, {})).text)).toEqual({ rooms: { plasticity: key("Take me along") }, lamps: {} });
    expect(readFileSync(path.join(dir, `${id}.json`), "utf8")).not.toMatch(/Take me along|Asha/);
    await ask(leave, id, RAVI, {});
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("the file store", () => {
  const citadel = (n: number, madeAt = Date.now()) => ({ id: n.toString(16).padStart(32, "0"), bookId: BOOK, made: madeAt, people: [] });
  const person = { hash: "0".repeat(64), name: "Asha", tint: 0, rooms: {}, lamps: {} };

  it("loses nothing when many people write at once, and leaves no half-written file", async () => {
    const store = fileStore(dir);
    const { id } = citadel(1);
    await store.add(citadel(1));
    // A store of its own for each write, as separate routes have.
    await Promise.all(Array.from({ length: 30 }, () => fileStore(dir).change(id, (c) => ({ keep: { ...c, people: [...c.people, person] }, give: null }))));
    expect((await store.read(id))?.people).toHaveLength(30);
    expect(readdirSync(dir)).toEqual([`${id}.json`]);
  });

  it("changes nothing when the work fails, and goes on afterwards", async () => {
    const store = fileStore(dir);
    await store.add(citadel(1));
    await expect(store.change(citadel(1).id, () => { throw new Error("no"); })).rejects.toThrow("no");
    expect(await store.read(citadel(1).id)).toEqual(expect.objectContaining({ people: [] }));
    expect(await store.change(citadel(2).id, (c) => ({ keep: c, give: 1 }))).toBeNull();
    await expect(store.read("../secrets")).rejects.toThrow();
  });

  it("stops at its limit, and first lets go of citadels nobody entered", async () => {
    const store = fileStore(dir, 2);
    await store.add({ ...citadel(1, 1), people: [person] });
    await store.add(citadel(2, 1));
    expect(await store.add(citadel(3))).toBe(true);
    expect(await store.read(citadel(2).id)).toBeNull();
    expect(await store.read(citadel(1).id)).not.toBeNull();
    expect(await store.add(citadel(4))).toBe(false);
  });
});
