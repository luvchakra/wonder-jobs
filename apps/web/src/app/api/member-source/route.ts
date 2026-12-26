import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { saveMemberSource } from "@/server/memberSource";
import { rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";

/** Where a new member's visit began, sent once after they first sign in (lib/memberSource.ts). Kept only for a new account that has none. */
export async function POST(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  if (!rateLimit(`member-source:${session.tenantId}`, { capacity: 5, refillPerSec: 0.05 }).ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  await saveMemberSource({ id: session.tenantId }, await req.json().catch(() => null));
  return new NextResponse(null, { status: 204 });
}
