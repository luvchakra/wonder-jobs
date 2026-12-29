import { NextResponse } from "next/server";
import { lessonKey, lessonsOf } from "@/domain/skills/courses";
import { BY_LINK, readShareCode } from "@/domain/skills/sharing";
import { requireSession } from "@/server/auth";
import { readJson } from "@/server/jobslake/http";
import { isErased } from "@/server/privacy/records";
import { rateLimit } from "@/server/rateLimit";
import { coursesListedFor } from "@/server/skillup/catalogue";
import { recordShare, sharingFor } from "@/server/skillup/sharing";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };
const say = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

async function member() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  return rateLimit(`skill-up-shares:${session.tenantId}`, { capacity: 30, refillPerSec: 0.2 }).ok ? session : say("Too many requests. Give it a minute.", 429);
}

/** GET: the courses and videos others sent this member, and those they sent with how many people opened each where the link could say (never who). */
export async function GET() {
  const session = await member();
  if (session instanceof NextResponse) return session;
  try {
    return NextResponse.json(await sharingFor(session.tenantId), { headers });
  } catch (e) {
    routeFailed("skill-up shares load failed", e);
    return say("Your shares couldn't be loaded just now.", 503);
  }
}

/** POST { do: "share" | "open", code?, course, lesson? }: this member made a link, or opened someone's; only a link sent before 29 December 2026 has a code. Only for a course they see listed (one for sale included); a link is made only for one open to everyone. */
export async function POST(req: Request) {
  const session = await member();
  if (session instanceof NextResponse) return session;
  const b = (await readJson(req, 1000)) as Record<string, unknown> | null;
  const code = readShareCode(b?.code);
  if (!b || (!code && b.code !== undefined && b.code !== BY_LINK) || (b.do !== "share" && b.do !== "open")) return say("Something was wrong with that request.", 400);
  const course = (await coursesListedFor(session))?.find((c) => c.slug === b.course);
  const lesson = course && lessonsOf(course).find((l) => l.id === b.lesson);
  if (!course || (b.lesson !== undefined && !lesson) || (b.do === "share" && course.limited)) return say("That isn't available.", 404);
  // A device still signed in after the account was deleted must not write it back into existence.
  if (await isErased(session.tenantId).catch(() => false)) return say("This account was deleted.", 410);
  try {
    await recordShare(session.tenantId, b.do === "share" ? "sent" : "got", code, lesson ? lessonKey(course, lesson) : course.slug);
    return NextResponse.json({ ok: true }, { headers });
  } catch (e) {
    routeFailed("skill-up share save failed", e);
    return say("That couldn't be saved just now.", 503);
  }
}
