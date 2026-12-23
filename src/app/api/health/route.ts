import { connection } from "next/server";
import { hasApiKey } from "@/lib/sarvam/client";
import { jsonOk } from "@/lib/server/http";
import type { HealthResponse } from "@/lib/types";

export async function GET() {
  // Defer key lookup to request time when Cache Components is enabled.
  await connection();
  const body: HealthResponse = { live: hasApiKey() };
  return jsonOk(body);
}
