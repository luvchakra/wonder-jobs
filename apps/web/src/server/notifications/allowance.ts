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
/** The test site's sign-in emails, which leave from the live mailbox too (server/authEmail.ts): few enough that testing never uses up members' emails. */
export const DAILY_TEST_SITE_EMAILS = 25;
const TRIES = 5;

/** `by` makes every save different, so two servers counting the same email number are never taken for one. */
interface Count {
  day: string;
  sent: number;
  by: string;
}

/** Counts one more of today's (UTC) emails; false when the day's are used up. If counting fails the email still goes. */
export async function takeNoticeEmail(topic: NotifyTopic, now = new Date()): Promise<boolean> {
  const max = topic === "interviews" || topic === "follow_ups" ? DAILY_NOTICE_EMAILS.reminders : DAILY_NOTICE_EMAILS.most;
  return (await take("wj.noticecount", max, now)) ?? true;
}

/** The same for `n` sign-in emails of the test site's, all or none. If counting fails it doesn't go: the mailbox is the members' first. */
export async function takeTestSiteEmail(n = 1, now = new Date()): Promise<boolean> {
  return (await take("wj.testmailcount", DAILY_TEST_SITE_EMAILS, now, n)) ?? false;
}

/** Null when it couldn't be counted. Saved only over the count it read, and read again when another server counted meanwhile. */
async function take(key: "wj.noticecount" | "wj.testmailcount", max: number, now: Date, n = 1): Promise<boolean | null> {
  const day = now.toISOString().slice(0, 10);
  try {
    for (let i = 0; i < TRIES; i++) {
      const doc = await stateStore.get(PLATFORM_TENANT, key);
      const had = doc?.state as Partial<Count> | undefined;
      const sent = had?.day === day && typeof had.sent === "number" ? had.sent : 0;
      if (sent + n > max) {
        console.warn(`[notify] the day's ${max} emails are used up (${key})`);
        return false;
      }
      const next: Count = { day, sent: sent + n, by: newId("ntc") };
      const { conflicts } = await stateStore.putChecked(PLATFORM_TENANT, { [key]: next }, { [key]: doc?.version ?? -1 });
      if (!conflicts[key]) return true;
    }
    console.warn("[notify] could not count an email: too many at once");
  } catch (e) {
    console.warn(`[notify] could not count an email: ${e instanceof Error ? e.message : "unknown"}`);
  }
  return null;
}
