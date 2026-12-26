import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));

import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";
import { DAILY_NOTICE_EMAILS, DAILY_TEST_SITE_EMAILS, takeNoticeEmail, takeTestSiteEmail } from "./allowance";

const TODAY = new Date("2026-12-24T10:00:00Z");
const KEY = "wj.noticecount" as const;
const used = (sent: number) => stateStore.put(PLATFORM_TENANT, KEY, { day: "2026-12-24", sent, by: "x" });
const count = async () => ((await stateStore.get(PLATFORM_TENANT, KEY))?.state as { sent: number }).sent;

beforeEach(async () => {
  vi.restoreAllMocks();
  await stateStore.remove(PLATFORM_TENANT, KEY);
});

describe("the day's notification emails", () => {
  it("stops at the limit, a little later for reminders, and starts again the next day", async () => {
    await used(DAILY_NOTICE_EMAILS.most - 1);
    expect(await takeNoticeEmail("messages", TODAY)).toBe(true);
    expect(await takeNoticeEmail("messages", TODAY)).toBe(false);
    expect(await takeNoticeEmail("bookings", TODAY)).toBe(false);
    expect(await takeNoticeEmail("interviews", TODAY)).toBe(true);
    await used(DAILY_NOTICE_EMAILS.reminders);
    expect(await takeNoticeEmail("follow_ups", TODAY)).toBe(false);
    expect(await takeNoticeEmail("messages", new Date("2026-12-25T00:01:00Z"))).toBe(true);
    // The mailbox sends 500 a day by SMTP, sign-in emails included.
    expect(DAILY_NOTICE_EMAILS.reminders).toBeLessThanOrEqual(250);
  });

  it("counts emails sent at the same moment one by one", async () => {
    await Promise.all([1, 2, 3].map(() => takeNoticeEmail("messages", TODAY)));
    expect(await count()).toBe(3);
  });

  it("the test site's sign-in emails have a small count of their own, and don't go when it can't be kept", async () => {
    await used(DAILY_NOTICE_EMAILS.reminders);
    for (let i = 0; i < DAILY_TEST_SITE_EMAILS - 1; i++) expect(await takeTestSiteEmail(1, TODAY)).toBe(true);
    expect(await takeTestSiteEmail(2, TODAY)).toBe(false);
    expect(await takeTestSiteEmail(1, TODAY)).toBe(true);
    expect(await takeTestSiteEmail(1, TODAY)).toBe(false);
    expect(await count()).toBe(DAILY_NOTICE_EMAILS.reminders);
    vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    expect(await takeTestSiteEmail(1, new Date("2026-12-25T10:00:00Z"))).toBe(false);
  });

  it("still sends when the count can't be kept", async () => {
    vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    expect(await takeNoticeEmail("messages", TODAY)).toBe(true);
  });
});
