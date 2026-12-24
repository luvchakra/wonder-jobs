import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => ({ rpc: db.rpc }) }));

import { DAILY_NOTICE_EMAILS, takeNoticeEmail } from "./allowance";

beforeEach(() => {
  db.rpc.mockReset();
});

describe("the day's notification emails", () => {
  it("stops at the limit, a little later for reminders, and leaves room for sign-in emails", async () => {
    db.rpc.mockImplementation(async (_f: string, a: { p_max: number }) => ({ data: 220 < a.p_max, error: null }));
    expect(await takeNoticeEmail("messages")).toBe(false);
    expect(await takeNoticeEmail("bookings")).toBe(false);
    expect(await takeNoticeEmail("interviews")).toBe(true);
    expect(db.rpc).toHaveBeenCalledWith("notice_email_take", { p_max: DAILY_NOTICE_EMAILS.reminders });
    // The mailbox sends 500 a day by SMTP, sign-in emails included.
    expect(DAILY_NOTICE_EMAILS.reminders).toBeLessThanOrEqual(250);
  });

  it("still sends when the count can't be kept", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await takeNoticeEmail("messages")).toBe(true);
  });
});
