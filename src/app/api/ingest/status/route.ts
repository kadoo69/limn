import { connection, type NextRequest } from "next/server";
import { getParseJobStatus } from "@/lib/sarvam/documentAi";
import { handleRouteError, jsonOk } from "@/lib/server/http";
import { assertRateLimit } from "@/lib/server/rateLimit";
import { JobIdSchema, parseOrThrow } from "@/lib/server/validate";
import type { IngestStatusResponse } from "@/lib/types";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  // Outside the try block: Next.js uses a thrown signal here while building.
  await connection();
  try {
    await assertRateLimit(req, "ingestStatus");
    const rawJobId = req.nextUrl.searchParams.get("jobId");
    const jobId = parseOrThrow(JobIdSchema, rawJobId);

    const status: IngestStatusResponse = await getParseJobStatus(jobId);
    return jsonOk(status);
  } catch (err) {
    return handleRouteError(err);
  }
}
