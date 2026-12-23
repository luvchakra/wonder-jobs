import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { isTestId } from "@/domain/skills/study";
import { coursesOpenTo } from "@/server/skillup/catalogue";
import { mediaKeys } from "@/server/skillup/courseMedia";
import { MAX_ANSWER, saveAnswers, saveAssignment, startTest, studyPack, studyView, StudyError, submitTest } from "@/server/skillup/study";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };
const say = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

/** The course, if this member may open it, and its pack. */
async function open(slug: unknown) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-study:${session.tenantId}`, { capacity: 90, refillPerSec: 1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const keys = await mediaKeys();
  const courses = await coursesOpenTo(session);
  if (!courses) return say("The course couldn't be loaded just now. Try again.", 503);
  const course = courses.find((c) => c.slug === slug);
  if (!course || !keys) return say("That course isn't available.", 404);
  try {
    return { session, course, pack: await studyPack(course.slug, keys) };
  } catch (e) {
    console.warn(`[skill-up] ${course.slug} study pack:`, e instanceof Error ? e.message : "unknown");
    return say("The quizzes couldn't be reached just now. Try again.", 502);
  }
}

/** GET ?course=<slug>: what the course has besides its lessons, and how this member has done. `{ study: null }` when it has nothing yet. */
export async function GET(req: Request) {
  const at = await open(new URL(req.url).searchParams.get("course"));
  if (at instanceof NextResponse) return at;
  try {
    return NextResponse.json({ study: at.pack ? await studyView(at.session.tenantId, at.course, at.pack) : null }, { headers });
  } catch (e) {
    console.error("[skill-up] study load failed:", e instanceof Error ? e.message : "unknown");
    return say("Your results couldn't be loaded just now. Try again.", 503);
  }
}

/**
 * POST { course, do: "start", test, name? } → a paper (questions without their answers; the one already started, if there is one).
 * POST { course, do: "save", attempt, answers, marked } → the answers so far, kept.
 * POST { course, do: "submit", attempt, answers } → the mark.
 * POST { course, do: "assignment", module, text } → the saved answer and the model answer.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_ANSWER * 4 + 4000) return say("That's too long.", 413);
  let b: Record<string, unknown> | null = null;
  try {
    b = JSON.parse(raw);
  } catch {
    /* answered below */
  }
  if (!b || typeof b !== "object") return say("Something was wrong with that request.", 400);
  const at = await open(b.course);
  if (at instanceof NextResponse) return at;
  const { session, course, pack } = at;
  if (!pack) return say("This course has no quizzes yet.", 404);
  try {
    if (b.do === "start" && isTestId(b.test)) return NextResponse.json(await startTest(session.tenantId, course, pack, b.test, b.name), { headers });
    if (b.do === "save") return NextResponse.json(await saveAnswers(session.tenantId, course.slug, pack, b.attempt, b.answers, b.marked), { headers });
    if (b.do === "submit") return NextResponse.json(await submitTest(session.tenantId, course, pack, b.attempt, b.answers), { headers });
    if (b.do === "assignment") return NextResponse.json(await saveAssignment(session.tenantId, course.slug, pack, b.module, b.text), { headers });
    return say("Something was wrong with that request.", 400);
  } catch (e) {
    if (e instanceof StudyError) return say(e.message, e.status);
    console.error("[skill-up] study save failed:", e instanceof Error ? e.message : "unknown");
    return say("That couldn't be saved just now. Try again.", 503);
  }
}
