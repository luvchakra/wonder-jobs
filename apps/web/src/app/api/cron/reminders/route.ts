import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { failedStepsOf } from "@/domain/scheduler/settings";
import { loadScheduler, recordCronRun } from "@/server/scheduler/store";
import { runReminderPass } from "@/server/workflow/reminderPass";
import { routeFailed } from "@/server/platform/crash";
import { listTeamEmails } from "@/server/platform/teamEmails";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Every hour (Vercel Cron, one entry per hour as its free plan runs each once a day; GitHub Actions as the backup; bearer CRON_SECRET): raises the
 * interview and follow-up reminders that fell due since the last check, so one due this evening isn't raised
 * tomorrow morning. Idempotent; the daily run does the same. Off when Scheduler → reminders is off.
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "CRON_SECRET is not configured on this deployment" }, { status: 503 });
  if (!bearerMatches(req, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const startedAt = new Date();
  // Once a release and once a day; it never throws, and doesn't depend on reminders being on.
  await listTeamEmails(startedAt);
  const settings = (await loadScheduler()).scheduledRuns;
  if (!settings.enabled || !settings.reminders) {
    await recordCronRun({ job: "reminders", trigger: "cron", startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), outcome: "skipped", summary: "Reminders turned off in Scheduler" });
    return NextResponse.json({ ok: true, skipped: "turned off in Scheduler" });
  }
  try {
    const r = await runReminderPass(startedAt, settings.maxTenants, startedAt.getTime() + 50_000);
    const eventFailures = r.events?.failures ?? 0;
    const failedSteps = failedStepsOf([...r.failures.map((f) => ({ step: "Reminders", error: f.error })), ...(eventFailures ? [{ step: "Event reminders", error: "An event reminder couldn't be raised", times: eventFailures }] : [])]);
    const failures = r.failures.length + eventFailures;
    await recordCronRun({ job: "reminders", trigger: "cron", startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), outcome: r.failures.length && !r.raised ? "failed" : "ok", summary: [`${r.raised} reminders`, `${r.tenants} accounts`, failures && `${failures} ${failures === 1 ? "failure" : "failures"}`].filter(Boolean).join(" · "), ...(failures ? { failedSteps } : {}) });
    return NextResponse.json({ ok: true, ...r, failures: r.failures.length, at: new Date().toISOString() });
  } catch (e) {
    routeFailed("cron reminders failed", e);
    await recordCronRun({ job: "reminders", trigger: "cron", startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), outcome: "failed", summary: "Reminders failed", failedSteps: failedStepsOf([{ step: "Finding due reminders", error: e }]) }).catch(() => undefined);
    return NextResponse.json({ ok: false, error: "Reminders failed" }, { status: 500 });
  }
}
