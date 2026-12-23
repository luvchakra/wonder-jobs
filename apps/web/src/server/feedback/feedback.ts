/**
 * Members' feedback, and the admin's inbox for it. Stored in `contact_messages` beside the contact form's messages, so
 * the same export, account deletion and 24-month retention reach it (server/privacy). A member reads only their own
 * (tenant filter); the whole inbox is read only behind `requireAdmin`.
 */
import type { Session } from "@/server/auth";
import { HiringError } from "@/server/hiring";
import { table } from "@/server/db/table";
import { FEEDBACK_MAX, FEEDBACK_MIN, feedbackKind, feedbackPage, feedbackTopic, type FeedbackKind, type InboxMessage, type MyFeedback } from "@/domain/feedback/feedback";

export type ContactRow = {
  id: string;
  created_at: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  page: string | null;
  user_agent: string | null;
  tenant_id: string | null;
  handled_at: string | null;
};
export const contactMessages = () => table<ContactRow>("contact_messages");

/** What the admin inbox reads at most, newest first. */
export const INBOX_LIMIT = 500;

/**
 * Keep one piece of feedback. `id` is made by the browser per piece, so a retried press is the same one: it is neither
 * stored nor emailed twice (`repeated`).
 */
export async function sendFeedback(s: Session, input: { id: string; kind: FeedbackKind; message: string; page?: string }, userAgent: string | null): Promise<{ row: ContactRow; repeated: boolean }> {
  const message = input.message.trim();
  if (message.length < FEEDBACK_MIN) throw new HiringError(`Write at least ${FEEDBACK_MIN} characters, so we can act on it.`);
  if (message.length > FEEDBACK_MAX) throw new HiringError(`Keep it under ${FEEDBACK_MAX.toLocaleString("en-IN")} characters.`);
  const had = await contactMessages().one({ id: input.id, tenant_id: s.tenantId });
  if (had) return { row: had, repeated: true };
  const row: ContactRow = {
    id: input.id,
    created_at: new Date().toISOString(),
    name: (s.name || s.email?.split("@")[0] || "Member").slice(0, 120),
    email: s.email ?? "",
    topic: feedbackTopic(input.kind),
    message,
    page: feedbackPage(input.page) ?? null,
    user_agent: userAgent?.slice(0, 300) ?? null,
    tenant_id: s.tenantId,
    handled_at: null,
  };
  await contactMessages().insert(row);
  return { row, repeated: false };
}

/** What this member sent, newest first (their contact-form messages aren't feedback, and aren't listed). */
export async function myFeedback(s: Session): Promise<MyFeedback[]> {
  const rows = await contactMessages().find({ tenant_id: s.tenantId }, { order: "created_at", desc: true, limit: 50 });
  return rows.flatMap((r) => {
    const kind = feedbackKind(r.topic);
    return kind ? [{ id: r.id, kind, message: r.message, at: r.created_at, handled: !!r.handled_at }] : [];
  });
}

/** Every member's feedback and every contact-form message. Platform admins only: the route checks. */
export async function feedbackInbox(): Promise<InboxMessage[]> {
  const rows = await contactMessages().all({ order: "created_at", desc: true, limit: INBOX_LIMIT });
  return rows.map((r) => ({
    id: r.id,
    kind: feedbackKind(r.topic),
    topic: r.topic,
    message: r.message,
    name: r.name,
    email: r.email,
    page: r.page ?? undefined,
    device: r.user_agent ?? undefined,
    at: r.created_at,
    handledAt: r.handled_at ?? undefined,
  }));
}

/** Mark a message handled, or open again. Platform admins only: the route checks. Audited without its words or sender. */
export async function setHandled(actor: string, id: string, handled: boolean): Promise<boolean> {
  const n = await contactMessages().update({ id }, { handled_at: handled ? new Date().toISOString() : null });
  if (n) await (await import("@/server/jobslake/core")).audit(actor, handled ? "feedback.handled" : "feedback.reopened", undefined, { id });
  return n > 0;
}
