/**
 * Skill Up's totals (domain/skills/totals.ts) for the WonderApps dashboard, kept in one platform document,
 * `wj.skilluptotals`: its read-only role reads views over this document and none of the members' own. Worked out every
 * fourth hour in the hourly run, and at once when the dashboard's Refresh asks (/api/skill-up/totals; owner, 2026-12-29:
 * "it should just get the latest data at that point of time").
 *
 * Our own, test and admin accounts are left out everywhere. If anything can't be read this throws and the document stays
 * as it was, so a failure never shows as zeros.
 */
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { bearerMatches } from "@/server/crypto";
import { stateStore } from "@/server/state";

const STORE = "wj.skilluptotals" as const;
/** The UTC hours it is worked out in: 1, 5, 9… Each run ends before the dashboard reads, at 2:40, 6:40, 10:40… */
const EVERY_HOURS = 4;
const AT_HOUR = 1;
const HOUR_MS = 3_600_000;
/** Made at random in the database by migration 0082, where only the portal's role can read it (`skill_up_ask`). It allows this count and nothing else. */
const KEY_STORE = "wj.skillupask" as const;
const KEY = /^[0-9a-f]{64}$/;
/** Presses closer together than this get the count just made. */
const JUST_MADE_MS = 15_000;

let key: string | undefined;
let running: Promise<string> | null = null;
export const forgetTotalsForTests = () => {
  key = undefined;
  running = null;
};

/** Whether the dashboard is asking. "off" where there is no key: a copy of the site without the portal's views. */
export async function dashboardAsks(req: Request): Promise<"yes" | "no" | "off"> {
  // Anything that can't be the key is refused without waking the database.
  if (!KEY.test((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""))) return "no";
  if (key && bearerMatches(req, key)) return "yes";
  const kept = ((await stateStore.get(PLATFORM_TENANT, KEY_STORE))?.state as { key?: unknown } | undefined)?.key;
  if (typeof kept !== "string" || !KEY.test(kept)) return "off";
  key = kept;
  return bearerMatches(req, kept) ? "yes" : "no";
}

const keptAt = async () => ((await stateStore.get(PLATFORM_TENANT, STORE))?.state as { updated_at?: string } | undefined)?.updated_at;

/** In its own hours; and in any hour when there is none yet (a new release) or a run was missed. */
export function totalsDue(hour: number, now: Date, keptAt: string | undefined): boolean {
  const age = now.getTime() - Date.parse(keptAt ?? "");
  if (Number.isNaN(age) || age > (EVERY_HOURS + 1) * HOUR_MS) return true;
  // The call for an hour can come late in it, so two runs may be a little closer than four hours; one repeated never counts.
  return hour % EVERY_HOURS === AT_HOUR && age > 2 * HOUR_MS;
}

/** The hourly run's part. */
export async function keepSkillUpTotals(hour: number, now = new Date()): Promise<{ updated: boolean }> {
  if (!totalsDue(hour, now, await keptAt())) return { updated: false };
  await count(now);
  return { updated: true };
}

async function count(at: Date): Promise<string> {
  // Loaded only when needed: the courses and their tests are a lot of code for the hours without a count.
  const [{ countedLearning }, { ratingTotals }, { openRequestFields }, { skillUpTotals }] = await Promise.all([import("./analytics"), import("./reviews"), import("./courseRequests"), import("@/domain/skills/totals")]);
  const { counts, ...learning } = await countedLearning();
  const [ratings, requests] = await Promise.all([ratingTotals(counts), openRequestFields(counts)]);
  await stateStore.put(PLATFORM_TENANT, STORE, skillUpTotals({ ...learning, ratings, requests, at }));
  return at.toISOString();
}

async function countUnlessJustMade(): Promise<string> {
  const now = new Date();
  const kept = await keptAt();
  const age = now.getTime() - Date.parse(kept ?? "");
  return kept && age >= 0 && age < JUST_MADE_MS ? kept : count(now);
}

/** Refresh's part: works the totals out now and keeps them. Returns when they were worked out. Two asks at once share one count. */
export function refreshSkillUpTotals(): Promise<string> {
  return (running ??= countUnlessJustMade().finally(() => {
    running = null;
  }));
}
