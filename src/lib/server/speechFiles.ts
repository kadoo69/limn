import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const MAX_SPEECH_BYTES = 400 * 1024 * 1024;
const MAX_VERCEL_SPEECH_BYTES = 128 * 1024 * 1024;
const MP3_PATTERN = /^[0-9a-f]{64}\.mp3$/;

/** LIMN_SPEECH_DIR, tmpdir on Vercel, or a local folder beside the app that git ignores. */
const folder = () =>
  process.env.LIMN_SPEECH_DIR ||
  (process.env.VERCEL
    ? path.join(/* turbopackIgnore: true */ os.tmpdir(), "limn-speech")
    : path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "speech"));

const maxSpeechBytes = () =>
  process.env.VERCEL && !process.env.LIMN_SPEECH_DIR ? MAX_VERCEL_SPEECH_BYTES : MAX_SPEECH_BYTES;

const fileName = (key: string) => `${createHash("sha256").update(key).digest("hex")}.mp3`;
const pathOf = (dir: string, name: string) => path.join(/* turbopackIgnore: true */ dir, name);

interface SpeechIndex {
  dir: string;
  /** Filename to byte size, ordered from least recently used to most recently used. */
  files: Map<string, number>;
  bytes: number;
}

interface SpeechStore {
  index?: SpeechIndex;
  loading?: Promise<SpeechIndex>;
  loadingDir?: string;
  queue: Promise<void>;
}

// On globalThis because routes can be bundled apart, and each bundle would otherwise keep a count of its own.
const shared = globalThis as typeof globalThis & { limnSpeechStore?: SpeechStore };
const store = (shared.limnSpeechStore ??= { queue: Promise.resolve() });

function isEmptyOrCutOff(bytes: Buffer): boolean {
  if (bytes.length === 0) return true;
  // An ID3v2 header states its own synchsafe size, so a shorter file was cut off.
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    if (bytes.length < 10) return true;
    const b6 = bytes[6];
    const b7 = bytes[7];
    const b8 = bytes[8];
    const b9 = bytes[9];
    if ((b6 | b7 | b8 | b9) & 0x80) return true;
    const tagSize = (b6 << 21) | (b7 << 14) | (b8 << 7) | b9;
    return bytes.length <= 10 + tagSize;
  }
  return false;
}

async function scanFolder(dir: string): Promise<SpeechIndex> {
  const files = new Map<string, number>();
  let bytes = 0;
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return { dir, files, bytes };
  }
  const found: { name: string; size: number; usedAt: number }[] = [];
  for (const name of names) {
    if (!MP3_PATTERN.test(name)) continue;
    try {
      const info = await stat(pathOf(dir, name));
      if (!info.isFile()) continue;
      found.push({ name, size: info.size, usedAt: info.atimeMs || info.mtimeMs });
    } catch {
      // File disappeared between readdir and stat.
    }
  }
  found.sort((a, b) => a.usedAt - b.usedAt);
  for (const entry of found) {
    files.set(entry.name, entry.size);
    bytes += entry.size;
  }
  return { dir, files, bytes };
}

function loadIndex(dir: string): Promise<SpeechIndex> {
  if (store.index && store.index.dir === dir) return Promise.resolve(store.index);
  if (store.loading && store.loadingDir === dir) return store.loading;
  const loading = scanFolder(dir).then((index) => {
    if (store.loading === loading) {
      store.index = index;
      store.loading = undefined;
      store.loadingDir = undefined;
    }
    return index;
  });
  store.loading = loading;
  store.loadingDir = dir;
  return loading;
}

function touch(index: SpeechIndex, name: string, size: number): void {
  const previous = index.files.get(name);
  if (previous !== undefined) {
    index.bytes -= previous;
    index.files.delete(name);
  }
  index.files.set(name, size);
  index.bytes += size;
}

async function evictFor(index: SpeechIndex, name: string, incoming: number, limit: number): Promise<void> {
  const previous = index.files.get(name) ?? 0;
  let projected = index.bytes - previous + incoming;
  if (projected <= limit) return;
  for (const [oldest, size] of index.files) {
    if (projected <= limit) break;
    if (oldest === name) continue;
    await rm(pathOf(index.dir, oldest), { force: true });
    index.files.delete(oldest);
    index.bytes -= size;
    projected -= size;
  }
}

async function writeAtomic(target: string, bytes: Uint8Array): Promise<void> {
  // Write beside the target and rename over it so a crash never leaves half a file.
  const beside = `${target}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    const file = await open(beside, "wx", 0o600);
    try {
      await file.writeFile(bytes);
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(beside, target);
  } catch (error) {
    await rm(beside, { force: true }).catch(() => {});
    throw error;
  }
}

async function writeSpeech(dir: string, name: string, bytes: Uint8Array, limit: number): Promise<void> {
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const index = await loadIndex(dir);
    await evictFor(index, name, bytes.byteLength, limit);
    await writeAtomic(pathOf(dir, name), bytes);
    touch(index, name, bytes.byteLength);
  } catch {
    // A missing, read-only, or full disk must never break speech.
  }
}

export async function readSpeech(key: string): Promise<Buffer | null> {
  try {
    const dir = folder();
    const name = fileName(key);
    const bytes = await readFile(pathOf(dir, name));
    if (isEmptyOrCutOff(bytes)) return null;
    const index = await loadIndex(dir);
    touch(index, name, bytes.length);
    return bytes;
  } catch {
    return null;
  }
}

export function keepSpeech(key: string, bytes: Uint8Array): Promise<void> {
  const limit = maxSpeechBytes();
  if (bytes.byteLength === 0 || bytes.byteLength > limit) return Promise.resolve();
  // Capture dir before queueing so a later env change cannot redirect this write.
  const dir = folder();
  const name = fileName(key);
  const run = store.queue.then(() => writeSpeech(dir, name, bytes, limit));
  store.queue = run.then(() => {}, () => {});
  return run;
}
