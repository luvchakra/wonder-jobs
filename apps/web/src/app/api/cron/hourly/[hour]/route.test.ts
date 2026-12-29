import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CronRun } from "@/domain/scheduler/settings";

const s = vi.hoisted(() => ({ runs: [] as unknown[], enabled: true, due: vi.fn(), run: vi.fn(), modules: vi.fn(), suspended: [] as string[], reminders: vi.fn(), collect: vi.fn(), totals: vi.fn() }));
vi.mock("@/server/workflow/reminderPass", () => ({ runReminderPass: (...a: unknown[]) => s.reminders(...a) }));
vi.mock("@/server/gateway/collectionTimer", () => ({ startScheduledCollection: (...a: unknown[]) => s.collect(...a) }));
vi.mock("@/server/skillup/totals", () => ({ keepSkillUpTotals: (...a: unknown[]) => s.totals(...a) }));
vi.mock("@/server/platform/teamEmails", () => ({ listTeamEmails: async () => undefined }));
vi.mock("@/server/scheduler/store", () => ({ loadScheduler: async () => ({ scheduledRuns: { enabled: s.enabled, maxTenants: 200, tenantBudgetSec: 60, reminders: true, digests: true } }), recordCronRun: async (r: unknown) => void s.runs.push(r) }));
vi.mock("@/server/workflow/dueTenants", () => ({ listTenantsWithDueSchedules: (...a: unknown[]) => s.due(...a) }));
vi.mock("@/server/workflow/scheduledRun", () => ({ runDueSchedules: (...a: unknown[]) => s.run(...a) }));
vi.mock("@/server/schedules/run", () => ({ runModuleSchedulePass: (...a: unknown[]) => s.modules(...a) }));
vi.mock("@/server/suspensions", () => ({ skipSuspended: async (id: string) => s.suspended.includes(id) }));
vi.mock("@/server/platform/crash", () => ({ routeFailed: () => undefined }));

import { GET } from "./route";

const SECRET = "s".repeat(32);
const call = (secret = SECRET, hour = "4") => GET(new Request(`http://localhost/api/cron/hourly/${hour}`, { headers: { authorization: `Bearer ${secret}` } }), { params: Promise.resolve({ hour }) });
const last = () => (s.runs as CronRun[]).findLast((r) => r.job === "due-searches")!;

describe("the hourly check for scheduled searches", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    s.runs.length = 0;
    s.enabled = true;
    s.suspended = [];
    s.reminders.mockReset().mockResolvedValue({ tenants: 1, raised: 1, failures: [] });
    s.collect.mockReset().mockResolvedValue({ ok: true, started: true, summary: "Collection started on GitHub" });
    s.totals.mockReset().mockResolvedValue({ updated: true });
    s.due.mockReset().mockResolvedValue(["person-1", "person-2"]);
    s.run.mockReset().mockResolvedValue({ ran: 1 });
    s.modules.mockReset().mockResolvedValue({ tenants: 1, ran: 2, notified: 1, failed: 0, failures: [] });
  });

  it("runs only what is due now, never early", async () => {
    expect((await call()).status).toBe(200);
    expect(s.due.mock.calls[0][2]).toBe(0);
    expect(s.run.mock.calls.map((c) => [c[0], c[1].earlyMs])).toEqual([["person-1", 0], ["person-2", 0]]);
    expect(s.modules.mock.calls[0][3]).toBe(0);
    expect(last()).toMatchObject({ job: "due-searches", outcome: "ok", summary: "2 with schedules due · 2 ran · 2 module searches (1 with news)" });
  });

  it("carries on after one person's failure, and names the step without the person", async () => {
    s.run.mockRejectedValueOnce(new Error("search timed out"));
    await call();
    expect(s.run).toHaveBeenCalledTimes(2);
    expect(last().failedSteps).toEqual([{ step: "Scheduled searches", times: 1, why: "search timed out" }]);
    expect(JSON.stringify(last())).not.toContain("person-");
  });

  it("runs nothing for a suspended account, without the secret, or when switched off", async () => {
    s.suspended = ["person-1"];
    await call();
    expect(s.run.mock.calls.map((c) => c[0])).toEqual(["person-2"]);
    s.run.mockClear();
    expect((await call("x".repeat(32))).status).toBe(401);
    s.enabled = false;
    await call();
    expect(s.run).not.toHaveBeenCalled();
    expect(last().outcome).toBe("skipped");
  });

  it("raises the reminders every hour, and starts the collection every third", async () => {
    for (const h of ["0", "1", "3", "23"]) await call(SECRET, h);
    expect(s.reminders).toHaveBeenCalledTimes(4);
    expect(s.collect).toHaveBeenCalledTimes(2);
    expect((s.runs as CronRun[]).filter((r) => r.job === "reminders")[0]).toMatchObject({ outcome: "ok", summary: "1 reminders · 1 accounts" });
  });

  it("does the rest when one part breaks, and says it wasn't all right", async () => {
    s.reminders.mockRejectedValue(new Error("no database"));
    s.collect.mockRejectedValue(new Error("GitHub is down"));
    expect((await call(SECRET, "6")).status).toBe(500);
    expect(last()).toMatchObject({ outcome: "ok" });
    s.reminders.mockResolvedValue({ tenants: 0, raised: 0, failures: [] });
    s.due.mockRejectedValue(new Error("no database"));
    s.reminders.mockClear();
    expect((await call()).status).toBe(500);
    expect(s.reminders).toHaveBeenCalledTimes(1);
  });

  it("keeps Skill Up's totals last, and a failure there stops nothing else", async () => {
    s.totals.mockRejectedValue(new Error("no database"));
    expect((await call(SECRET, "5")).status).toBe(500);
    expect(s.totals).toHaveBeenCalledWith(5);
    expect(last()).toMatchObject({ outcome: "ok" });
  });

  it("does nothing without the secret or for an hour that doesn't exist", async () => {
    expect((await call("x".repeat(32), "3")).status).toBe(401);
    expect((await call(SECRET, "24")).status).toBe(404);
    expect(s.reminders).not.toHaveBeenCalled();
    expect(s.collect).not.toHaveBeenCalled();
  });
});
