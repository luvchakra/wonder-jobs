/**
 * Suspending a person (WORKS-26): a platform admin stops an account after a report (server/memberReports.ts), and can
 * lift it again. Nothing of theirs is deleted or changed: while it lasts, the server refuses their requests
 * (`auth.ts::requireSession`) and other members don't see them (`hiddenFrom`, `openProfiles`, `viewPortfolio`…).
 *
 * Kept in the platform's own document (`wj.suspensions`), read through a short in-memory cache, so a suspension counts
 * everywhere within CACHE_MS. A read that fails uses the last answer for a few minutes, then throws: nobody is let in, and
 * nothing is shown, on a guess. The account id never leaves the server; an admin names a suspension by its own id.
 */
import { newId } from "@/lib/ids";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

const KEY = "wj.suspensions" as const;
const CACHE_MS = 15_000;
const STALE_MS = 5 * 60_000;
export const MAX_REASON = 500;

export interface Suspension {
  id: string;
  /** The name they went by where they were reported, for the admins' list. */
  name: string;
  /** What the person is told. */
  reason: string;
  /** The admin. */
  by: string;
  at: string;
}
type People = Record<string, Suspension>;

let cache: { at: number; people: People } | null = null;
let reading: Promise<People> | null = null;

const peopleOf = (state: unknown): People => {
  const p = (state as { people?: unknown } | null | undefined)?.people;
  return p && typeof p === "object" ? (p as People) : {};
};

/** Everyone suspended now, by account. `fresh` skips the cache. Throws when it can't be read and no recent answer is known. */
export async function suspensions(fresh = false): Promise<People> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.people;
  if (fresh || !reading) {
    const read = stateStore.get(PLATFORM_TENANT, KEY).then((doc) => {
      const people = peopleOf(doc?.state);
      cache = { at: Date.now(), people };
      return people;
    });
    if (fresh) return read;
    reading = read.finally(() => (reading = null));
  }
  try {
    return await reading!;
  } catch (e) {
    if (cache && Date.now() - cache.at < STALE_MS) return cache.people;
    throw e;
  }
}

export async function suspensionOf(tenantId: string): Promise<Suspension | null> {
  const people = await suspensions();
  return Object.hasOwn(people, tenantId) ? people[tenantId] : null;
}

/** The suspended accounts, for leaving them out of what others see; never the viewer's own. */
export async function suspendedIds(viewer?: string | null): Promise<Set<string>> {
  return new Set(Object.keys(await suspensions()).filter((t) => t !== viewer));
}

/** For work done in the background (a scheduled search, a nudge): whether to skip them. A failed read skips nobody. */
export const skipSuspended = (tenantId: string): Promise<boolean> => suspensionOf(tenantId).then(Boolean, () => false);

/** Changes the list as it is now, so two admins at once both count. `change` returns null to leave it. */
async function edit(change: (had: People) => People | null): Promise<void> {
  for (let i = 0; i < 5; i++) {
    const doc = await stateStore.get(PLATFORM_TENANT, KEY);
    const people = change(peopleOf(doc?.state));
    if (!people) return;
    const { saved } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: { people } }, { [KEY]: doc?.version ?? -1 });
    if (saved[KEY]) {
      cache = { at: Date.now(), people };
      return;
    }
  }
  throw new Error("The suspension list kept changing.");
}

/** Suspend an account. Already suspended: nothing changes, and the one in force comes back. The caller checked who asks. */
export async function suspend(tenantId: string, input: Pick<Suspension, "name" | "reason" | "by">): Promise<{ suspension: Suspension; repeated: boolean }> {
  let out: { suspension: Suspension; repeated: boolean } | undefined;
  await edit((had) => {
    if (Object.hasOwn(had, tenantId)) {
      out = { suspension: had[tenantId], repeated: true };
      return null;
    }
    const suspension: Suspension = { id: newId("sus"), name: input.name.slice(0, 120), reason: input.reason.slice(0, MAX_REASON), by: input.by, at: new Date().toISOString() };
    out = { suspension, repeated: false };
    return { ...had, [tenantId]: suspension };
  });
  return out!;
}

/** Lift a suspension by its own id; null when it isn't there (already lifted, or the account was deleted). */
export async function lift(id: string): Promise<Suspension | null> {
  let gone: Suspension | null = null;
  await edit((had) => {
    const found = Object.entries(had).find(([, s]) => s.id === id);
    gone = found?.[1] ?? null;
    return found ? Object.fromEntries(Object.entries(had).filter(([t]) => t !== found[0])) : null;
  });
  return gone;
}

/** Account export: that it is suspended, when and why (what they are told anyway); not which admin. */
export async function exportSuspension(tenantId: string): Promise<unknown> {
  const s = (await suspensions(true))[tenantId];
  return s ? { since: s.at, reason: s.reason } : null;
}

/** Account erasure: their name and the reason go with the account. */
export const eraseSuspension = (tenantId: string): Promise<void> => edit((had) => (Object.hasOwn(had, tenantId) ? Object.fromEntries(Object.entries(had).filter(([t]) => t !== tenantId)) : null));

/** For tests. */
export function __resetSuspensionCache() {
  cache = reading = null;
}
