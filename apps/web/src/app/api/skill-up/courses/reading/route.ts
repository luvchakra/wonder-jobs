import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { lessonsOf } from "@/domain/skills/courses";
import { rateLimit } from "@/server/rateLimit";
import { coursesOpenTo } from "@/server/skillup/catalogue";
import { readingOf } from "@/server/skillup/written";
import { WRITTEN_COURSES } from "@/server/skillup/written/index";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };

/** GET ?course=<slug>&lesson=<id>: one written lesson's text, for a member who may open that course. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-reading:${session.tenantId}`, { capacity: 60, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  const course = (await coursesOpenTo(session))?.find((c) => c.slug === q.get("course"));
  // Only a lesson the course still lists: an admin can turn one off.
  const lesson = course && lessonsOf(course).find((l) => l.id === q.get("lesson"));
  const reading = course && lesson && readingOf(WRITTEN_COURSES, course.slug, lesson.id);
  if (!reading) return NextResponse.json({ error: "That lesson isn't available." }, { status: 404, headers });
  return NextResponse.json(reading, { headers });
}
