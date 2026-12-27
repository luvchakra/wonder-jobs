import { NextResponse } from "next/server";

// Made once, with the build: a version never changes, and the release pipeline asks every few seconds while it waits.
export const dynamic = "force-static";

/** Which version answers here, so the release pipeline can tell when a new one is up (docs/RELEASES.md). */
export function GET() {
  return NextResponse.json({ version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "local" }, { headers: { "cache-control": "public, max-age=0, must-revalidate" } });
}
