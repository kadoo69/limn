import {
  SECRET_HEADER,
  type CitadelView, type Invitation, type JoinCitadel, type Lamps, type MadeCitadel, type Room, type SharedBook, type Things,
} from "@/lib/citadel/types";
import type { BookGraph } from "@/lib/types";

/** The server's answer when it is not a yes. status 0 means that no answer came. */
export class Refused extends Error {
  constructor(readonly status: number, message: string, readonly code = "") {
    super(message);
  }
}

const PATIENCE_MS = 12_000;

// Apart from api.ts, so the palace does not load the code of the reading page.
async function ask<T>(path: string, method: "GET" | "POST" | "PUT", secret?: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/citadel${path}`, {
      method,
      headers: { ...(body ? { "content-type": "application/json" } : {}), ...(secret ? { [SECRET_HEADER]: secret } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    if (response.ok) return (await response.json()) as T;
  } catch {
    throw new Refused(0, "");
  }
  const { error } = (await response.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
  throw new Refused(response.status, error?.message ?? "", error?.code ?? "");
}

export const calls = {
  make: (bookId: string) => ask<MadeCitadel>("", "POST", undefined, { bookId }),
  makeBook: (book: SharedBook) => ask<MadeCitadel>("", "POST", undefined, { book }),
  look: (id: string) => ask<Invitation>(`/${encodeURIComponent(id)}/join`, "GET"),
  join: (id: string, secret: string, body: JoinCitadel) => ask<CitadelView>(`/${encodeURIComponent(id)}/join`, "POST", secret, body),
  book: (id: string, secret: string) => ask<BookGraph>(`/${encodeURIComponent(id)}/book`, "GET", secret),
  read: (id: string, secret: string) => ask<CitadelView>(`/${id}`, "GET", secret),
  putRoom: (id: string, secret: string, nodeId: string, room: Room) => ask<CitadelView>(`/${id}/room`, "PUT", secret, { nodeId, room }),
  putLamps: (id: string, secret: string, lamps: Lamps) => ask<CitadelView>(`/${id}/lamps`, "PUT", secret, { lamps }),
  leave: (id: string, secret: string) => ask<Things>(`/${id}/leave`, "POST", secret),
};

/** Plain words for the reader. Nothing made in the browser is ever lost by a failure here. */
export function explain(error: unknown): string {
  if (error instanceof Refused && error.code === "SHARING_UNAVAILABLE" && error.message) {
    return error.message;
  }
  const status = error instanceof Refused ? error.status : 0;
  if (status === 0 || status >= 500) return "The connection dropped. Everything you made is still in this browser, so you can try again.";
  if (status === 429) return "That was a lot in a short time. Wait a minute, then try again.";
  return (error as Refused).message || "That did not work. Everything you made is still in this browser.";
}
