import { CITADEL_ID } from "@/lib/citadel/types";
import { hashOf, readMember } from "@/lib/server/citadel/people";
import type { StoredCitadel, StoredPerson } from "@/lib/server/citadel/store";
import { handleRouteError, HttpError } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { pageViewFor, personKey, togetherHub } from "@/lib/server/together/hub";
import type { LiveEvent } from "@/lib/together/types";

const KEEP_ALIVE_MS = 15_000;
const MAX_STREAM_MS = 240_000;
const encoder = new TextEncoder();

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertRateLimit(req, "togetherLive");
    const hash = hashOf(req);
    const { id } = await params;
    if (!CITADEL_ID.test(id)) {
      throw new HttpError(404, "CITADEL_NOT_FOUND", "There is no palace at this link.");
    }
    const myKey = personKey(id, hash);

    // Connect before reading disk so concurrent leave or mark updates are never missed.
    const gate: {
      held: LiveEvent[] | null;
      kicked: boolean;
      deliver: ((event: LiveEvent) => void) | null;
      close: (() => void) | null;
    } = {
      held: [],
      kicked: false,
      deliver: null,
      close: null,
    };

    const connection = togetherHub().prepare(id, myKey, {
      send(event) {
        if (gate.kicked) return;
        if (gate.deliver) gate.deliver(event);
        else gate.held?.push(event);
      },
      close() {
        gate.kicked = true;
        gate.held = null;
        gate.close?.();
      },
    });

    let citadel: StoredCitadel;
    let me: StoredPerson;
    try {
      ({ citadel, me } = await readMember(id, hash));
    } catch (err) {
      connection.disconnect();
      throw err;
    }

    if (gate.kicked) {
      connection.disconnect();
      throw new HttpError(403, "NOT_INSIDE", "You are not in this palace.");
    }

    let cleanup = () => {
      connection.disconnect();
    };
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (req.signal.aborted || gate.kicked || !connection.activate()) {
          connection.disconnect();
          controller.close();
          return;
        }
        let closed = false;
        let pingTimer: ReturnType<typeof setInterval> | undefined = undefined;
        let lifeTimer: ReturnType<typeof setTimeout> | undefined = undefined;

        cleanup = () => {
          if (closed) return;
          closed = true;
          gate.deliver = null;
          gate.close = null;
          gate.held = null;
          clearInterval(pingTimer);
          clearTimeout(lifeTimer);
          req.signal.removeEventListener("abort", cleanup);
          connection.disconnect();
          try {
            controller.close();
          } catch {
            // Stream was already closed or cancelled.
          }
        };
        gate.close = cleanup;

        const write = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup();
          }
        };
        const writeEvent = (event: LiveEvent) => write(`data: ${JSON.stringify(event)}\n\n`);

        // Send the snapshot first, then replay only held events newer than its revision.
        const initialView = pageViewFor(citadel, me);
        const initialRev = initialView.rev;
        writeEvent({ type: "page", view: initialView });
        if (closed) return;

        let sawNewerPage = false;
        while (gate.held && gate.held.length > 0) {
          const batch = gate.held;
          gate.held = [];
          for (const event of batch) {
            if (closed) return;
            if (event.type === "page") {
              if (event.view.rev > initialRev) {
                sawNewerPage = true;
                writeEvent(event);
              }
            } else if (event.type === "marks") {
              if (event.rev > initialRev) writeEvent(event);
            } else if (sawNewerPage) {
              writeEvent(event);
            }
          }
        }
        if (closed) return;
        gate.held = null;
        gate.deliver = writeEvent;

        pingTimer = setInterval(() => write(": keep-alive\n\n"), KEEP_ALIVE_MS);
        lifeTimer = setTimeout(cleanup, MAX_STREAM_MS);
        req.signal.addEventListener("abort", cleanup, { once: true });
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
