import { after, NextResponse } from "next/server";
import { z } from "zod";
import { cleanMessage, cleanPath, deviceOf } from "@/domain/platform/crash";
import { clientAddress } from "@/server/activityWatch";
import { readJson } from "@/server/jobslake/http";
import { reportCrash } from "@/server/platform/crash";
import { rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";

const Body = z.object({ message: z.string().min(1).max(2000), path: z.string().max(500) });

/**
 * A browser says a page broke. Open to everyone, as signed-out pages break too, so it is limited per address, cleaned
 * again here, and can only ever send a few emails a day. Nothing about who sent it is kept.
 */
export async function POST(req: Request) {
  const rl = rateLimit(`crash:${clientAddress(req.headers)}`, { capacity: 5, refillPerSec: 1 / 60 });
  if (!rl.ok) return new NextResponse(null, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const b = Body.safeParse(await readJson(req, 4000));
  if (!b.success) return NextResponse.json({ error: "Expected what broke and where." }, { status: 400 });
  const crash = { side: "browser" as const, where: cleanPath(b.data.path), message: cleanMessage(b.data.message), device: deviceOf(req.headers.get("user-agent")) };
  after(() => reportCrash(crash));
  return new NextResponse(null, { status: 204 });
}
