/**
 * How many notification emails may go in a day (WJ-1380). They leave from the same mailbox as sign-in emails and the mail to
 * hiring teams; GoDaddy's Professional Email sends at most 500 a day for one mailbox by SMTP. So notifications stop
 * well before that and never stop someone signing in. Reminders may go on a little longer than the rest: they can't wait
 * for tomorrow. Past the limit nothing is lost: it's in the bell, and pushed where push is on.
 */
import type { NotifyTopic } from "@/domain/notifications/prefs";
import { getSupabaseAdmin } from "@/server/supabase";

export const DAILY_NOTICE_EMAILS = { most: 200, reminders: 250 } as const;

/** Counts one more of today's emails; false when the day's are used up. If counting fails the email still goes. */
export async function takeNoticeEmail(topic: NotifyTopic): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) return true;
  const max = topic === "interviews" || topic === "follow_ups" ? DAILY_NOTICE_EMAILS.reminders : DAILY_NOTICE_EMAILS.most;
  const { data, error } = await sb.rpc("notice_email_take", { p_max: max });
  if (error) {
    console.warn(`[notify] could not count an email: ${error.message}`);
    return true;
  }
  if (data === false) console.warn(`[notify] the day's ${max} notification emails are used up; this one stays in the bell`);
  return data !== false;
}
