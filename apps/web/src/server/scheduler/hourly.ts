/**
 * What happens every hour with nobody looking: reminders, members' due searches, every third hour starting the
 * collection on GitHub, and every fourth Skill Up's totals. One call does them all (`/api/cron/hourly/<hour>`): each call after a quiet spell starts the
 * server afresh, which costs far more CPU than the checks themselves (WJ-1749). Each part is recorded and fails on its
 * own, so one that breaks never stops the others.
 */
import { TRIGGER_EVERY_HOURS } from "@/domain/gateway/budget";
import { failedStepsOf, type CronRun } from "@/domain/scheduler/settings";
import { handOverTickets } from "@/server/feedback/tickets";
import { startScheduledCollection } from "@/server/gateway/collectionTimer";
import { routeFailed } from "@/server/platform/crash";
import { listTeamEmails } from "@/server/platform/teamEmails";
import { keepSkillUpTotals } from "@/server/skillup/totals";
import { runDuePass } from "@/server/workflow/duePass";
import { runReminderPass } from "@/server/workflow/reminderPass";
import { loadScheduler, recordCronRun } from "./store";

/** Room to write the state and answer inside the route's 300 seconds. */
const BUDGET_MS = 240_000;
const REMINDERS_MS = 50_000;

type Part = { ok: boolean; [detail: string]: unknown };
const recorder = (job: CronRun["job"], startedAt: Date) => (r: Pick<CronRun, "outcome" | "summary" | "failedSteps">) => recordCronRun({ job, trigger: "cron", startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), ...r });
const words = (n: number) => `${n} ${n === 1 ? "failure" : "failures"}`;

/**
 * Raises the interview and follow-up reminders that fell due since the last check, so one due this evening isn't raised
 * tomorrow morning. Idempotent; the daily run does the same. Off when Scheduler → reminders is off.
 */
export async function reminderCheck(): Promise<Part> {
  const startedAt = new Date();
  const record = recorder("reminders", startedAt);
  // Once a release and once a day; it never throws, and doesn't depend on reminders being on.
  await listTeamEmails(startedAt);
  const settings = (await loadScheduler()).scheduledRuns;
  if (!settings.enabled || !settings.reminders) {
    await record({ outcome: "skipped", summary: "Reminders turned off in Scheduler" });
    return { ok: true, skipped: "turned off in Scheduler" };
  }
  try {
    const r = await runReminderPass(startedAt, settings.maxTenants, startedAt.getTime() + REMINDERS_MS);
    const eventFailures = r.events?.failures ?? 0;
    const failures = r.failures.length + eventFailures;
    const failedSteps = failedStepsOf([...r.failures.map((f) => ({ step: "Reminders", error: f.error })), ...(eventFailures ? [{ step: "Event reminders", error: "An event reminder couldn't be raised", times: eventFailures }] : [])]);
    await record({ outcome: r.failures.length && !r.raised ? "failed" : "ok", summary: [`${r.raised} reminders`, `${r.tenants} accounts`, failures && words(failures)].filter(Boolean).join(" · "), ...(failures ? { failedSteps } : {}) });
    return { ok: true, ...r, failures: r.failures.length, at: new Date().toISOString() };
  } catch (e) {
    routeFailed("cron reminders failed", e);
    await record({ outcome: "failed", summary: "Reminders failed", failedSteps: failedStepsOf([{ step: "Finding due reminders", error: e }]) });
    return { ok: false, error: "Reminders failed" };
  }
}

/**
 * Runs the scheduled searches that fell due since the last check, so one set for this afternoon doesn't wait for
 * tomorrow's daily run. An open tab still runs its own on the minute; neither repeats the other. Off when Scheduler →
 * Daily run is off.
 */
export async function dueSearchCheck(deadline: number): Promise<Part> {
  const now = new Date();
  const record = recorder("due-searches", now);
  const settings = (await loadScheduler()).scheduledRuns;
  if (!settings.enabled) {
    await record({ outcome: "skipped", summary: "Turned off in Scheduler" });
    return { ok: true, skipped: "turned off in Scheduler" };
  }
  try {
    const p = await runDuePass({ now, maxTenants: settings.maxTenants, tenantBudgetMs: settings.tenantBudgetSec * 1000, deadline, earlyMs: 0 });
    const failures = p.failures.reduce((n, f) => n + (f.times ?? 1), 0);
    const ran = p.reports.length + p.moduleRuns.ran;
    await record({
      outcome: failures && !ran ? "failed" : "ok",
      summary: [`${p.due} with schedules due`, `${p.reports.length} ran`, p.moduleRuns.ran && `${p.moduleRuns.ran} module searches (${p.moduleRuns.notified} with news)`, p.deferred && `${p.deferred} deferred`, failures && words(failures)].filter(Boolean).join(" · "),
      ...(failures ? { failedSteps: failedStepsOf(p.failures) } : {}),
    });
    return { ok: true, at: now.toISOString(), due: p.due, ran: p.reports.length, moduleRuns: p.moduleRuns, deferred: p.deferred, failures };
  } catch (e) {
    routeFailed("cron due searches failed", e);
    await record({ outcome: "failed", summary: "Could not look for due schedules", failedSteps: failedStepsOf([{ step: "Finding due schedules", error: e }]) });
    return { ok: false, error: "Could not look for due schedules" };
  }
}

/** Only asks GitHub to start the run; nothing is collected on the site (server/gateway/collectionTimer.ts). */
async function collectionCheck(): Promise<Part> {
  const r = await startScheduledCollection();
  console.info("[collection-timer]", r.summary);
  return { ...r };
}

/** `hour` is the UTC hour this call stands for, whenever in it (or just after it) the call arrives. */
export async function runHourly(hour: number): Promise<{ ok: boolean } & Record<string, unknown>> {
  const deadline = Date.now() + BUDGET_MS;
  const part = async (name: string, run: () => Promise<Part>): Promise<Part> => {
    try {
      return await run();
    } catch (e) {
      routeFailed(`hourly ${name} failed`, e);
      return { ok: false, error: `${name} failed` };
    }
  };
  // Reminders first: they are the ones someone is waiting for. The searches take whatever time is left.
  const reminders = await part("reminders", reminderCheck);
  // Messages from Feedback / complaints the WonderApps portal hasn't taken yet; asks it nothing when none wait.
  const tickets = await part("customer tickets", async () => ({ ok: true, ...(await handOverTickets()) }));
  const collection = hour % TRIGGER_EVERY_HOURS === 0 ? await part("collection timer", collectionCheck) : undefined;
  const dueSearches = await part("due searches", () => dueSearchCheck(deadline));
  // Last: nobody is waiting for it, and the next hour makes up for one that didn't get its turn.
  const skillUp = await part("Skill Up totals", async () => ({ ok: true, ...(await keepSkillUpTotals(hour)) }));
  return { ok: [reminders, tickets, collection, dueSearches, skillUp].every((p) => p?.ok !== false), reminders, tickets, ...(collection ? { collection } : {}), dueSearches, skillUp };
}
