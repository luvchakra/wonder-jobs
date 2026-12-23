import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { coursesOpenTo } from "@/server/skillup/catalogue";

export const runtime = "nodejs";

/** GET: WonderWorks' own courses this member may open: those an admin opened to them (Admin → Courses), once the video storage is set up; every one for a platform admin. Nothing about the caller is stored. */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-courses:${session.tenantId}`, { capacity: 60, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const courses = await coursesOpenTo(session);
  if (!courses) return NextResponse.json({ error: "The courses couldn't be loaded just now. Try again." }, { status: 503, headers: { "cache-control": "no-store" } });
  return NextResponse.json({ courses }, { headers: { "cache-control": "no-store" } });
}
