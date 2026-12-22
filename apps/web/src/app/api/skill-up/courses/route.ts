import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { isAdminSession } from "@/server/jobslake/access";
import { rateLimit } from "@/server/rateLimit";
import { coursesFor } from "@/server/skillup/courses";

export const runtime = "nodejs";

/** GET: WonderWorks' own courses this member may open. A draft is returned only to a platform admin. Nothing about the caller is stored. */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-courses:${session.tenantId}`, { capacity: 60, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  return NextResponse.json({ courses: coursesFor(isAdminSession(session)) }, { headers: { "cache-control": "no-store" } });
}
