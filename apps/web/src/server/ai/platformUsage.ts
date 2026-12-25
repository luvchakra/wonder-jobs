import { addCall, cleanUsage, usageReport, type AiUse, type PlatformUsageReport } from "@/domain/ai/platformUsage";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

/**
 * Counts each call made on the platform's own AI key, outside Ask Wonder. Written from the version just read, so calls
 * made at once are both counted. Counting never gets in the way: a call that can't be counted is logged and its reply still goes out.
 */
const KEY = "wj.aiusage";
const TRIES = 5;

export async function countPlatformAi(use: AiUse, reply: { model: string; inputTokens: number; outputTokens: number }): Promise<void> {
  try {
    for (let i = 0; i < TRIES; i++) {
      if (i) await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * i));
      const now = await stateStore.get(PLATFORM_TENANT, KEY);
      const { saved } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: addCall(cleanUsage(now?.state), use, reply, new Date()) }, { [KEY]: now?.version ?? -1 });
      if (saved[KEY]) return;
    }
    console.warn(`[ai-usage] a ${use} call wasn't counted: too many at once`);
  } catch (e) {
    console.warn(`[ai-usage] a ${use} call wasn't counted: ${e instanceof Error ? e.message : "unknown"}`);
  }
}

export async function platformUsageReport(): Promise<PlatformUsageReport> {
  return usageReport(cleanUsage((await stateStore.get(PLATFORM_TENANT, KEY))?.state));
}
