import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { isAdminSession } from "@/server/jobslake/access";
import { rateLimit } from "@/server/rateLimit";
import { lessonsOf } from "@/domain/skills/courses";
import { coursesFor } from "@/server/skillup/courses";
import { lessonFilm, mediaKeys } from "@/server/skillup/courseMedia";
import { soundOf } from "@/server/skillup/lessonAudio";

export const runtime = "nodejs";
export const maxDuration = 30;
const headers = { "cache-control": "no-store" };

/** GET ?course=<slug>&lesson=<id>: one lesson's sound without its picture, for a member who may open that course. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-audio:${session.tenantId}`, { capacity: 30, refillPerSec: 0.2 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  const keys = await mediaKeys();
  const course = coursesFor(isAdminSession(session), !!keys).find((c) => c.slug === q.get("course"));
  const lesson = course && lessonsOf(course).find((l) => l.id === q.get("lesson"));
  if (!course || !lesson?.file || !keys) return NextResponse.json({ error: "That lesson isn't available." }, { status: 404, headers });
  const film = await lessonFilm(keys, `${course.slug}/${lesson.file}`);
  const sound = film && soundOf(film);
  if (!sound) {
    console.warn(`[skill-up] ${course.slug}/${lesson.id}: no sound (${film ? "unreadable" : "unreachable"})`);
    return NextResponse.json({ error: "The lesson's sound couldn't be opened." }, { status: 502, headers });
  }
  // Sent in pieces: a whole answer is capped at 4.5 MB. The browser keeps its copy for a day, for this member only.
  const PIECE = 256 * 1024;
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (at >= sound.length) return c.close();
      c.enqueue(new Uint8Array(sound.subarray(at, (at += PIECE))));
    },
  });
  return new Response(body, { headers: { "content-type": "audio/mp4", "cache-control": "private, max-age=86400", vary: "cookie" } });
}
