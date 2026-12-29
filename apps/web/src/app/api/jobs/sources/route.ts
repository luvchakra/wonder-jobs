import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { isOwnAccount } from "@/server/ownAccounts";
import { rateLimit } from "@/server/rateLimit";
import { sourceAvailability } from "@/server/jobs/search";
import { cronOwnsScheduling } from "@/server/workflow/cronCadence";
import { jobsLakeFlags } from "@/server/jobslake/flags";

export const runtime = "nodejs";

/**
 * What this deployment can do for the signed-in candidate: which job sources it can query
 * (credentialed ones report false until configured), and whether scheduled runs fire on the server.
 * The second answer decides who ticks the schedule — see `services/scheduler.ts`. `jobsLake` says
 * whether searches go through WorksLake (and stream) or straight to each source.
 * `notCounted` is there only for our own accounts: this browser's searches at /find then stay out of the numbers.
 */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`jobs-sources:${session.tenantId}`, { capacity: 60, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const f = jobsLakeFlags();
  const ours = await isOwnAccount(session.tenantId).catch(() => false);
  return NextResponse.json({ available: sourceAvailability(), scheduledRuns: cronOwnsScheduling() ? "server" : "browser", jobsLake: { search: f.jobsLakeSearchEnabled, streaming: f.jobsLakeStreamingEnabled }, ...(ours ? { notCounted: true } : {}) }, { headers: { "cache-control": "private, max-age=300" } });
}
