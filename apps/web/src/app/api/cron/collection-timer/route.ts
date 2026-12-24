import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { startScheduledCollection } from "@/server/gateway/collectionTimer";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Vercel Cron, eight times a day (vercel.json, bearer CRON_SECRET): starts the gateway collection on the GitHub Actions
 * runner. It only asks GitHub to start the run; nothing is collected on the site (server/gateway/collectionTimer.ts).
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "CRON_SECRET is not configured on this deployment" }, { status: 503 });
  if (!bearerMatches(req, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const r = await startScheduledCollection();
    console.info("[collection-timer]", r.summary);
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  } catch (e) {
    routeFailed("collection timer failed", e);
    return NextResponse.json({ ok: false, error: "Collection timer failed" }, { status: 500 });
  }
}
