import { hashOf, readMember } from "@/lib/server/citadel/people";
import { handleRouteError } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { pageViewFor, personKey, togetherHub } from "@/lib/server/together/hub";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEEP_ALIVE_MS = 15_000;
const MAX_STREAM_MS = 240_000;
const encoder = new TextEncoder();

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertRateLimit(req, "togetherLive");
    const hash = hashOf(req);
    const { citadel, me } = await readMember((await params).id, hash);
    const myKey = personKey(citadel.id, me.hash);

    let cleanup = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (req.signal.aborted) {
          controller.close();
          return;
        }
        let closed = false;
        let disconnect = () => {};
        let pingTimer: ReturnType<typeof setInterval> | undefined = undefined;
        let lifeTimer: ReturnType<typeof setTimeout> | undefined = undefined;

        cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(pingTimer);
          clearTimeout(lifeTimer);
          req.signal.removeEventListener("abort", cleanup);
          disconnect();
          try {
            controller.close();
          } catch {
            // Stream was already closed or cancelled.
          }
        };

        const write = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup();
          }
        };

        // Send the initial page before joining the hub so no later event can arrive ahead of it.
        write(`data: ${JSON.stringify({ type: "page", view: pageViewFor(citadel, me) })}\n\n`);
        if (closed) return;
        disconnect = togetherHub().connect(citadel.id, myKey, {
          send: (event) => write(`data: ${JSON.stringify(event)}\n\n`),
          close: cleanup,
        });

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
