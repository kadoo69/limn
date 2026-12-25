import { SECRET_HEADER, type Plan } from "@/lib/citadel/types";
import {
  MAX_HIGHLIGHTS,
  type Highlight, type LiveEvent, type Marks, type MarksChange, type Mate, type PageNote, type PageView, type Place,
} from "@/lib/together/types";
import { citadelOf } from "./citadel";
import { changeCount, readKept, watchKept, type Shared } from "./citadelKept";
import {
  applyMarksChange, checkHighlight, checkHighlights, combineHighlights, firstNoteAt,
  HIGHLIGHTS_KEY, OPENED_KEY, readAloneHighlights, readOpened, readSharedLink,
  readTogetherKept, saveTogetherKept, writeAloneHighlights, writeOpened,
} from "./togetherKept";
import { createSseParser, reconnectDelayMs } from "./togetherStream";

/** alone: no link. joining: the link is open and the name is not given yet. live: friends see each other. away: the connection dropped and is being tried again. gone: the link is no longer there. */
export type TogetherPhase = "alone" | "joining" | "live" | "away" | "gone";

export interface TogetherState {
  phase: TogetherPhase;
  /** The id in the link. */
  id: string | null;
  /** The book id in the invite link ("shared-..." when sharing a brought book, else the book's own id). */
  bookId: string | null;
  me: { key: string; name: string; tint: number } | null;
  highlights: Highlight[];
  notes: PageNote[];
  mates: Mate[];
  /** Ids of friends' notes this reader has come to and opened. Kept in this browser. The page asks for it, because only the page knows how far they have read. */
  opened: string[];
}

/** One book read with friends at the same time. Alone it keeps the reader's highlights in this browser, so the page uses it either way. */
export interface Together {
  subscribe(changed: () => void): () => void;
  get(): TogetherState;
  getOnServer(): TogetherState;
  /** Opens the live connection if this book already has a link. Returns how to close it. */
  open(): () => void;
  /** Makes a link for this book and comes in. Resolves to words for the reader when it did not work. */
  start(name: string): Promise<string | null>;
  /** Comes in by a friend's link. */
  join(id: string, name: string): Promise<string | null>;
  leave(): Promise<string | null>;
  /** Shown at once here, sent at once to the others, and sent again if the connection was away. */
  highlight(mark: Highlight): void;
  unhighlight(id: string): void;
  putNote(note: PageNote): void;
  dropNote(id: string): void;
  /** The reader has read as far as this note of a friend, and it unfolds. */
  openNote(id: string): void;
  /** Where the reader is. It may be called on every scroll, and is sent only a few times a second. */
  at(place: Place): void;
}

/** What friends have left in a book since the reader last looked, for a page outside it. names: whose notes they are. at: the sentence of the first one. */
export interface Waiting { bookId: string; count: number; names: string[]; at: string }

export type { LiveEvent };
export { checkHighlights };

const AWAY_AFTER_MS = 3_000;
const PLACE_INTERVAL_MS = 350;
const MARK_TIMEOUT_MS = 12_000;
const PLACE_TIMEOUT_MS = 5_000;
const WAITING_TIMEOUT_MS = 5_000;
const ROLLOVER_MIN_MS = 5_000;
const GONE_STATUSES = [401, 403, 404];

const EMPTY_HIGHLIGHTS: Highlight[] = [];
const EMPTY_NOTES: PageNote[] = [];
const EMPTY_MATES: Mate[] = [];
const EMPTY_OPENED: string[] = [];

const SERVER_STATE: TogetherState = {
  phase: "alone",
  id: null,
  bookId: null,
  me: null,
  highlights: EMPTY_HIGHLIGHTS,
  notes: EMPTY_NOTES,
  mates: EMPTY_MATES,
  opened: EMPTY_OPENED,
};

function samePlace(a: Place | null, b: Place | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.part === b.part && a.at === b.at && a.writing === b.writing;
}

function isHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function build(plan: Plan): Together {
  const citadel = citadelOf(plan);
  const listeners = new Set<() => void>();

  let aloneHighlights: Highlight[] = readAloneHighlights(plan.bookId);
  let shared: Shared | null = readKept(plan).shared;
  let entering = false;
  let phase: TogetherPhase = shared ? "live" : "alone";
  let myKey: string | null = null;
  let serverMe: Marks = { highlights: [], notes: [] };
  let queue: MarksChange[] = [];
  let mates: Mate[] = EMPTY_MATES;
  let opened: string[] = EMPTY_OPENED;
  let lastRev = -1;
  let confirmedPending: { rev: number; change: MarksChange }[] = [];
  let resyncInFlight = false;
  let resyncTargetRev = -1;
  let resyncGen = 0;

  if (shared) {
    const kept = readTogetherKept(shared.id);
    myKey = kept.key;
    serverMe = kept.me;
    queue = kept.queue;
    opened = readOpened(shared.id);
  }

  let openCount = 0;
  let watchingStorage = false;
  let unwatchKept = () => {};

  let streamOpen = false;
  let streamOpenedAt = 0;
  let streamGotEvent = false;
  let streamController: AbortController | null = null;
  let streamReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let streamGen = 0;
  let backoffAttempt = 0;
  let backoffTimer: ReturnType<typeof setTimeout> | undefined;
  let awayTimer: ReturnType<typeof setTimeout> | undefined;

  let flushing = false;
  let flushGen = 0;
  let flushAttempt = 0;
  let flushController: AbortController | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;

  let latestPlace: Place | null = null;
  let pendingPlace: Place | null = null;
  let lastSentPlace: Place | null = null;
  let lastPlaceSentAt = -Infinity;
  let placeTimer: ReturnType<typeof setTimeout> | undefined;

  let snapshot: TogetherState | null = null;
  let seenKeptCount = changeCount();

  function persistedMe(): Marks {
    return confirmedPending.reduce((acc, item) => applyMarksChange(acc, item.change), serverMe);
  }

  function effectiveShared(): Marks {
    return queue.reduce(applyMarksChange, persistedMe());
  }

  function invalidate(): void {
    snapshot = null;
    listeners.forEach((listener) => listener());
  }

  function clearAwayTimer(): void {
    if (awayTimer !== undefined) {
      clearTimeout(awayTimer);
      awayTimer = undefined;
    }
  }

  function startAwayTimer(): void {
    if (awayTimer !== undefined) return;
    awayTimer = setTimeout(() => {
      awayTimer = undefined;
      if (!streamOpen && shared && phase !== "gone") {
        phase = "away";
        invalidate();
      }
    }, AWAY_AFTER_MS);
  }

  function clearBackoffTimer(): void {
    if (backoffTimer !== undefined) {
      clearTimeout(backoffTimer);
      backoffTimer = undefined;
    }
  }

  function clearFlushTimer(): void {
    if (flushTimer !== undefined) {
      clearTimeout(flushTimer);
      flushTimer = undefined;
    }
  }

  function clearPlaceTimer(): void {
    if (placeTimer !== undefined) {
      clearTimeout(placeTimer);
      placeTimer = undefined;
    }
  }

  function stopStream(): void {
    streamGen += 1;
    resyncGen += 1;
    flushGen += 1;
    resyncInFlight = false;
    resyncTargetRev = -1;
    flushing = false;
    streamOpen = false;
    clearBackoffTimer();
    clearAwayTimer();
    clearPlaceTimer();
    clearFlushTimer();
    const controller = streamController;
    const reader = streamReader;
    const flusher = flushController;
    streamController = null;
    streamReader = null;
    flushController = null;
    controller?.abort();
    flusher?.abort();
    reader?.cancel().catch(() => {});
  }

  function markGone(): void {
    if (phase === "gone") return;
    stopStream();
    phase = "gone";
    invalidate();
  }

  function hasPresentMate(): boolean {
    return mates.some((m) => m.place !== null);
  }

  function sendPlaceNow(place: Place): void {
    if (!shared || !streamOpen || phase === "gone" || isHidden() || !hasPresentMate()) return;
    if (samePlace(place, lastSentPlace)) return;
    const link = shared;
    lastPlaceSentAt = Date.now();
    lastSentPlace = place;
    void fetch(`/api/citadel/${encodeURIComponent(link.id)}/place`, {
      method: "PUT",
      headers: { "content-type": "application/json", [SECRET_HEADER]: link.secret },
      body: JSON.stringify(place),
      signal: AbortSignal.timeout(PLACE_TIMEOUT_MS),
    })
      .then((res) => {
        if (shared?.id === link.id && GONE_STATUSES.includes(res.status)) markGone();
      })
      .catch(() => {
        // Presence is ephemeral, so transient errors are dropped.
      });
  }

  function sendOrSchedulePlace(place: Place): void {
    if (!shared || !streamOpen || phase === "gone" || isHidden() || !hasPresentMate()) return;
    const now = Date.now();
    const elapsed = now - lastPlaceSentAt;
    if (placeTimer === undefined && elapsed >= PLACE_INTERVAL_MS) {
      pendingPlace = null;
      sendPlaceNow(place);
      return;
    }
    pendingPlace = place;
    if (placeTimer !== undefined) return;
    const wait = Math.max(0, PLACE_INTERVAL_MS - elapsed);
    placeTimer = setTimeout(() => {
      placeTimer = undefined;
      const next = pendingPlace;
      pendingPlace = null;
      if (next) sendPlaceNow(next);
    }, wait);
  }

  function scheduleFlushRetry(): void {
    if (!shared || phase === "gone" || queue.length === 0) return;
    // Retries only run while a page is open with a live stream; reopening or reconnecting flushes the queue.
    if (openCount === 0 || !streamOpen) return;
    clearFlushTimer();
    const delay = reconnectDelayMs(flushAttempt);
    flushAttempt += 1;
    flushTimer = setTimeout(() => {
      flushTimer = undefined;
      void flushQueue();
    }, delay);
  }

  /** Asked again after every wait, because the link can go while one is on its way. */
  const isGone = () => phase === "gone";

  async function flushQueue(): Promise<void> {
    if (flushing || !shared || phase === "gone") return;
    if (openCount === 0 || !streamOpen) return;
    if (queue.length === 0) return;

    flushing = true;
    clearFlushTimer();
    const link = shared;
    const gen = flushGen;

    try {
      while (gen === flushGen && queue.length > 0 && shared?.id === link.id && !isGone()) {
        if (openCount === 0 || !streamOpen) break;
        const head = queue[0];
        if (!head) break;
        const controller = new AbortController();
        flushController = controller;
        let res: Response;
        try {
          res = await fetch(`/api/citadel/${encodeURIComponent(link.id)}/marks`, {
            method: "PUT",
            headers: { "content-type": "application/json", [SECRET_HEADER]: link.secret },
            body: JSON.stringify(head),
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(MARK_TIMEOUT_MS)]),
          });
        } catch {
          if (gen === flushGen) scheduleFlushRetry();
          break;
        }

        if (gen !== flushGen || shared?.id !== link.id || isGone()) break;

        if (res.ok) {
          const body = (await res.json().catch(() => ({}))) as { rev?: number };
          if (gen !== flushGen || shared?.id !== link.id || isGone()) break;
          if (typeof body.rev === "number") {
            if (body.rev > lastRev) {
              confirmedPending = [...confirmedPending, { rev: body.rev, change: head }].sort((a, b) => a.rev - b.rev);
            }
          } else {
            serverMe = applyMarksChange(serverMe, head);
          }
          queue = queue.slice(1);
          flushAttempt = 0;
          saveTogetherKept(link.id, { me: persistedMe(), key: myKey, queue });
          invalidate();
          continue;
        }

        if (GONE_STATUSES.includes(res.status)) {
          markGone();
          break;
        }

        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          // A 4xx change will never succeed, so drop it without blocking later changes.
          queue = queue.slice(1);
          saveTogetherKept(link.id, { me: persistedMe(), key: myKey, queue });
          invalidate();
          continue;
        }

        scheduleFlushRetry();
        break;
      }
    } finally {
      if (gen === flushGen) {
        flushing = false;
        flushController = null;
      }
    }
  }

  function applyPageView(citadelId: string, view: PageView): void {
    if (view.rev < lastRev) return;
    const hadOther = hasPresentMate();
    lastRev = view.rev;
    myKey = view.me.key;
    serverMe = { highlights: view.me.highlights, notes: view.me.notes };
    confirmedPending = confirmedPending.filter((item) => item.rev > lastRev);
    mates = view.mates;
    saveTogetherKept(citadelId, { me: persistedMe(), key: myKey, queue });
    invalidate();
    if (!hasPresentMate()) {
      clearPlaceTimer();
      pendingPlace = null;
      lastSentPlace = null;
    } else if (!hadOther && latestPlace) {
      sendOrSchedulePlace(latestPlace);
    }
  }

  async function resyncMarks(citadelId: string, targetRev: number): Promise<void> {
    if (!shared || shared.id !== citadelId || phase === "gone") return;
    resyncTargetRev = Math.max(resyncTargetRev, targetRev);
    if (resyncInFlight) return;
    resyncInFlight = true;
    const gen = resyncGen;
    const link = shared;

    try {
      while (gen === resyncGen && shared?.id === link.id && !isGone() && lastRev < resyncTargetRev) {
        const askedFor = resyncTargetRev;
        const res = await fetch(`/api/citadel/${encodeURIComponent(link.id)}/marks`, {
          method: "GET",
          headers: { [SECRET_HEADER]: link.secret },
          signal: AbortSignal.timeout(MARK_TIMEOUT_MS),
        });
        if (gen !== resyncGen || shared?.id !== link.id || isGone()) return;
        if (GONE_STATUSES.includes(res.status)) {
          markGone();
          return;
        }
        if (!res.ok) return;
        const view = (await res.json()) as PageView;
        if (gen !== resyncGen || shared?.id !== link.id || isGone()) return;
        applyPageView(link.id, view);
        if (resyncTargetRev <= askedFor) break;
      }
    } catch {
      // A later event or reconnect will resync if this fetch failed.
    } finally {
      if (gen === resyncGen) resyncInFlight = false;
    }
  }

  function handleLiveEvent(citadelId: string, event: LiveEvent): void {
    streamGotEvent = true;
    if (event.type === "page") {
      applyPageView(citadelId, event.view);
      return;
    }

    if (event.type === "marks") {
      if (lastRev >= 0 && event.rev <= lastRev) return;
      if (lastRev < 0 || event.rev !== lastRev + 1) {
        void resyncMarks(citadelId, event.rev);
        return;
      }
      if (myKey !== null && event.key === myKey) {
        lastRev = event.rev;
        serverMe = applyMarksChange(serverMe, event.change);
        confirmedPending = confirmedPending.filter((item) => item.rev > lastRev);
        saveTogetherKept(citadelId, { me: persistedMe(), key: myKey, queue });
        invalidate();
        return;
      }
      const index = mates.findIndex((m) => m.key === event.key);
      if (index < 0) {
        void resyncMarks(citadelId, event.rev);
        return;
      }
      lastRev = event.rev;
      mates = mates.map((m, i) => {
        if (i !== index) return m;
        const nextMarks = applyMarksChange({ highlights: m.highlights, notes: m.notes }, event.change);
        return { ...m, highlights: nextMarks.highlights, notes: nextMarks.notes };
      });
      invalidate();
      return;
    }

    const index = mates.findIndex((m) => m.key === event.key);
    if (index < 0) return;
    const hadOther = hasPresentMate();
    mates = mates.map((m, i) => (i === index ? { ...m, place: event.place } : m));
    invalidate();
    if (!hasPresentMate()) {
      clearPlaceTimer();
      pendingPlace = null;
      lastSentPlace = null;
    } else if (!hadOther && event.place !== null && latestPlace) {
      sendOrSchedulePlace(latestPlace);
    }
  }

  function scheduleReconnect(immediate: boolean): void {
    if (openCount === 0 || !shared || phase === "gone") return;
    clearBackoffTimer();
    const delay = immediate ? 0 : reconnectDelayMs(backoffAttempt);
    if (!immediate) backoffAttempt += 1;
    backoffTimer = setTimeout(() => {
      backoffTimer = undefined;
      connectStream();
    }, delay);
  }

  async function runStream(gen: number, link: Shared, controller: AbortController): Promise<void> {
    const stale = () => gen !== streamGen || openCount === 0 || shared?.id !== link.id || phase === "gone";
    let cleanEof = false;
    let livedMs = 0;

    try {
      const res = await fetch(`/api/citadel/${encodeURIComponent(link.id)}/live`, {
        method: "GET",
        headers: { [SECRET_HEADER]: link.secret, accept: "text/event-stream" },
        signal: controller.signal,
      });
      if (stale()) {
        res.body?.cancel().catch(() => {});
        return;
      }
      if (GONE_STATUSES.includes(res.status)) {
        markGone();
        return;
      }
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      streamOpen = true;
      streamOpenedAt = Date.now();
      backoffAttempt = 0;
      flushAttempt = 0;
      clearAwayTimer();
      if (phase !== "live") {
        phase = "live";
        invalidate();
      }
      if (queue.length > 0) void flushQueue();

      const reader = res.body.getReader();
      streamReader = reader;
      const parser = createSseParser();

      while (true) {
        const { value, done } = await reader.read();
        if (stale()) return;
        if (done) {
          for (const event of parser.end()) handleLiveEvent(link.id, event);
          cleanEof = true;
          break;
        }
        if (value) {
          for (const event of parser.push(value)) handleLiveEvent(link.id, event);
        }
      }
      livedMs = Date.now() - streamOpenedAt;
    } catch {
      if (stale()) return;
    } finally {
      if (gen === streamGen) {
        streamOpen = false;
        streamController = null;
        streamReader = null;
        clearFlushTimer();
      }
    }

    if (stale()) return;
    startAwayTimer();
    const immediate = cleanEof && streamGotEvent && livedMs >= ROLLOVER_MIN_MS;
    scheduleReconnect(immediate);
  }

  function connectStream(): void {
    if (openCount === 0 || !shared || phase === "gone") return;
    clearBackoffTimer();
    const prevController = streamController;
    const prevReader = streamReader;
    streamController = null;
    streamReader = null;
    prevController?.abort();
    prevReader?.cancel().catch(() => {});

    const link = shared;
    const gen = ++streamGen;
    const controller = new AbortController();
    streamController = controller;
    streamOpen = false;
    streamGotEvent = false;
    startAwayTimer();
    void runStream(gen, link, controller);
  }

  function loadForShared(next: Shared): void {
    const kept = readTogetherKept(next.id);
    shared = next;
    myKey = kept.key;
    serverMe = kept.me;
    queue = kept.queue;
    mates = EMPTY_MATES;
    opened = readOpened(next.id);
    lastRev = -1;
    confirmedPending = [];
    resyncInFlight = false;
    resyncTargetRev = -1;
    resyncGen += 1;
    phase = "live";
    backoffAttempt = 0;
    flushAttempt = 0;
    lastSentPlace = null;
    pendingPlace = null;
  }

  function clearSharedRuntime(): void {
    shared = null;
    myKey = null;
    aloneHighlights = readAloneHighlights(plan.bookId);
    serverMe = { highlights: [], notes: [] };
    queue = [];
    mates = EMPTY_MATES;
    opened = EMPTY_OPENED;
    lastRev = -1;
    confirmedPending = [];
    resyncInFlight = false;
    resyncTargetRev = -1;
    resyncGen += 1;
    phase = entering ? "joining" : "alone";
    backoffAttempt = 0;
    flushAttempt = 0;
    lastSentPlace = null;
    pendingPlace = null;
  }

  function syncFromCitadel(notify = true): void {
    seenKeptCount = changeCount();
    const next = readKept(plan).shared;
    const prevId = shared?.id ?? null;
    const nextId = next?.id ?? null;
    const emit = () => {
      if (notify) invalidate();
      else snapshot = null;
    };
    if (prevId === nextId) {
      if (next && shared && (next.name !== shared.name || next.tint !== shared.tint || next.secret !== shared.secret || next.bookId !== shared.bookId)) {
        shared = next;
        emit();
      }
      return;
    }
    stopStream();
    if (next) {
      loadForShared(next);
      emit();
      if (openCount > 0) connectStream();
    } else {
      clearSharedRuntime();
      emit();
    }
  }

  function onStorage({ key }: StorageEvent): void {
    if (key === null || key === HIGHLIGHTS_KEY + plan.bookId) {
      aloneHighlights = readAloneHighlights(plan.bookId);
      invalidate();
    }
    if (shared && (key === null || key === OPENED_KEY + shared.id)) {
      opened = readOpened(shared.id);
      invalidate();
    }
  }

  function onVisibility(): void {
    if (isHidden()) {
      clearPlaceTimer();
      pendingPlace = null;
      return;
    }
    if (openCount > 0 && shared && phase !== "gone" && !streamOpen) {
      backoffAttempt = 0;
      connectStream();
    } else if (latestPlace) {
      sendOrSchedulePlace(latestPlace);
    }
  }

  function onOnline(): void {
    if (openCount > 0 && shared && phase !== "gone" && !streamOpen) {
      backoffAttempt = 0;
      connectStream();
    } else if (openCount > 0 && streamOpen && shared && phase !== "gone" && queue.length > 0) {
      flushAttempt = 0;
      void flushQueue();
    }
  }

  function ensureWatching(): void {
    if (watchingStorage || typeof window === "undefined") return;
    watchingStorage = true;
    unwatchKept = watchKept(syncFromCitadel);
    window.addEventListener("storage", onStorage);
  }

  function maybeStopWatching(): void {
    if (!watchingStorage || listeners.size > 0 || openCount > 0) return;
    watchingStorage = false;
    unwatchKept();
    unwatchKept = () => {};
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  }

  function enqueueMark(change: MarksChange): void {
    if (!shared || phase === "gone") return;
    queue = [...queue, change];
    saveTogetherKept(shared.id, { me: persistedMe(), key: myKey, queue });
    invalidate();
    void flushQueue();
  }

  function saveAloneHighlight(mark: Highlight): void {
    const checked = checkHighlight(mark);
    if (!checked) return;
    const exists = aloneHighlights.some((h) => h.id === checked.id);
    if (exists) {
      aloneHighlights = aloneHighlights.map((h) => (h.id === checked.id ? checked : h));
    } else if (aloneHighlights.length < MAX_HIGHLIGHTS) {
      aloneHighlights = [...aloneHighlights, checked];
    } else {
      return;
    }
    writeAloneHighlights(plan.bookId, aloneHighlights);
    invalidate();
  }

  function computeState(): TogetherState {
    if (!shared) {
      return {
        phase: entering ? "joining" : "alone",
        id: null,
        bookId: null,
        me: null,
        highlights: aloneHighlights,
        notes: EMPTY_NOTES,
        mates: EMPTY_MATES,
        opened: EMPTY_OPENED,
      };
    }
    const mine = effectiveShared();
    return {
      phase,
      id: shared.id,
      bookId: shared.bookId ?? plan.bookId,
      me: { key: myKey ?? "", name: shared.name, tint: shared.tint },
      highlights: combineHighlights(aloneHighlights, mine.highlights),
      notes: mine.notes,
      mates,
      opened,
    };
  }

  async function enter(work: () => Promise<string | null>): Promise<string | null> {
    if (!shared) {
      entering = true;
      invalidate();
    }
    const problem = await work();
    entering = false;
    syncFromCitadel();
    if (!shared) invalidate();
    return problem;
  }

  return {
    subscribe(changed) {
      listeners.add(changed);
      ensureWatching();
      return () => {
        listeners.delete(changed);
        maybeStopWatching();
      };
    },

    get() {
      const count = changeCount();
      if (count !== seenKeptCount) {
        seenKeptCount = count;
        syncFromCitadel(false);
      }
      if (!snapshot) {
        snapshot = computeState();
      }
      return snapshot;
    },

    getOnServer: () => SERVER_STATE,

    open() {
      openCount += 1;
      if (openCount === 1) {
        ensureWatching();
        if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
        if (typeof window !== "undefined") window.addEventListener("online", onOnline);
        syncFromCitadel();
        if (shared && phase !== "gone" && !streamController) connectStream();
      }
      let closed = false;
      return () => {
        if (closed) return;
        closed = true;
        openCount = Math.max(0, openCount - 1);
        if (openCount === 0) {
          if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
          if (typeof window !== "undefined") window.removeEventListener("online", onOnline);
          stopStream();
          maybeStopWatching();
        }
      };
    },

    start: (name) => enter(() => citadel.share(name)),
    join: (id, name) => enter(() => citadel.join(id, name)),

    async leave() {
      const problem = await citadel.leave();
      if (problem) return problem;
      stopStream();
      clearSharedRuntime();
      invalidate();
      return null;
    },

    highlight(mark) {
      if (shared && phase !== "gone") {
        enqueueMark({
          put: {
            highlight: { id: mark.id, cell: mark.cell, start: mark.start, end: mark.end, quote: mark.quote },
          },
        });
        return;
      }
      saveAloneHighlight(mark);
    },

    unhighlight(id) {
      if (shared && phase !== "gone" && effectiveShared().highlights.some((h) => h.id === id)) {
        enqueueMark({ drop: { highlight: id } });
        return;
      }
      if (!aloneHighlights.some((h) => h.id === id)) return;
      aloneHighlights = aloneHighlights.filter((h) => h.id !== id);
      writeAloneHighlights(plan.bookId, aloneHighlights);
      invalidate();
    },

    putNote(note) {
      if (!shared || phase === "gone") return;
      enqueueMark({
        put: {
          note: { id: note.id, at: note.at, line: note.line, text: note.text, tint: note.tint, to: note.to },
        },
      });
    },

    dropNote(id) {
      if (!shared || phase === "gone") return;
      if (!effectiveShared().notes.some((n) => n.id === id)) return;
      enqueueMark({ drop: { note: id } });
    },

    openNote(id) {
      if (!shared) return;
      const clean = id.trim();
      if (!clean || opened.includes(clean)) return;
      opened = writeOpened(shared.id, [...opened, clean]);
      invalidate();
    },

    at(place) {
      latestPlace = { part: place.part, at: place.at, writing: place.writing };
      sendOrSchedulePlace(latestPlace);
    },
  };
}

const instances = new Map<string, Together>();

/** One live reading store per book. Shares the link and secret with citadelOf(plan). */
export function togetherOf(plan: Plan): Together {
  const known = instances.get(plan.bookId) ?? build(plan);
  instances.set(plan.bookId, known);
  return known;
}

/** Checks for unopened friends' notes in a shared book without opening a live stream. */
export async function waitingIn(bookId: string): Promise<Waiting | null> {
  const link = readSharedLink(bookId);
  if (!link) return null;

  let view: PageView;
  try {
    const res = await fetch(`/api/citadel/${encodeURIComponent(link.id)}/marks`, {
      method: "GET",
      headers: { [SECRET_HEADER]: link.secret },
      signal: AbortSignal.timeout(WAITING_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    view = (await res.json()) as PageView;
  } catch {
    return null;
  }

  if (!view || !Array.isArray(view.mates)) return null;
  const openedSet = new Set(readOpened(link.id));
  const unseen: { at: string }[] = [];
  const names: string[] = [];
  const seenNames = new Set<string>();

  for (const mate of view.mates) {
    if (!Array.isArray(mate.notes)) continue;
    for (const note of mate.notes) {
      if (!note || typeof note.id !== "string" || typeof note.at !== "string") continue;
      if (openedSet.has(note.id)) continue;
      unseen.push({ at: note.at });
      if (typeof mate.name === "string" && !seenNames.has(mate.name)) {
        seenNames.add(mate.name);
        names.push(mate.name);
      }
    }
  }

  const firstAt = firstNoteAt(unseen);
  if (!firstAt) return null;
  return { bookId, count: unseen.length, names, at: firstAt };
}
