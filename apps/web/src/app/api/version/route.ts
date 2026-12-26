import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Which version answers here, so the release pipeline can tell when a new one is up (docs/RELEASES.md). */
export function GET() {
  return NextResponse.json({ version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "local" }, { headers: { "cache-control": "no-store" } });
}
