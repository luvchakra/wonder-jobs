import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { failedStepsOf } from "@/domain/scheduler/settings";
import { loadScheduler, recordCronRun } from "@/server/scheduler/store";
import { runDuePass } from "@/server/workflow/duePass";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const INVOCATION_BUDGET_MS = 240_000;

/**
 * Every hour but the daily run's own (Vercel Cron, one entry per hour as its free plan runs each once a day; bearer
 * CRON_SECRET): runs the scheduled searches that fell due since the last check, so one set for this afternoon doesn't
 * wait for tomorrow's daily run. An open tab still runs its own on the minute; neither repeats the other.
 * Off when Scheduler → Daily run is off.
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "CRON_SECRET is not configured on this deployment" }, { status: 503 });
  if (!bearerMatches(req, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  const record = (r: { outcome: "ok" | "skipped" | "failed"; summary: string; failedSteps?: ReturnType<typeof failedStepsOf> }) => recordCronRun({ job: "due-searches", trigger: "cron", startedAt: now.toISOString(), finishedAt: new Date().toISOString(), ...r });
  const settings = (await loadScheduler()).scheduledRuns;
  if (!settings.enabled) {
    await record({ outcome: "skipped", summary: "Turned off in Scheduler" });
    return NextResponse.json({ ok: true, skipped: "turned off in Scheduler" });
  }
  try {
    const p = await runDuePass({ now, maxTenants: settings.maxTenants, tenantBudgetMs: settings.tenantBudgetSec * 1000, deadline: now.getTime() + INVOCATION_BUDGET_MS, earlyMs: 0 });
    const failures = p.failures.reduce((n, f) => n + (f.times ?? 1), 0);
    const ran = p.reports.length + p.moduleRuns.ran;
    await record({
      outcome: failures && !ran ? "failed" : "ok",
      summary: [`${p.due} with schedules due`, `${p.reports.length} ran`, p.moduleRuns.ran && `${p.moduleRuns.ran} module searches (${p.moduleRuns.notified} with news)`, p.deferred && `${p.deferred} deferred`, failures && `${failures} ${failures === 1 ? "failure" : "failures"}`].filter(Boolean).join(" · "),
      ...(failures ? { failedSteps: failedStepsOf(p.failures) } : {}),
    });
    return NextResponse.json({ ok: true, at: now.toISOString(), due: p.due, ran: p.reports.length, moduleRuns: p.moduleRuns, deferred: p.deferred, failures });
  } catch (e) {
    routeFailed("cron due searches failed", e);
    await record({ outcome: "failed", summary: "Could not look for due schedules", failedSteps: failedStepsOf([{ step: "Finding due schedules", error: e }]) });
    return NextResponse.json({ ok: false, error: "Could not look for due schedules" }, { status: 502 });
  }
}
