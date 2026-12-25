/**
 * How many notification emails may go in a day (WJ-1380). They leave from the same mailbox as sign-in emails and the mail to
 * hiring teams; GoDaddy's Professional Email sends at most 500 a day for one mailbox by SMTP. So notifications stop
 * well before that and never stop someone signing in. Reminders may go on a little longer than the rest: they can't wait
 * for tomorrow. Past the limit nothing is lost: it's in the bell, and pushed where push is on.
 */
import type { NotifyTopic } from "@/domain/notifications/prefs";
import { newId } from "@/lib/ids";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

export const DAILY_NOTICE_EMAILS = { most: 200, reminders: 250 } as const;
const KEY = "wj.noticecount" as const;
const TRIES = 5;

/** `by` makes every save different, so two servers counting the same email number are never taken for one. */
interface Count {
  day: string;
  sent: number;
  by: string;
}

/**
 * Counts one more of today's (UTC) emails; false when the day's are used up. Saved only over the count it read, and read
 * again when another server counted meanwhile. If counting fails the email still goes.
 */
export async function takeNoticeEmail(topic: NotifyTopic, now = new Date()): Promise<boolean> {
  const max = topic === "interviews" || topic === "follow_ups" ? DAILY_NOTICE_EMAILS.reminders : DAILY_NOTICE_EMAILS.most;
  const day = now.toISOString().slice(0, 10);
  try {
    for (let i = 0; i < TRIES; i++) {
      const doc = await stateStore.get(PLATFORM_TENANT, KEY);
      const had = doc?.state as Partial<Count> | undefined;
      const sent = had?.day === day && typeof had.sent === "number" ? had.sent : 0;
      if (sent >= max) {
        console.warn(`[notify] the day's ${max} notification emails are used up; this one stays in the bell`);
        return false;
      }
      const next: Count = { day, sent: sent + 1, by: newId("ntc") };
      const { conflicts } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: next }, { [KEY]: doc?.version ?? -1 });
      if (!conflicts[KEY]) return true;
    }
    console.warn("[notify] could not count an email: too many at once");
  } catch (e) {
    console.warn(`[notify] could not count an email: ${e instanceof Error ? e.message : "unknown"}`);
  }
  return true;
}
