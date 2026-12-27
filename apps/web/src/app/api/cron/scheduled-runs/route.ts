import { NextResponse } from "next/server";
import { bearerMatches } from "@/server/crypto";
import { reconcileSubscriptions, type ReconcileReport } from "@/server/billing/service";
import { reportApiUsage, type ApiUsageReport } from "@/server/jobslake/apiBilling";
import { reconcileCourseOrders } from "@/server/skillup/purchaseStore";
import { purgeExpired } from "@/server/privacy/retention";
import { runDuePass, type DuePass } from "@/server/workflow/duePass";
import { runReminderPass } from "@/server/workflow/reminderPass";
import { runSafeguards, type SafeguardRun } from "@/server/jobslake/safeguards";
import { cronEarlyWindowMs } from "@/server/workflow/cronCadence";
import { sendDigest } from "@/server/digest/send";
import { stateStore } from "@/server/state";
import { skipSuspended } from "@/server/suspensions";
import { getSupabaseAdmin } from "@/server/supabase";
import { errorWords, failedStepsOf } from "@/domain/scheduler/settings";
import { loadScheduler, recordCronRun } from "@/server/scheduler/store";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Vercel's ceiling for a scheduled function; the per-tenant budget below keeps us inside it. */
export const maxDuration = 300;

/** Leave room to finish writing state and answer, rather than being killed mid-save. */
const INVOCATION_BUDGET_MS = 240_000;
// How many tenants a run takes and how long each may use: platform admin → Scheduler (defaults 200 and 60 s).

/**
 * Fires every tenant's due scheduled runs, and raises every due reminder (spec §18, §45).
 *
 * Until now both of these only happened while the candidate had a tab open, which made "every weekday
 * at 08:00" — and "your interview is tomorrow" — promises the product couldn't keep. Vercel Cron calls
 * this; it does the same work the browser's scheduler did, against persisted state, for everyone. The hourly
 * check (`/api/cron/hourly/<hour>`) runs the searches due at every other hour.
 *
 * Authentication: `CRON_SECRET`, which Vercel sends as `Authorization: Bearer …` on scheduled
 * invocations. With no secret configured the endpoint refuses to run rather than standing open.
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return NextResponse.json({ error: "CRON_SECRET is not configured on this deployment" }, { status: 503 });
  if (!bearerMatches(req, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const startedAt = Date.now();
  const now = new Date();
  const settings = (await loadScheduler()).scheduledRuns;
  const MAX_TENANTS = settings.maxTenants;
  if (!settings.enabled) {
    await recordCronRun({ job: "scheduled-runs", trigger: "cron", startedAt: now.toISOString(), finishedAt: new Date().toISOString(), outcome: "skipped", summary: "Turned off in Scheduler" });
    return NextResponse.json({ ok: true, skipped: "turned off in Scheduler", at: now.toISOString() });
  }
  // Once a day (Hobby), also take what falls due in the next hour rather than leaving it a whole day.
  const earlyMs = cronEarlyWindowMs();
  let pass: DuePass;
  try {
    pass = await runDuePass({ now, maxTenants: MAX_TENANTS, tenantBudgetMs: settings.tenantBudgetSec * 1000, deadline: startedAt + INVOCATION_BUDGET_MS, earlyMs });
  } catch (e) {
    routeFailed("cron due-schedule lookup failed", e);
    await recordCronRun({ job: "scheduled-runs", trigger: "cron", startedAt: now.toISOString(), finishedAt: new Date().toISOString(), outcome: "failed", summary: "Could not look for due schedules", failedSteps: failedStepsOf([{ step: "Finding due schedules", error: e }]) });
    return NextResponse.json({ ok: false, error: "Could not look for due schedules" }, { status: 502 });
  }
  const { reports, deferred, moduleRuns } = pass;
  // `step` is what the run log shows (Scheduler → Recent runs).
  const failures = pass.failures;
  const failed = (step: string, e: unknown, tenantId = "*") => failures.push({ tenantId, step, error: errorWords(e) });
  const someFailed = (step: string, times: number | undefined, error: string) => times && failures.push({ tenantId: "*", step, error, times });

  // Reminders are cheap (a read, and a write only when there is something to say), so they run even
  // when the schedule pass used most of the budget — a missed interview reminder is worse than a late run.
  let reminded = 0;
  let remindedTenants = 0;
  if (settings.reminders) {
    try {
      const r = await runReminderPass(now, MAX_TENANTS, startedAt + INVOCATION_BUDGET_MS);
      reminded = r.raised;
      remindedTenants = r.tenants;
      failures.push(...r.failures.map((f) => ({ ...f, step: "Reminders" })));
      someFailed("Event reminders", r.events?.failures, "An event reminder couldn't be raised");
    } catch (e) {
      failed("Reminders", e);
    }
  }

  // Activity digests: after the runs above, so a digest includes what they just found. Only for accounts
  // with a sign-in email; each tenant at most once a day and only when something happened (sendDigest).
  const digests = { sent: 0, skipped: 0, notSent: 0 };
  if (settings.digests && getSupabaseAdmin()) {
    try {
      for (const tenantId of await stateStore.listTenants("wj.career", MAX_TENANTS)) {
        if (Date.now() - startedAt > INVOCATION_BUDGET_MS) break;
        if (await skipSuspended(tenantId)) continue;
        try {
          const r = await sendDigest(tenantId, { now });
          if (r.sent) digests.sent++;
          else if (r.reason === "no activity" || r.reason === "turned off" || r.reason === "already sent today") digests.skipped++;
          else digests.notSent++;
        } catch (e) {
          failed("Activity digests", e, tenantId);
        }
      }
    } catch (e) {
      failed("Activity digests", e);
    }
  }

  // Storage safeguards (Admin → Settings → Storage): stale listings out, gateway sources capped, the database measured.
  let storage: SafeguardRun | null = null;
  try {
    storage = await runSafeguards(now);
    if (storage.error) failed("Storage safeguards", storage.error);
  } catch (e) {
    failed("Storage safeguards", e);
  }

  // Daily controls: billing reconciliation against the providers, and retention purges.
  let billing: ReconcileReport | null = null;
  let purged: { contactMessages: number } | null = null;
  try {
    billing = await reconcileSubscriptions();
    someFailed("Billing check", billing.errors, "A subscription couldn't be checked");
  } catch (e) {
    failed("Billing check", e);
  }
  let courseOrders: Awaited<ReturnType<typeof reconcileCourseOrders>> | null = null;
  try {
    courseOrders = await reconcileCourseOrders();
    someFailed("Course orders", courseOrders.errors, "A course order couldn't be checked");
  } catch (e) {
    failed("Course orders", e);
  }
  // WorksLake API pay-as-you-go: re-read each subscription from Stripe and report yesterday's overage (once per day, idempotent).
  let apiUsage: ApiUsageReport | null = null;
  try {
    apiUsage = await reportApiUsage(now);
    someFailed("API usage report", apiUsage.failed, "Stripe didn't accept a day's usage");
  } catch (e) {
    failed("API usage report", e);
  }
  try {
    purged = await purgeExpired(now);
  } catch (e) {
    failed("Retention purge", e);
  }

  const failureCount = failures.reduce((n, f) => n + (f.times ?? 1), 0);
  await recordCronRun({
    job: "scheduled-runs",
    trigger: "cron",
    startedAt: now.toISOString(),
    finishedAt: new Date().toISOString(),
    outcome: failures.length && !reports.length ? "failed" : "ok",
    summary: [`${pass.due} with schedules due`, `${reports.length} ran`, moduleRuns.ran && `${moduleRuns.ran} module searches (${moduleRuns.notified} with news)`, deferred && `${deferred} deferred`, settings.reminders ? `${reminded} reminders` : "reminders off", settings.digests ? `${digests.sent} digests` : "digests off", failureCount && `${failureCount} ${failureCount === 1 ? "failure" : "failures"}`].filter(Boolean).join(" · "),
    ...(failureCount ? { failedSteps: failedStepsOf(failures) } : {}),
  });
  return NextResponse.json({
    ok: true,
    billing,
    courseOrders,
    apiUsage,
    purged,
    at: now.toISOString(),
    tenantsDue: pass.due,
    ran: reports.length,
    moduleRuns,
    storage,
    deferred,
    reminders: { tenants: remindedTenants, raised: reminded },
    digests,
    tookMs: Date.now() - startedAt,
    outcomes: reports,
    failures,
  });
}
