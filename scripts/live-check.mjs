#!/usr/bin/env node
// Load and reconnect check for Limn's live reading rooms.
// Plain Node 24, built-in modules only.
//
// Usage:
//   node scripts/live-check.mjs http://localhost:3000 --groups 20 --readers 4 --seconds 30

import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";

const BOOK_ID = "seneca-shortness-of-life";
const PART_ID = "we-waste-it";
const CELL_KEY = "1-0";
const HIGHLIGHT_QUOTE = "we make it a short";
const NOTE_LINE = "we do not receive a short life";
const SECRET_HEADER = "x-citadel-secret";

const MOVE_INTERVAL_MS = 500;
const HIGHLIGHT_INTERVAL_MS = 5_000;
const NOTE_INTERVAL_MS = 10_000;

const STREAM_OPEN_TIMEOUT_MS = 15_000;
const DRAIN_TIMEOUT_MS = 2_000;
const RECONNECT_SETTLE_MS = 100;
const RECONNECT_TIMEOUT_MS = 10_000;
const CLEANUP_WAIT_MS = 3_000;
const LEAVE_TIMEOUT_MS = 5_000;
const RECONNECT_HIGHLIGHTS = 3;
const MAX_READERS_PER_GROUP = 4;

const RUN_TAG = randomBytes(3).toString("hex");

function parseConfig(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      groups: { type: "string", default: "20" },
      readers: { type: "string", default: "4" },
      seconds: { type: "string", default: "30" },
    },
  });

  const rawUrl = positionals[0];
  if (!rawUrl) {
    throw new Error("Missing base URL. Usage: node scripts/live-check.mjs <url> [--groups 20] [--readers 4] [--seconds 30]");
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Base URL must start with http:// or https://.");
  }

  const groups = Number(values.groups);
  const readers = Number(values.readers);
  const seconds = Number(values.seconds);
  if (!Number.isInteger(groups) || groups < 1) {
    throw new Error("--groups must be a positive integer.");
  }
  if (!Number.isInteger(readers) || readers < 1 || readers > MAX_READERS_PER_GROUP) {
    throw new Error(`--readers must be an integer between 1 and ${MAX_READERS_PER_GROUP}.`);
  }
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error("--seconds must be a positive number.");
  }

  return {
    baseUrl: rawUrl.replace(/\/+$/, ""),
    groups,
    readers,
    seconds,
  };
}

// Random /16 prefix lowers the chance of colliding with an earlier run inside the hourly rate-limit window.
function createIpAllocator() {
  const net = 1 + (randomBytes(1)[0] % 250);
  let next = 0;
  return () => {
    const idx = next;
    next += 1;
    const mid = Math.floor(idx / 254) % 251;
    const last = (idx % 254) + 1;
    return `10.${net}.${mid}.${last}`;
  };
}

// Names allow letters only (see nameProblem in src/lib/citadel/rooms.ts).
function nameFor(index) {
  let n = index;
  let suffix = "";
  do {
    suffix = String.fromCharCode(65 + (n % 26)) + suffix;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Reader${suffix}`;
}

function jitter(meanMs) {
  return Math.max(20, Math.round(meanMs * (0.75 + Math.random() * 0.5)));
}

function sleep(ms, signal) {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isAbortError(err) {
  return err instanceof Error && err.name === "AbortError";
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function formatMs(value) {
  return value === null ? "n/a" : `${value.toFixed(1)} ms`;
}

function createStats() {
  return {
    latencies: { highlight: [], note: [], move: [] },
    failures: new Map(),
    missed: { highlight: 0, note: 0, move: 0 },
    streamsDropped: 0,
    bytes: 0,
    measuring: false,
  };
}

function recordFailure(stats, status) {
  const key = String(status);
  stats.failures.set(key, (stats.failures.get(key) ?? 0) + 1);
}

// Mirrors src/lib/client/togetherStream.ts so split UTF-8 and CRLF frames parse cleanly.
function createSseParser() {
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines = [];

  function dispatch(out) {
    if (dataLines.length === 0) return;
    const raw = dataLines.join("\n");
    dataLines = [];
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") out.push(parsed);
    } catch {
      // Ignore malformed frames rather than tearing down the stream.
    }
  }

  function feed(text, flush) {
    const out = [];
    buffer += text;

    let trailingCr = false;
    if (!flush && buffer.endsWith("\r")) {
      trailingCr = true;
      buffer = buffer.slice(0, -1);
    }

    const lines = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    buffer = flush ? "" : (lines.pop() ?? "");
    if (trailingCr) buffer += "\r";

    for (const line of lines) {
      if (line === "") {
        dispatch(out);
      } else if (line.startsWith(":")) {
        // Keep-alive comment.
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(line.startsWith("data: ") ? 6 : 5));
      }
    }
    return out;
  }

  return {
    push: (chunk) => feed(decoder.decode(chunk, { stream: true }), false),
    end: () => feed(decoder.decode(), true),
  };
}

function pushId(target, value) {
  if (typeof value === "string" && value.length > 0) target.push(value);
}

function pushMarkObject(out, container) {
  if (!container || typeof container !== "object") return;
  if (container.highlight && typeof container.highlight === "object") {
    pushId(out.highlights, container.highlight.id);
  }
  if (container.note && typeof container.note === "object") {
    pushId(out.notes, container.note.id);
  }
  if (Array.isArray(container.highlights)) {
    for (const item of container.highlights) pushId(out.highlights, item?.id);
  }
  if (Array.isArray(container.notes)) {
    for (const item of container.notes) pushId(out.notes, item?.id);
  }
}

function pushPlace(out, place) {
  if (!place || typeof place !== "object") return;
  pushId(out.places, place.at);
  pushId(out.places, place.part);
  pushId(out.places, place.writing);
}

// Handles "page", "marks" and "place" frames without counting drop payloads as arrivals.
function extractEventIds(event, includeMe = false) {
  const out = { highlights: [], notes: [], places: [] };
  if (!event || typeof event !== "object") return out;

  if (event.type === "page" && event.view && typeof event.view === "object") {
    if (Array.isArray(event.view.mates)) {
      for (const mate of event.view.mates) {
        pushMarkObject(out, mate);
        pushPlace(out, mate?.place);
      }
    }
    if (includeMe) pushMarkObject(out, event.view.me);
    return out;
  }

  if (event.type === "marks") {
    pushMarkObject(out, event);
    pushMarkObject(out, event.marks);
    pushMarkObject(out, event.put);
    pushMarkObject(out, event.change?.put);
    if (event.view && typeof event.view === "object" && Array.isArray(event.view.mates)) {
      for (const mate of event.view.mates) pushMarkObject(out, mate);
      if (includeMe) pushMarkObject(out, event.view.me);
    }
    return out;
  }

  if (event.type === "place") {
    pushPlace(out, event.place);
  }
  return out;
}

function headersFor(ip, secret, withJson) {
  const headers = { "x-forwarded-for": ip };
  if (secret) headers[SECRET_HEADER] = secret;
  if (withJson) headers["content-type"] = "application/json";
  return headers;
}

async function sendJson(url, method, ip, secret, body, signal) {
  const res = await fetch(url, {
    method,
    headers: headersFor(ip, secret, body !== undefined),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  let json = null;
  const text = await res.text();
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { ok: res.ok, status: res.status, json };
}

function registerPending(group, kind, id, senderIndex, sentAt) {
  const remaining = new Set();
  for (const reader of group.readers) {
    if (reader.index !== senderIndex) remaining.add(reader.index);
  }
  if (remaining.size > 0) {
    group.pending[kind].set(id, { sentAt, remaining });
  }
}

function markDelivered(group, kind, id, receiverIndex, now, stats) {
  const entry = group.pending[kind].get(id);
  if (!entry || !entry.remaining.delete(receiverIndex)) return;
  stats.latencies[kind].push(now - entry.sentAt);
  if (entry.remaining.size === 0) group.pending[kind].delete(id);
}

function handleGroupEvent(group, reader, event, stats) {
  if (event.type === "page" && !reader.key && typeof event.view?.me?.key === "string") {
    reader.key = event.view.me.key;
  }
  const now = performance.now();
  const ids = extractEventIds(event, false);
  for (const id of ids.highlights) markDelivered(group, "highlight", id, reader.index, now, stats);
  for (const id of ids.notes) markDelivered(group, "note", id, reader.index, now, stats);
  for (const id of ids.places) markDelivered(group, "move", id, reader.index, now, stats);
}

async function openLiveStream({ baseUrl, id, reader, stats, onEvent }) {
  const controller = new AbortController();
  const openTimer = setTimeout(() => controller.abort(), STREAM_OPEN_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${baseUrl}/api/citadel/${id}/live`, {
      method: "GET",
      headers: {
        ...headersFor(reader.ip, reader.secret, false),
        accept: "text/event-stream",
      },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(openTimer);
    throw err;
  }
  if (!res.ok || !res.body) {
    clearTimeout(openTimer);
    await res.body?.cancel().catch(() => {});
    const err = new Error(`Live stream failed with HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  const streamReader = res.body.getReader();
  const parser = createSseParser();
  let expectedClose = false;
  let readySettled = false;
  let resolveReady;
  let rejectReady;

  const ready = new Promise((resolve, reject) => {
    resolveReady = (value) => {
      if (readySettled) return;
      readySettled = true;
      clearTimeout(openTimer);
      resolve(value);
    };
    rejectReady = (err) => {
      if (readySettled) return;
      readySettled = true;
      clearTimeout(openTimer);
      reject(err);
    };
  });

  const handleEvents = (events) => {
    for (const event of events) {
      if (event.type === "page") resolveReady(event);
      onEvent(event);
    }
  };

  const done = (async () => {
    try {
      while (true) {
        const { value, done: ended } = await streamReader.read();
        if (ended) {
          handleEvents(parser.end());
          if (!expectedClose) stats.streamsDropped += 1;
          rejectReady(new Error("Stream closed before initial page event."));
          return;
        }
        if (value) {
          if (stats.measuring) stats.bytes += value.byteLength;
          handleEvents(parser.push(value));
        }
      }
    } catch (err) {
      if (!expectedClose) stats.streamsDropped += 1;
      rejectReady(err);
    }
  })();

  return {
    ready,
    done,
    async close() {
      expectedClose = true;
      clearTimeout(openTimer);
      controller.abort();
      await streamReader.cancel().catch(() => {});
      await done;
    },
  };
}

function makeGroupObject(index, id) {
  return {
    index,
    id,
    readers: [],
    pending: { highlight: new Map(), note: new Map(), move: new Map() },
  };
}

async function setupGroup(groupIndex, config, nextIp, stats, groups, signal, trackInFlight) {
  const makeIp = nextIp();
  let made;
  try {
    made = await sendJson(
      `${config.baseUrl}/api/citadel`,
      "POST",
      makeIp,
      null,
      { bookId: BOOK_ID },
      signal,
    );
  } catch (err) {
    if (!signal.aborted && !isAbortError(err)) recordFailure(stats, "network");
    return null;
  }
  if (!made.ok || typeof made.json?.id !== "string") {
    if (!signal.aborted) recordFailure(stats, made.status);
    return null;
  }

  const group = makeGroupObject(groupIndex, made.json.id);
  groups.push(group);

  for (let r = 0; r < config.readers; r += 1) {
    if (signal.aborted) return group;
    const reader = {
      index: r,
      ip: nextIp(),
      secret: randomBytes(32).toString("hex"),
      name: nameFor(r),
      tint: r % MAX_READERS_PER_GROUP,
      key: null,
      joined: false,
      left: false,
      stream: null,
      seq: { highlight: 0, note: 0, move: 0 },
    };
    // Do not abort an in-flight join so a member created right before ctrl-C still gets marked joined and left cleanly.
    const joinTask = sendJson(
      `${config.baseUrl}/api/citadel/${group.id}/join`,
      "POST",
      reader.ip,
      reader.secret,
      { bookId: BOOK_ID, name: reader.name, rooms: {}, lamps: {} },
    )
      .then((res) => {
        if (res.ok) {
          reader.joined = true;
          if (typeof res.json?.me?.tint === "number") reader.tint = res.json.me.tint;
          group.readers.push(reader);
        } else if (!signal.aborted) {
          recordFailure(stats, res.status);
        }
      })
      .catch((err) => {
        if (!signal.aborted && !isAbortError(err)) recordFailure(stats, "network");
      });
    trackInFlight(joinTask);
    await joinTask;
  }

  await Promise.all(
    group.readers.map(async (reader) => {
      if (signal.aborted) return;
      try {
        const stream = await openLiveStream({
          baseUrl: config.baseUrl,
          id: group.id,
          reader,
          stats,
          onEvent: (event) => handleGroupEvent(group, reader, event, stats),
        });
        reader.stream = stream;
        await stream.ready;
      } catch (err) {
        if (!signal.aborted) {
          recordFailure(stats, err?.status ?? "stream");
        }
      }
    }),
  );

  return group;
}

async function sendAction(config, group, reader, kind, stats, signal) {
  reader.seq[kind] += 1;
  const seq = reader.seq[kind];
  let url;
  let body;
  let id;

  if (kind === "move") {
    id = `${CELL_KEY}/m-${group.index}-${reader.index}-${seq}-${RUN_TAG}`;
    url = `${config.baseUrl}/api/citadel/${group.id}/place`;
    body = { part: PART_ID, at: id, writing: null };
  } else if (kind === "highlight") {
    id = `h-${group.index}-${reader.index}-${seq}-${RUN_TAG}`;
    url = `${config.baseUrl}/api/citadel/${group.id}/marks`;
    body = {
      put: {
        highlight: {
          id,
          cell: CELL_KEY,
          start: 0,
          end: HIGHLIGHT_QUOTE.length,
          quote: HIGHLIGHT_QUOTE,
        },
      },
    };
  } else {
    id = `n-${group.index}-${reader.index}-${seq}-${RUN_TAG}`;
    url = `${config.baseUrl}/api/citadel/${group.id}/marks`;
    body = {
      put: {
        note: {
          id,
          at: `${CELL_KEY}/0`,
          line: NOTE_LINE,
          text: `Note ${id}`,
          tint: reader.tint,
          to: null,
        },
      },
    };
  }

  // Register before sending so a fast broadcast arriving ahead of the HTTP response is still matched.
  const sentAt = performance.now();
  registerPending(group, kind, id, reader.index, sentAt);

  try {
    const res = await sendJson(url, "PUT", reader.ip, reader.secret, body, signal);
    if (!res.ok) {
      group.pending[kind].delete(id);
      if (!signal.aborted) recordFailure(stats, res.status);
    }
  } catch (err) {
    group.pending[kind].delete(id);
    if (!signal.aborted && !isAbortError(err)) recordFailure(stats, "network");
  }
}

async function runReaderLoop(config, group, reader, kind, intervalMs, stopAt, stats, signal) {
  let delay = Math.round(Math.random() * intervalMs);
  while (!signal.aborted) {
    const remainingMs = stopAt - performance.now();
    if (remainingMs <= 0) return;
    await sleep(Math.min(delay, remainingMs), signal);
    if (signal.aborted || performance.now() >= stopAt) return;
    await sendAction(config, group, reader, kind, stats, signal);
    delay = jitter(intervalMs);
  }
}

function pendingCount(groups) {
  let total = 0;
  for (const group of groups) {
    for (const kind of ["highlight", "note", "move"]) {
      for (const entry of group.pending[kind].values()) total += entry.remaining.size;
    }
  }
  return total;
}

async function waitForDrain(groups, timeoutMs, signal) {
  const deadline = performance.now() + timeoutMs;
  while (!signal.aborted && performance.now() < deadline) {
    if (pendingCount(groups) === 0) return;
    await sleep(50, signal);
  }
}

function collectMissed(groups, stats) {
  for (const group of groups) {
    for (const kind of ["highlight", "note", "move"]) {
      for (const entry of group.pending[kind].values()) {
        stats.missed[kind] += entry.remaining.size;
      }
      group.pending[kind].clear();
    }
  }
}

async function runReconnectCheck(config, group, stats, signal) {
  if (!group || group.readers.length < 2) {
    return { skipped: true, ok: true, received: 0, total: RECONNECT_HIGHLIGHTS, elapsedMs: null };
  }

  const dropper = group.readers[0];
  const others = group.readers.slice(1);
  if (dropper.stream) {
    await dropper.stream.close();
    dropper.stream = null;
  }
  await sleep(RECONNECT_SETTLE_MS, signal);
  if (signal.aborted) {
    return { skipped: true, ok: false, received: 0, total: RECONNECT_HIGHLIGHTS, elapsedMs: null };
  }

  const targetIds = [];
  const failedIds = new Set();
  for (let i = 0; i < RECONNECT_HIGHLIGHTS; i += 1) {
    const sender = others[i % others.length];
    const id = `rc-${group.index}-${i}-${RUN_TAG}`;
    targetIds.push(id);
    try {
      const res = await sendJson(
        `${config.baseUrl}/api/citadel/${group.id}/marks`,
        "PUT",
        sender.ip,
        sender.secret,
        {
          put: {
            highlight: {
              id,
              cell: CELL_KEY,
              start: 0,
              end: HIGHLIGHT_QUOTE.length,
              quote: HIGHLIGHT_QUOTE,
            },
          },
        },
        signal,
      );
      if (!res.ok) {
        failedIds.add(id);
        if (!signal.aborted) recordFailure(stats, res.status);
      }
    } catch (err) {
      failedIds.add(id);
      if (!signal.aborted && !isAbortError(err)) recordFailure(stats, "network");
    }
  }

  const targetSet = new Set(targetIds);
  const seen = new Set();
  let resolveDone;
  const allSeen = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const startedAt = performance.now();
  let elapsedMs = null;
  try {
    const stream = await openLiveStream({
      baseUrl: config.baseUrl,
      id: group.id,
      reader: dropper,
      stats,
      onEvent(event) {
        const ids = extractEventIds(event, true);
        for (const id of ids.highlights) {
          if (targetSet.has(id)) seen.add(id);
        }
        if (seen.size === targetSet.size && elapsedMs === null) {
          elapsedMs = performance.now() - startedAt;
          resolveDone();
        }
      },
    });
    dropper.stream = stream;
    await stream.ready;
    if (seen.size < targetSet.size && failedIds.size === 0) {
      const waitAbort = new AbortController();
      const onOuterAbort = () => waitAbort.abort();
      signal.addEventListener("abort", onOuterAbort, { once: true });
      try {
        await Promise.race([allSeen, stream.done, sleep(RECONNECT_TIMEOUT_MS, waitAbort.signal)]);
      } finally {
        signal.removeEventListener("abort", onOuterAbort);
        waitAbort.abort();
      }
    }
    if (elapsedMs === null) elapsedMs = performance.now() - startedAt;
  } catch (err) {
    elapsedMs = performance.now() - startedAt;
    if (!signal.aborted) recordFailure(stats, err?.status ?? "stream");
  }

  return {
    skipped: false,
    ok: seen.size === targetSet.size && failedIds.size === 0,
    received: seen.size,
    total: targetSet.size,
    elapsedMs,
  };
}

async function leaveAll(baseUrl, groups) {
  await Promise.all(
    groups.flatMap((group) =>
      group.readers.map(async (reader) => {
        if (!reader.stream) return;
        const stream = reader.stream;
        reader.stream = null;
        await stream.close().catch(() => {});
      }),
    ),
  );

  // Leave readers sequentially within each palace to avoid queuing on the same file lock.
  let left = 0;
  let joined = 0;
  await Promise.all(
    groups.map(async (group) => {
      for (const reader of group.readers) {
        if (!reader.joined || reader.left) continue;
        joined += 1;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), LEAVE_TIMEOUT_MS);
        try {
          const res = await sendJson(
            `${baseUrl}/api/citadel/${group.id}/leave`,
            "POST",
            reader.ip,
            reader.secret,
            {},
            controller.signal,
          );
          if (res.ok || res.status === 404) {
            reader.left = true;
            left += 1;
          }
        } catch {
          // Best-effort cleanup; keep going for the remaining readers.
        } finally {
          clearTimeout(timer);
        }
      }
    }),
  );

  return { left, joined, palaces: groups.length };
}

function printReport(config, stats, connectedReaders, measuredMs, reconnect, cleanup) {
  console.log(`\nLimn live check: ${config.baseUrl} (${config.groups} groups, ${config.readers} readers, ${config.seconds} s)`);
  console.log(`Connected streams: ${connectedReaders}/${config.groups * config.readers}`);
  console.log("\nLatency (send to each other reader's stream):");
  for (const kind of ["highlight", "note", "move"]) {
    const sorted = [...stats.latencies[kind]].sort((a, b) => a - b);
    const p50 = formatMs(percentile(sorted, 50));
    const p95 = formatMs(percentile(sorted, 95));
    const max = formatMs(sorted.length > 0 ? sorted[sorted.length - 1] : null);
    console.log(`  ${kind.padEnd(10)} n=${String(sorted.length).padStart(5)}  median=${p50}  p95=${p95}  slowest=${max}`);
  }

  const minutes = measuredMs / 60_000;
  const bytesPerReaderMin = connectedReaders > 0 && minutes > 0
    ? stats.bytes / connectedReaders / minutes
    : 0;
  console.log(`\nBytes received per reader per minute: ${Math.round(bytesPerReaderMin)}`);

  if (stats.failures.size === 0) {
    console.log("Failed requests by status: none");
  } else {
    const summary = [...stats.failures.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([status, count]) => `${status}=${count}`)
      .join(", ");
    console.log(`Failed requests by status: ${summary}`);
  }

  const missedTotal = stats.missed.highlight + stats.missed.note + stats.missed.move;
  console.log(
    `Events that never came: ${missedTotal} (highlight=${stats.missed.highlight}, note=${stats.missed.note}, move=${stats.missed.move})`,
  );
  console.log(`Streams that dropped: ${stats.streamsDropped}`);

  if (reconnect.skipped) {
    console.log("Reconnect check: skipped (needs at least 2 readers in group 0)");
  } else {
    const status = reconnect.ok ? "all 3 present" : `${reconnect.received}/${reconnect.total} present`;
    console.log(`Reconnect check: ${status} in ${formatMs(reconnect.elapsedMs)}`);
  }

  console.log(`Cleanup: left ${cleanup.left}/${cleanup.joined} readers across ${cleanup.palaces} palaces`);
}

async function main() {
  const config = parseConfig(process.argv.slice(2));
  const nextIp = createIpAllocator();
  const stats = createStats();
  const groups = [];
  const inFlight = new Set();
  const runAbort = new AbortController();
  let interrupted = false;

  const trackInFlight = (promise) => {
    inFlight.add(promise);
    promise.finally(() => inFlight.delete(promise)).catch(() => {});
  };

  let cleanupPromise = null;
  const runCleanup = () => {
    cleanupPromise ??= leaveAll(config.baseUrl, groups);
    return cleanupPromise;
  };

  const onSignal = () => {
    if (interrupted) {
      process.exit(130);
    }
    interrupted = true;
    runAbort.abort();
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  let measuredMs = 0;
  let connectedReaders = 0;
  let reconnect = { skipped: true, ok: true, received: 0, total: RECONNECT_HIGHLIGHTS, elapsedMs: null };
  let cleanup = { left: 0, joined: 0, palaces: 0 };

  try {
    await Promise.all(
      Array.from({ length: config.groups }, (_, i) =>
        setupGroup(i, config, nextIp, stats, groups, runAbort.signal, trackInFlight),
      ),
    );
    connectedReaders = groups.reduce(
      (sum, group) => sum + group.readers.filter((reader) => reader.stream !== null).length,
      0,
    );

    if (!runAbort.signal.aborted && connectedReaders > 0) {
      const stopAt = performance.now() + config.seconds * 1_000;
      const measureStart = performance.now();
      stats.measuring = true;

      const loops = [];
      for (const group of groups) {
        for (const reader of group.readers) {
          if (!reader.joined) continue;
          loops.push(runReaderLoop(config, group, reader, "move", MOVE_INTERVAL_MS, stopAt, stats, runAbort.signal));
          loops.push(runReaderLoop(config, group, reader, "highlight", HIGHLIGHT_INTERVAL_MS, stopAt, stats, runAbort.signal));
          loops.push(runReaderLoop(config, group, reader, "note", NOTE_INTERVAL_MS, stopAt, stats, runAbort.signal));
        }
      }
      await Promise.all(loops);
      await waitForDrain(groups, DRAIN_TIMEOUT_MS, runAbort.signal);

      stats.measuring = false;
      measuredMs = performance.now() - measureStart;
      collectMissed(groups, stats);

      if (!runAbort.signal.aborted) {
        const reconnectGroup = groups.find((group) => group.readers.length >= 2) ?? groups[0];
        reconnect = await runReconnectCheck(config, reconnectGroup, stats, runAbort.signal);
      }
    }
  } finally {
    if (inFlight.size > 0) {
      const waitAbort = new AbortController();
      try {
        await Promise.race([
          Promise.allSettled([...inFlight]),
          sleep(CLEANUP_WAIT_MS, waitAbort.signal),
        ]);
      } finally {
        waitAbort.abort();
      }
    }
    cleanup = await runCleanup();
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }

  printReport(config, stats, connectedReaders, measuredMs, reconnect, cleanup);

  const missedTotal = stats.missed.highlight + stats.missed.note + stats.missed.move;
  const failuresTotal = [...stats.failures.values()].reduce((sum, count) => sum + count, 0);
  const lost = missedTotal > 0 || failuresTotal > 0 || stats.streamsDropped > 0 || !reconnect.ok;
  if (interrupted) {
    process.exitCode = 130;
  } else if (lost) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
