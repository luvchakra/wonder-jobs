import { addToLog, type LearnEvent, type LearnLog } from "@/domain/skills/learnLog";
import { stateStore } from "../state";

/** Adds one report of time spent on a lesson to this member's own log. */
export async function recordLearning(tenantId: string, e: LearnEvent, now = new Date()): Promise<void> {
  const log = (await stateStore.get(tenantId, "wj.learnlog"))?.state as LearnLog | undefined;
  await stateStore.put(tenantId, "wj.learnlog", addToLog(log, e, now));
}
