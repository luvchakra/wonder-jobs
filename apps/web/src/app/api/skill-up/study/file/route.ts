import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { coursesOpenTo } from "@/server/skillup/catalogue";
import { downloadsOf, hidesPrintedCards } from "@/domain/skills/study";
import { mediaFile, mediaKeys, signedUrl } from "@/server/skillup/courseMedia";
import { studyPack } from "@/server/skillup/study";
import { zipWithout } from "@/server/skillup/zip";

export const runtime = "nodejs";

/** GET ?course=<slug>&file=<name>: opens one of the course's downloads through a link that works for ten minutes. Only a file the course lists. The zip of everything is sent from here without the printed flashcards, which it was made with. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-file:${session.tenantId}`, { capacity: 30, refillPerSec: 0.5 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const q = new URL(req.url).searchParams;
  const keys = await mediaKeys();
  const course = (await coursesOpenTo(session))?.find((c) => c.slug === q.get("course"));
  const pack = course && keys ? await studyPack(course.slug, keys).catch(() => null) : null;
  const file = pack && downloadsOf(pack).find((f) => f.name === q.get("file"));
  if (!course || !keys || !file) return NextResponse.json({ error: "That file isn't available." }, { status: 404, headers: { "cache-control": "no-store" } });
  if (pack && file.name.endsWith(".zip") && hidesPrintedCards(pack)) {
    const stored = await mediaFile(keys, `${course.slug}/${file.name}`);
    if (!stored) return NextResponse.json({ error: "The files couldn't be opened just now. Try again." }, { status: 502, headers: { "cache-control": "no-store" } });
    const zip = zipWithout(stored, (name) => /flashcards\.pdf$/i.test(name));
    // Sent as a stream: a whole answer has a size limit that a course's files can pass.
    return new NextResponse(new Blob([new Uint8Array(zip)]).stream(), { headers: { "content-type": "application/zip", "content-length": String(zip.length), "content-disposition": `attachment; filename="${course.slug}-resources.zip"`, "cache-control": "no-store" } });
  }
  return NextResponse.redirect(signedUrl(keys, `${course.slug}/${file.name}`, { seconds: 600 }), { status: 302, headers: { "cache-control": "no-store" } });
}
