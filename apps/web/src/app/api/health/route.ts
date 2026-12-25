import { NextResponse } from "next/server";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Is the live site up and able to read its database? Asked by .github/workflows/site-check.yml. Says nothing else. */
export async function GET() {
  const headers = { "cache-control": "no-store" };
  try {
    await stateStore.get(PLATFORM_TENANT, "wj.look");
    return NextResponse.json({ ok: true }, { headers });
  } catch (e) {
    console.error("[health] database unreadable:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
