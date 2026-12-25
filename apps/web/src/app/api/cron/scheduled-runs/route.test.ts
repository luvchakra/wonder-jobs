import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CronRun } from "@/domain/scheduler/settings";

const s = vi.hoisted(() => ({ runs: [] as unknown[], digest: vi.fn(), safeguards: vi.fn(), billing: vi.fn(), due: vi.fn(), events: undefined as { raised: number; failures: number } | undefined }));
vi.mock("@/server/scheduler/store", () => ({ loadScheduler: async () => ({ scheduledRuns: { enabled: true, maxTenants: 200, tenantBudgetSec: 60, reminders: true, digests: true } }), recordCronRun: async (r: unknown) => void s.runs.push(r) }));
vi.mock("@/server/workflow/dueTenants", () => ({ listTenantsWithDueSchedules: () => s.due() }));
vi.mock("@/server/workflow/scheduledRun", () => ({ runDueSchedules: async () => undefined }));
vi.mock("@/server/schedules/run", () => ({ runModuleSchedulePass: async () => ({ tenants: 0, ran: 0, notified: 0, failed: 0, failures: [] }) }));
vi.mock("@/server/workflow/reminderPass", () => ({ runReminderPass: async () => ({ tenants: 0, raised: 0, failures: [], events: s.events }) }));
vi.mock("@/server/digest/send", () => ({ sendDigest: (id: string) => s.digest(id) }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => ({}) }));
vi.mock("@/server/state", () => ({ stateStore: { listTenants: async () => ["person-1", "person-2", "person-3"] } }));
vi.mock("@/server/jobslake/safeguards", () => ({ runSafeguards: () => s.safeguards() }));
vi.mock("@/server/billing/service", () => ({ reconcileSubscriptions: () => s.billing() }));
vi.mock("@/server/skillup/purchaseStore", () => ({ reconcileCourseOrders: async () => ({ checked: 0, paid: 0, errors: 0 }) }));
vi.mock("@/server/jobslake/apiBilling", () => ({ reportApiUsage: async () => ({ failed: 0 }) }));
vi.mock("@/server/privacy/retention", () => ({ purgeExpired: async () => ({ contactMessages: 0 }) }));
vi.mock("@/server/platform/crash", () => ({ routeFailed: () => undefined }));

import { GET } from "./route";

const SECRET = "s".repeat(32);
const run = async () => {
  await GET(new Request("http://localhost/api/cron/scheduled-runs", { headers: { authorization: `Bearer ${SECRET}` } }));
  return s.runs.at(-1) as CronRun;
};

// WORKS-39: the record said "1 failures" without saying what failed.
describe("the daily run's record", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    s.runs.length = 0;
    s.events = undefined;
    s.due.mockReset().mockResolvedValue([]);
    s.digest.mockReset().mockResolvedValue({ sent: false, reason: "no activity" });
    s.safeguards.mockReset().mockResolvedValue({});
    s.billing.mockReset().mockResolvedValue({ checked: 0, corrected: 0, errors: 0 });
  });

  it("names no step when every step worked", async () => {
    const r = await run();
    expect(r.outcome).toBe("ok");
    expect(r.failedSteps).toBeUndefined();
    expect(r.summary).not.toContain("failure");
  });

  it("names each step that failed, once, without whose account it was", async () => {
    s.digest.mockImplementation(async (id: string) => {
      if (id !== "person-1") throw new Error(`no mailbox for ${id}@example.com`);
      return { sent: true };
    });
    s.safeguards.mockResolvedValue({ error: "couldn't list old listings: timeout" });
    const r = await run();
    expect(r.failedSteps).toEqual([
      { step: "Activity digests", times: 2, why: "no mailbox for [email]" },
      { step: "Storage safeguards", times: 1, why: "couldn't list old listings: timeout" },
    ]);
    expect(r.summary).toContain("3 failures");
    expect(JSON.stringify(r)).not.toContain("person-");
  });

  it("counts failures a step kept to itself", async () => {
    s.billing.mockResolvedValue({ checked: 3, corrected: 0, errors: 2 });
    s.events = { raised: 0, failures: 1 };
    expect((await run()).failedSteps?.map((f) => [f.step, f.times])).toEqual([["Event reminders", 1], ["Billing check", 2]]);
  });

  it("names the step when the run can't start", async () => {
    s.due.mockRejectedValue({ message: "connection refused" });
    expect(await run()).toMatchObject({ outcome: "failed", failedSteps: [{ step: "Finding due schedules", times: 1, why: "connection refused" }] });
  });
});
