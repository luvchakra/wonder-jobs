import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/jobslake/access";
import { json } from "@/server/jobslake/http";
import { recentCrashes } from "@/server/platform/crash";

export const runtime = "nodejs";

/** Admin → Health: what broke on the live site in the last 30 days, newest first. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  return json({ crashes: await recentCrashes() });
}
