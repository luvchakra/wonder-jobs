import { DEFAULT_PLANS, freeUntilDay, mergePlansConfig, type PlansConfig } from "@/domain/billing/plans";
import { getPlansConfig } from "./plansConfig";

/**
 * The plans for a public page: at most 3 s to read them (an unreachable database once hung static renders and failed the
 * production build, 2026-11-01), the built-in plans otherwise.
 */
export function publicPlans(): Promise<PlansConfig> {
  return Promise.race([getPlansConfig(), new Promise<PlansConfig>((r) => setTimeout(() => r(mergePlansConfig(DEFAULT_PLANS)), 3000))]);
}

/** The last free day for everyone, as public pages say it ("31 March 2027"), or null when there's none or it has passed. */
export const publicFreeUntil = async () => freeUntilDay(await publicPlans());
