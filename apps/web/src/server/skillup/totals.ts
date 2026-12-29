/**
 * Keeps Skill Up's totals (domain/skills/totals.ts) in one platform document, `wj.skilluptotals`, for the WonderApps
 * dashboard: its read-only role reads views over this document and none of the members' own. Part of the hourly run.
 *
 * Our own, test and admin accounts are left out everywhere. If anything can't be read this throws and the document stays
 * as it was, so a failure never shows as zeros.
 */
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

const STORE = "wj.skilluptotals" as const;
/** The UTC hours it is worked out in: 1, 5, 9… Each run ends before the dashboard reads, at 2:40, 6:40, 10:40… */
const EVERY_HOURS = 4;
const AT_HOUR = 1;
const HOUR_MS = 3_600_000;

/** In its own hours; and in any hour when there is none yet (a new release) or a run was missed. */
export function totalsDue(hour: number, now: Date, keptAt: string | undefined): boolean {
  const age = now.getTime() - Date.parse(keptAt ?? "");
  if (Number.isNaN(age) || age > (EVERY_HOURS + 1) * HOUR_MS) return true;
  // The call for an hour can come late in it, so two runs may be a little closer than four hours; one repeated never counts.
  return hour % EVERY_HOURS === AT_HOUR && age > 2 * HOUR_MS;
}

export async function keepSkillUpTotals(hour: number, now = new Date()): Promise<{ updated: boolean }> {
  const kept = (await stateStore.get(PLATFORM_TENANT, STORE))?.state as { updated_at?: string } | undefined;
  if (!totalsDue(hour, now, kept?.updated_at)) return { updated: false };
  // Loaded only when needed: the courses and their tests are a lot of code for the other hours.
  const [{ countedLearning }, { ratingTotals }, { openRequestFields }, { skillUpTotals }] = await Promise.all([import("./analytics"), import("./reviews"), import("./courseRequests"), import("@/domain/skills/totals")]);
  const { counts, ...learning } = await countedLearning();
  const [ratings, requests] = await Promise.all([ratingTotals(counts), openRequestFields(counts)]);
  await stateStore.put(PLATFORM_TENANT, STORE, skillUpTotals({ ...learning, ratings, requests, at: now }));
  return { updated: true };
}
