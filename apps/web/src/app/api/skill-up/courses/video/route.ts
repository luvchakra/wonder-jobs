import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { isAdminSession } from "@/server/jobslake/access";
import { rateLimit } from "@/server/rateLimit";
import { lessonsOf } from "@/domain/skills/courses";
import { coursesFor } from "@/server/skillup/courses";
import { lessonMedia, mediaKeys } from "@/server/skillup/courseMedia";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };

/** GET ?course=<slug>&lesson=<id>: a short-lived link to one lesson's video, with its captions, for a member who may open that course. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-video:${session.tenantId}`, { capacity: 40, refillPerSec: 0.5 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  const keys = await mediaKeys();
  const course = coursesFor(isAdminSession(session), !!keys).find((c) => c.slug === q.get("course"));
  const lesson = course && lessonsOf(course).find((l) => l.id === q.get("lesson"));
  if (!course || !lesson?.file) return NextResponse.json({ error: "That lesson isn't available." }, { status: 404, headers });
  if (!keys) return NextResponse.json({ error: "Videos aren't set up yet. Add the course video keys in Admin → Settings → Platform keys." }, { status: 503, headers });
  const media = await lessonMedia(keys, `${course.slug}/${lesson.file}`);
  if (!media.ok) {
    console.warn(`[skill-up] ${course.slug}/${lesson.id}: ${media.reason}`);
    const error = media.reason === "missing" ? "This lesson's video isn't uploaded yet." : "The video couldn't be reached just now. Try again.";
    return NextResponse.json({ error }, { status: media.reason === "missing" ? 404 : 502, headers });
  }
  return NextResponse.json({ url: media.url, captions: media.captions }, { headers });
}
