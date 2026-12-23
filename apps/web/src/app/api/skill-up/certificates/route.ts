import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { certificatesOf } from "@/server/skillup/study";

export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };

/** GET: this member's Skill Up certificates, newest first. */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-certificates:${session.tenantId}`, { capacity: 30, refillPerSec: 0.5 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  try {
    return NextResponse.json({ certificates: await certificatesOf(session.tenantId) }, { headers });
  } catch {
    return NextResponse.json({ error: "Your certificates couldn't be loaded just now." }, { status: 503, headers });
  }
}
