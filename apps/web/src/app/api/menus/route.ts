import { NextResponse } from "next/server";
import { MENU_IDS } from "@/domain/navigation/menus";
import { feedbackButtonOn } from "@/server/feedback/button";
import { loadMenus } from "@/server/navigation/menus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Every arranged menu's order and hidden items, and whether the sidebar shows the Feedback / complaints button: the same for everyone (set in WonderWorks Admin). Nothing in it is
 * anyone's data, so it's cached briefly at the edge: a change reaches every user within a minute.
 */
export async function GET() {
  const [menus, feedbackButton] = await Promise.all([loadMenus(), feedbackButtonOn()]);
  const body = Object.fromEntries(MENU_IDS.map((m) => [m, { order: menus[m].order, hidden: menus[m].hidden }]));
  return NextResponse.json({ ...body, feedbackButton }, { headers: { "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } });
}
