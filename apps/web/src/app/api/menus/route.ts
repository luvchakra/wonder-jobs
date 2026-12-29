import { NextResponse } from "next/server";
import { MENU_IDS } from "@/domain/navigation/menus";
import { feedbackButtonOn } from "@/server/feedback/button";
import { loadMenus } from "@/server/navigation/menus";
import { moduleRowOn } from "@/server/platform/moduleRow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Every arranged menu's order and hidden items, whether the sidebar shows the Feedback / complaints button, and whether
 * Find shows the job type bar: the same for everyone (set in WonderWorks Admin). Nothing in it is
 * anyone's data, so it's cached briefly at the edge: a change reaches every user within a minute.
 */
export async function GET() {
  const [menus, feedbackButton, moduleRow] = await Promise.all([loadMenus(), feedbackButtonOn(), moduleRowOn()]);
  const body = Object.fromEntries(MENU_IDS.map((m) => [m, { order: menus[m].order, hidden: menus[m].hidden }]));
  return NextResponse.json({ ...body, feedbackButton, moduleRow }, { headers: { "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } });
}
