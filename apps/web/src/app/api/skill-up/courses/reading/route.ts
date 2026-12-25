import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { lessonOpenTo } from "@/server/skillup/catalogue";
import { readingOf } from "@/server/skillup/written";
import { WRITTEN_COURSES } from "@/server/skillup/written/index";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };

/** GET ?course=<slug>&lesson=<id>: one written lesson's text, for a member who may open that lesson. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-reading:${session.tenantId}`, { capacity: 60, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  // Only a lesson the course still lists: an admin can turn one off.
  const open = await lessonOpenTo(session, q.get("course"), q.get("lesson"));
  const reading = open && readingOf(WRITTEN_COURSES, open.course.slug, open.lesson.id);
  if (!reading) return NextResponse.json({ error: "That lesson isn't available." }, { status: 404, headers });
  return NextResponse.json(reading, { headers });
}
