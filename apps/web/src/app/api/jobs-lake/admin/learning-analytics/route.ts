import { NextResponse } from "next/server";
import { readPeriod } from "@/domain/skills/analytics";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { json } from "@/server/jobslake/http";
import { readAnalytics, readCourseAnalytics } from "@/server/skillup/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET ?days=30&admins=1 → Skill Up's figures; with &course=<slug>, that course's lessons and tests. Totals only, never who. Platform admins only. */
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const q = new URL(req.url).searchParams;
  const admins = q.get("admins") === "1";
  const slug = q.get("course");
  try {
    if (!slug) return json(await readAnalytics(readPeriod(q.get("days")), admins));
    const one = await readCourseAnalytics(slug, admins);
    return one ? json(one) : jlError("NOT_FOUND", "There is no such course.", 404);
  } catch (e) {
    console.error("[skill-up] analytics failed:", e instanceof Error ? e.message : "unknown");
    return jlError("INTERNAL", "The figures couldn't be read just now. Try again.", 503);
  }
}
