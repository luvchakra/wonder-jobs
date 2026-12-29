import { NextResponse } from "next/server";
import { routeFailed } from "@/server/platform/crash";
import { dashboardAsks, refreshSkillUpTotals } from "@/server/skillup/totals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const answer = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * The WonderApps dashboard's Refresh: works Skill Up's totals out now. It answers only when they were worked out; the
 * figures themselves are read from the portal's views. The key is the one only the portal's database role can read.
 */
export async function POST(req: Request) {
  try {
    const asks = await dashboardAsks(req);
    if (asks === "no") return answer({ ok: false, error: "Unauthorized" }, 401);
    if (asks === "off") return answer({ ok: false, error: "Not set up here" }, 503);
    return answer({ ok: true, updated_at: await refreshSkillUpTotals() });
  } catch (e) {
    routeFailed("Skill Up totals failed", e);
    return answer({ ok: false, error: "Couldn't work the totals out. The last ones are unchanged." }, 500);
  }
}
