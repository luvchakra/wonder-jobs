import { NextResponse } from "next/server";
import { z } from "zod";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { json, readJson } from "@/server/jobslake/http";
import { feedbackButtonOn, setFeedbackButton } from "@/server/feedback/button";
import { feedbackInbox, INBOX_LIMIT, setHandled } from "@/server/feedback/feedback";

export const runtime = "nodejs";

/** Admin → Feedback: what members and visitors wrote to us, newest first (or the one `message` names), and whether pages show the button. */
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const only = z.string().uuid().safeParse(new URL(req.url).searchParams.get("message"));
  const [rows, button] = await Promise.all([feedbackInbox(only.data), feedbackButtonOn()]);
  return json({ rows, limit: INBOX_LIMIT, button });
}

const Body = z.object({ id: z.string().uuid(), handled: z.boolean() });

/** Mark a message handled, or open it again. Platform admins only; audited. */
export async function POST(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = Body.safeParse(await readJson(req));
  if (!b.success) return jlError("INVALID_REQUEST", "Name the message.", 400);
  if (!(await setHandled(a.actor, b.data.id, b.data.handled))) return jlError("NOT_FOUND", "That message is gone.", 404);
  return json({ ok: true });
}

/** Show or hide the Feedback / complaints button for everyone. Platform admins only; audited. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = z.object({ button: z.boolean() }).safeParse(await readJson(req));
  if (!b.success) return jlError("INVALID_REQUEST", "Say whether the button is on.", 400);
  return json({ button: await setFeedbackButton(b.data.button, a.actor) });
}
