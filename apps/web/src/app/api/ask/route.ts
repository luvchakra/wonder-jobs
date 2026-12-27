import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth";
import { BEFORE_CHARS, BEFORE_MAX } from "@/domain/wonder/question";
import { answerQuestion } from "@/server/ai/answer";
import { coursesOpenTo } from "@/server/skillup/catalogue";
import { capabilityDecision } from "@/server/modules/responses";
import { rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 30;

const Body = z.object({
  question: z.string().trim().min(2).max(500),
  before: z.array(z.object({ q: z.string().max(500), a: z.string().max(BEFORE_CHARS) })).max(BEFORE_MAX).optional(),
});
const NO_STORE = { "cache-control": "private, no-store" };

/**
 * One question, one answer (server/ai/answer.ts). The page asks only when `ask_answer` runs, or on a press when it's set to
 * Ask me; one saved as Off is refused here too.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`ask:${session.tenantId}`, { capacity: 15, refillPerSec: 0.1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many questions in a row. Give it a minute." }, { status: 429, headers: { ...NO_STORE, "retry-after": String(rl.retryAfterSec) } });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ask a shorter question (up to 500 characters)." }, { status: 400, headers: NO_STORE });
  if ((await capabilityDecision(session.tenantId, "ask_answer")) === "skip") return NextResponse.json({ error: "Answers are off in Automation." }, { status: 403, headers: NO_STORE });
  // Courses that can't be read are only links left out, never a question left unanswered.
  const courses = (await coursesOpenTo(session).catch(() => null)) ?? [];
  return NextResponse.json(await answerQuestion(parsed.data.question, parsed.data.before, courses), { headers: NO_STORE });
}
