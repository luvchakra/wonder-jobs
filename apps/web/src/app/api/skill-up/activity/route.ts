import { NextResponse } from "next/server";
import { lessonKey, lessonsOf } from "@/domain/skills/courses";
import { requireSession } from "@/server/auth";
import { readJson } from "@/server/jobslake/http";
import { isErased } from "@/server/privacy/records";
import { rateLimit } from "@/server/rateLimit";
import { recordLearning } from "@/server/skillup/activity";
import { coursesOpenTo } from "@/server/skillup/catalogue";

export const runtime = "nodejs";
const answer = (status: number, error?: string) => NextResponse.json(error ? { error } : { ok: true }, { status, headers: { "cache-control": "no-store" } });

/** POST { course, lesson, seconds, open, done, touch, audio }: time this member spent on a lesson, added to their own log. Only for a lesson they may open. */
export async function POST(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-activity:${session.tenantId}`, { capacity: 30, refillPerSec: 0.2 });
  if (!rl.ok) return answer(429, "Too many requests.");
  const b = (await readJson(req, 2000)) as Record<string, unknown> | null;
  if (!b || typeof b.seconds !== "number" || !Number.isFinite(b.seconds)) return answer(400, "Something was wrong with that request.");
  const course = (await coursesOpenTo(session))?.find((c) => c.slug === b.course);
  const lesson = course && lessonsOf(course).find((l) => l.id === b.lesson);
  if (!course || !lesson) return answer(404, "That lesson isn't available.");
  // A device still signed in after the account was deleted must not write it back into existence.
  if (await isErased(session.tenantId).catch(() => false)) return answer(410, "This account was deleted.");
  try {
    await recordLearning(session.tenantId, { key: lessonKey(course, lesson), seconds: b.seconds, open: b.open === true, done: b.done === true, touch: b.touch === true, audio: b.audio === true });
    return answer(200);
  } catch (e) {
    console.error("[skill-up] activity save failed:", e instanceof Error ? e.message : "unknown");
    return answer(503, "That couldn't be saved just now.");
  }
}
