import { NextResponse } from "next/server";
import { readReviewInput } from "@/domain/skills/reviews";
import { requireSession } from "@/server/auth";
import { HiringError } from "@/server/hiring";
import { readJson } from "@/server/jobslake/http";
import { routeFailed } from "@/server/platform/crash";
import { isErased } from "@/server/privacy/records";
import { rateLimit } from "@/server/rateLimit";
import { coursesListedFor, coursesOpenTo } from "@/server/skillup/catalogue";
import { removeReview, reportReview, reviewsFor, saveReview } from "@/server/skillup/reviews";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };
const say = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

async function member() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  return rateLimit(`skill-up-reviews:${session.tenantId}`, { capacity: 30, refillPerSec: 0.3 }).ok ? session : say("Too many requests. Give it a minute.", 429);
}
const failed = (what: string, e: unknown, words: string) => {
  if (e instanceof HiringError) return say(e.message, e.status);
  routeFailed(what, e);
  return say(words, 503);
};

/** GET ?course=: its ratings, reviews and learners, for a course this member sees listed. */
export async function GET(req: Request) {
  const session = await member();
  if (session instanceof NextResponse) return session;
  try {
    const slug = new URL(req.url).searchParams.get("course");
    const course = (await coursesListedFor(session))?.find((c) => c.slug === slug);
    return course ? NextResponse.json(await reviewsFor(session, course), { headers }) : say("That course isn't available.", 404);
  } catch (e) {
    return failed("skill-up reviews load failed", e, "The reviews couldn't be loaded just now.");
  }
}

/** POST { do: "save" | "remove" | "report", course, … }: this member's own review, or a report of someone's. Rating needs the course open to them. */
export async function POST(req: Request) {
  const session = await member();
  if (session instanceof NextResponse) return session;
  const b = (await readJson(req, 8000)) as Record<string, unknown> | null;
  if (!b || typeof b.course !== "string") return say("Something was wrong with that request.", 400);
  try {
    // A device still signed in after the account was deleted must not write it back into existence.
    if (await isErased(session.tenantId)) return say("This account was deleted.", 410);
    if (b.do === "remove") await removeReview(session, b.course);
    else {
      const course = (await (b.do === "save" ? coursesOpenTo : coursesListedFor)(session))?.find((c) => c.slug === b.course);
      if (!course) return say("That course isn't available.", 404);
      if (b.do === "save") {
        const input = readReviewInput(b.stars, b.text);
        if (!input) return say("Choose one to five stars, and keep the review under 1,000 characters.", 400);
        await saveReview(session, course, input, b.confirmed === true);
      } else if (b.do === "report") {
        const reason = typeof b.reason === "string" ? b.reason.trim() : "";
        if (reason.length < 3) return say("Say what's wrong with it.", 400);
        await reportReview(session, course, b.id, reason);
      } else return say("Something was wrong with that request.", 400);
    }
    return NextResponse.json({ ok: true }, { headers });
  } catch (e) {
    return failed("skill-up review save failed", e, "That couldn't be saved just now.");
  }
}
