import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { isAdminSession } from "@/server/jobslake/access";
import { rateLimit } from "@/server/rateLimit";
import { coursesFor } from "@/server/skillup/courses";
import { mediaKeys, signedUrl } from "@/server/skillup/courseMedia";
import { studyPack } from "@/server/skillup/study";

export const runtime = "nodejs";

/** GET ?course=<slug>&file=<name>: opens one of the course's downloads through a link that works for ten minutes. Only a file the course lists. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-file:${session.tenantId}`, { capacity: 30, refillPerSec: 0.5 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  const keys = await mediaKeys();
  const course = coursesFor(isAdminSession(session), !!keys).find((c) => c.slug === q.get("course"));
  const pack = course && keys ? await studyPack(course.slug, keys).catch(() => null) : null;
  const file = pack?.files.find((f) => f.name === q.get("file"));
  if (!course || !keys || !file) return NextResponse.json({ error: "That file isn't available." }, { status: 404, headers: { "cache-control": "no-store" } });
  return NextResponse.redirect(signedUrl(keys, `${course.slug}/${file.name}`, { seconds: 600 }), { status: 302, headers: { "cache-control": "no-store" } });
}
