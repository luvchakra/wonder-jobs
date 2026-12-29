import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { lessonOpenTo } from "@/server/skillup/catalogue";
import { lessonMedia, mediaKeys } from "@/server/skillup/courseMedia";
import { videoForAnyone } from "@/server/skillup/share";
import { addressKey } from "@/server/visitorFind";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };

/** For everyone without an account together, on this server: a phone network's people share an address, so theirs is the wider limit. */
const VISITORS = { capacity: 300, refillPerSec: 2 };
const VISITOR = { capacity: 40, refillPerSec: 0.2 };

/**
 * GET ?course=<slug>&lesson=<id>: a short-lived link to one lesson's video, with its captions, for a member who may open
 * that lesson. Without an account, only for a video whose shared link plays for anyone; nothing about the visit is saved.
 */
export async function GET(req: Request) {
  const session = await requireSession();
  // Suspended, or yet to accept the notice: refused as everywhere. Only someone signed out is a visitor.
  if (session instanceof NextResponse && session.status !== 401) return session;
  const visitor = session instanceof NextResponse;
  const limits = visitor ? [rateLimit(addressKey(req, "skill-up-video"), VISITOR), rateLimit("skill-up-video:visitors", VISITORS)] : [rateLimit(`skill-up-video:${session.tenantId}`, { capacity: 40, refillPerSec: 0.5 })];
  for (const rl of limits) if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { ...headers, "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  const keys = await mediaKeys();
  const { course, lesson } = (visitor ? await videoForAnyone(q.get("course"), q.get("lesson")) : await lessonOpenTo(session, q.get("course"), q.get("lesson"))) ?? {};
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
