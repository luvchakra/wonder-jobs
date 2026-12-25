import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth";
import { capabilityDecision } from "@/server/modules/responses";
import { rateLimit } from "@/server/rateLimit";
import { suggestFor } from "@/server/skillup/suggest";

export const runtime = "nodejs";
export const maxDuration = 30;

/** What someone looks for in a therapist is about their health: never sent to a model. */
const PRIVATE = new Set(["therapists"]);

const Body = z.object({
  query: z.string().trim().max(160),
  module: z.string().regex(/^[a-z]{2,20}$/),
  listings: z.array(z.object({ title: z.string().max(120), skills: z.array(z.string().max(60)).max(6) })).max(24),
});

/**
 * The courses and the community a model picks for a search on Find; `picks: null` when it can't say, and Find keeps its
 * own. Find asks only while `ai_match` ("Check search results with AI") runs without asking; one saved as Off is refused
 * here too.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`suggest:${session.tenantId}`, { capacity: 10, refillPerSec: 0.05 });
  if (!rl.ok) return NextResponse.json({ picks: null }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || PRIVATE.has(parsed.data.module) || (!parsed.data.query && !parsed.data.listings.length)) return NextResponse.json({ picks: null }, { status: 400 });
  const picks = (await capabilityDecision(session.tenantId, "ai_match")) === "skip" ? null : await suggestFor(session, parsed.data).catch(() => null);
  return NextResponse.json({ picks }, { headers: { "cache-control": "no-store" } });
}
