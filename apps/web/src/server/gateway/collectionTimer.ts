/**
 * The scheduled collection's clock. GitHub drops most of its own scheduled triggers (measured 2026-11-13 to 2026-12-24:
 * about 2.4 of the 8 planned runs a day, with gaps of up to 26 hours), so Vercel's cron keeps the time and GitHub does the
 * work: each tick asks GitHub to start the collection workflow. Vercel's Hobby plan runs a cron once a day, at any minute
 * of its hour, and allows 100 of them, so vercel.json has one for every third hour (COLLECTION_CRONS); no cost, and one
 * short call each. The workflow's own schedule stays as the backup: it does nothing right after a run (MIN_GAP_MINUTES).
 */
import { TIMER_GAP_MINUTES } from "@/domain/gateway/budget";
import { recordCronRun } from "@/server/scheduler/store";
import { loadPlatformKeys } from "@/server/jobslake/platformKeys";
import { dispatchCollection } from "./dispatch";
import { lastScheduledRunWithin } from "./importRuns";
import { liveActive, readLiveRun } from "./liveRun";

export interface TimerResult {
  ok: boolean;
  started: boolean;
  summary: string;
}

/** Starts the scheduled collection unless one is running or just ended. A refusal is on Scheduler and Import as the last run. */
export async function startScheduledCollection(now = new Date()): Promise<TimerResult> {
  // GitHub's backup trigger may have run it already; Vercel may also deliver a tick twice.
  if (liveActive(await readLiveRun(), now.getTime())) return { ok: true, started: false, summary: "A collection is already running" };
  if (await lastScheduledRunWithin(TIMER_GAP_MINUTES, now.getTime())) return { ok: true, started: false, summary: "Ran recently: nothing to do" };
  await loadPlatformKeys();
  const r = await dispatchCollection({ mode: "scheduled", by: "the scheduled run" });
  if (r.ok) return { ok: true, started: true, summary: "Collection started on GitHub" };
  await recordCronRun({ job: "gateway-collect", trigger: "cron", startedAt: now.toISOString(), finishedAt: new Date().toISOString(), outcome: "failed", summary: `Not started: ${r.message}` });
  return { ok: false, started: false, summary: r.message };
}
