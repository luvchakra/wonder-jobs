import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { courseBrief } from "@/domain/skills/courseCatalogue";
import { coursesListedFor } from "@/server/skillup/catalogue";

export const runtime = "nodejs";

/** GET: WonderWorks' own courses this member may open: those an admin opened to them (Admin → Courses), once the video storage is set up, and those for sale, with their price; every one for a platform admin. `?brief=1`: without their lessons, and only those with no note (what members get), for the suggestions on Find. Nothing about the caller is stored. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-courses:${session.tenantId}`, { capacity: 60, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const courses = await coursesListedFor(session);
  if (!courses) return NextResponse.json({ error: "The courses couldn't be loaded just now. Try again." }, { status: 503, headers: { "cache-control": "no-store" } });
  const brief = new URL(req.url).searchParams.get("brief") === "1";
  return NextResponse.json({ courses: brief ? courses.filter((c) => !c.note).map(courseBrief) : courses }, { headers: { "cache-control": "no-store" } });
}
