import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { runHourly } from "@/server/scheduler/hourly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Vercel Cron, bearer CRON_SECRET, once for every hour but the daily run's (vercel.json, HOURLY_CRONS): the free plan
 * runs each entry once a day, at any minute of its hour, so the address says which hour it is.
 */
export async function GET(req: Request, { params }: { params: Promise<{ hour: string }> }) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "CRON_SECRET is not configured on this deployment" }, { status: 503 });
  if (!bearerMatches(req, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { hour } = await params;
  if (!/^([01]?\d|2[0-3])$/.test(hour)) return NextResponse.json({ error: "No such hour" }, { status: 404 });
  const r = await runHourly(Number(hour));
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
