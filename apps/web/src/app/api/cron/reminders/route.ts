import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { reminderCheck } from "@/server/scheduler/hourly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The reminders alone, for their backup on GitHub Actions (bearer CRON_SECRET). Vercel's own timer is `/api/cron/hourly/<hour>`. */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "CRON_SECRET is not configured on this deployment" }, { status: 503 });
  if (!bearerMatches(req, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const r = await reminderCheck();
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
