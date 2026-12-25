import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CronRun } from "@/domain/scheduler/settings";

const s = vi.hoisted(() => ({ runs: [] as unknown[], enabled: true, due: vi.fn(), run: vi.fn(), modules: vi.fn(), suspended: [] as string[] }));
vi.mock("@/server/scheduler/store", () => ({ loadScheduler: async () => ({ scheduledRuns: { enabled: s.enabled, maxTenants: 200, tenantBudgetSec: 60, reminders: true, digests: true } }), recordCronRun: async (r: unknown) => void s.runs.push(r) }));
vi.mock("@/server/workflow/dueTenants", () => ({ listTenantsWithDueSchedules: (...a: unknown[]) => s.due(...a) }));
vi.mock("@/server/workflow/scheduledRun", () => ({ runDueSchedules: (...a: unknown[]) => s.run(...a) }));
vi.mock("@/server/schedules/run", () => ({ runModuleSchedulePass: (...a: unknown[]) => s.modules(...a) }));
vi.mock("@/server/suspensions", () => ({ skipSuspended: async (id: string) => s.suspended.includes(id) }));
vi.mock("@/server/platform/crash", () => ({ routeFailed: () => undefined }));

import { GET } from "./route";

const SECRET = "s".repeat(32);
const call = (secret = SECRET) => GET(new Request("http://localhost/api/cron/due-searches", { headers: { authorization: `Bearer ${secret}` } }));
const last = () => s.runs.at(-1) as CronRun;

describe("the hourly check for scheduled searches", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    s.runs.length = 0;
    s.enabled = true;
    s.suspended = [];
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
});
