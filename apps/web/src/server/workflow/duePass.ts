/**
 * The searches that are due, for everyone: Jobs' saved schedules and every other module's. The daily run and the
 * hourly check (server/scheduler/hourly.ts) both do exactly this, so a schedule behaves the same whichever finds it due.
 * Each schedule moves on to its next time as it runs, so the other one doesn't run it again.
 */
import { errorWords } from "@/domain/scheduler/settings";
import { runModuleSchedulePass } from "@/server/schedules/run";
import { skipSuspended } from "@/server/suspensions";
import { listTenantsWithDueSchedules } from "./dueTenants";
import { runDueSchedules, type ScheduledRunReport } from "./scheduledRun";

/** `times` when one entry stands for several failures. */
export type StepFailure = { tenantId: string; step: string; error: string; times?: number };

export interface DuePass {
  due: number;
  reports: ScheduledRunReport[];
  /** Still due when the time ran out; the next check picks them up. */
  deferred: number;
  moduleRuns: { tenants: number; ran: number; notified: number };
  failures: StepFailure[];
}

/** Throws only when the due schedules can't be looked up: nothing has run then. */
export async function runDuePass(opts: { now: Date; maxTenants: number; tenantBudgetMs: number; deadline: number; earlyMs: number }): Promise<DuePass> {
  const { now, maxTenants, tenantBudgetMs, deadline, earlyMs } = opts;
  const found = await listTenantsWithDueSchedules(now, maxTenants, earlyMs);
  // Nothing runs for a suspended account; its schedules stay as they are for when it is back.
  const skip = await Promise.all(found.map(skipSuspended));
  const tenants = found.filter((_, i) => !skip[i]);

  const out: DuePass = { due: tenants.length, reports: [], deferred: 0, moduleRuns: { tenants: 0, ran: 0, notified: 0 }, failures: [] };
  for (const [i, tenantId] of tenants.entries()) {
    if (Date.now() > deadline) {
      // Their schedules are still due, so the next tick picks them up — nothing is lost by stopping here.
      out.deferred = tenants.length - i;
      break;
    }
    try {
      // One tenant's bad day is not everyone's: a failure here is recorded and the loop moves on.
      const report = await runDueSchedules(tenantId, { now, timeoutMs: tenantBudgetMs, earlyMs });
      if (report) out.reports.push(report);
    } catch (e) {
      out.failures.push({ tenantId, step: "Scheduled searches", error: errorWords(e) });
    }
  }

  // Every other module's scheduled searches (wj.m.schedules): each due one runs its module's own search, and the person
  // hears only about listings that weren't there before.
  try {
    const m = await runModuleSchedulePass(now, maxTenants, deadline, earlyMs);
    out.moduleRuns = { tenants: m.tenants, ran: m.ran, notified: m.notified };
    out.failures.push(...m.failures.map((f) => ({ ...f, step: "Module searches" })));
    if (m.failed) out.failures.push({ tenantId: "*", step: "Module searches", times: m.failed, error: "A module's search couldn't run" });
  } catch (e) {
    out.failures.push({ tenantId: "*", step: "Module searches", error: errorWords(e) });
  }
  return out;
}
