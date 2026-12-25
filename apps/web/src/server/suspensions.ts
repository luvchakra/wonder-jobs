/**
 * Suspending a person (WORKS-26): a platform admin stops an account after a report (server/memberReports.ts), and can
 * lift it again. Nothing of theirs is deleted or changed: while it lasts, the server refuses their requests
 * (`auth.ts::requireSession`) and other members don't see them (`hiddenFrom`, `openProfiles`, `viewPortfolio`…).
 *
 * Kept in the platform's own document (`wj.suspensions`), read through a short in-memory cache, so a suspension counts
 * everywhere within CACHE_MS. A read that fails uses the last answer for a few minutes, then throws: nobody is let in, and
 * nothing is shown, on a guess. The account id never leaves the server; an admin names a suspension by its own id.
 *
 * Deleting a suspended account deletes all of the above, and keeps one thing for SUSPENDED_EMAIL_DAYS: a keyed one-way code of its
 * email (WJ-1491), so the same email can't start again. It names nobody, and the privacy notice says it is kept.
 */
import { SUSPENDED_EMAIL_DAYS } from "@/content/privacy";
import { newId } from "@/lib/ids";
import { accountEmail } from "@/server/accountEmail";
import { hmacSha256Hex, sha256Hex } from "@/server/crypto";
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
  /** The code of the email they had when suspended; server only. */
  email?: string;
  /** Set for a deleted account: until when its email stays refused. */
  until?: string;
}
type People = Record<string, Suspension>;
/** Deleted while suspended, by the code of the email. */
type Former = Record<string, { id: string; at: string; until: string }>;
interface List {
  people: People;
  former: Former;
}

let cache: { at: number; list: List } | null = null;
let reading: Promise<List> | null = null;

const objectOf = <T,>(v: unknown): Record<string, T> => (v && typeof v === "object" ? (v as Record<string, T>) : {});
/** What is stored, without the codes whose time is up. */
const listOf = (state: unknown, now = Date.now()): List => {
  const s = objectOf<unknown>(state);
  return { people: objectOf(s.people), former: Object.fromEntries(Object.entries(objectOf<Former[string]>(s.former)).filter(([, f]) => Date.parse(f.until) > now)) };
};

/** One address however it is written: case, and Gmail's dots and +tags, reach the same inbox. */
export function sameInbox(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  const plain = local.split("+")[0];
  return domain === "gmail.com" || domain === "googlemail.com" ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${domain}`;
}
/** Never the address itself: a keyed hash, useless without the server's secret. */
function codeOf(email: string): string {
  const secret = process.env.SECRET_ENCRYPTION_KEY;
  const text = `suspended-email:${sameInbox(email)}`;
  return secret ? hmacSha256Hex(secret, text) : sha256Hex(text);
}

/** Everyone suspended now, by account. `fresh` skips the cache. Throws when it can't be read and no recent answer is known. */
export const suspensions = async (fresh = false): Promise<People> => (await read(fresh)).people;

async function read(fresh = false): Promise<List> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.list;
  if (fresh || !reading) {
    const asked = stateStore.get(PLATFORM_TENANT, KEY).then((doc) => {
      const list = listOf(doc?.state);
      cache = { at: Date.now(), list };
      return list;
    });
    if (fresh) return asked;
    reading = asked.finally(() => (reading = null));
  }
  try {
    return await reading!;
  } catch (e) {
    if (cache && Date.now() - cache.at < STALE_MS) return cache.list;
    throw e;
  }
}

/** The account's suspension. With its `email`, also when an account with that email was deleted while suspended. */
export async function suspensionOf(tenantId: string, email?: string): Promise<Suspension | null> {
  const { people, former } = await read();
  if (Object.hasOwn(people, tenantId)) return people[tenantId];
  if (!email || !Object.keys(former).length) return null;
  const f = former[codeOf(email)];
  return f && Date.parse(f.until) > Date.now() ? formerly(f) : null;
}
const formerly = (f: Former[string]): Suspension => ({ ...f, name: "", by: "", reason: `An account with this email was suspended and then deleted. The email can't be used again until ${f.until.slice(0, 10)}.` });

/** Everyone suspended, and the deleted accounts whose email is still refused, newest first: for the admins' list. */
export async function allSuspensions(): Promise<Suspension[]> {
  const { people, former } = await read(true);
  // The code of the email stays here.
  const shown = Object.values(people).map((s) => ({ ...s, email: undefined }));
  const deleted = [...new Map(Object.values(former).map((f) => [f.id, formerly(f)])).values()];
  return [...shown, ...deleted].sort((a, b) => b.at.localeCompare(a.at));
}

/** The suspended accounts, for leaving them out of what others see; never the viewer's own. */
export async function suspendedIds(viewer?: string | null): Promise<Set<string>> {
  return new Set(Object.keys(await suspensions()).filter((t) => t !== viewer));
}

/** For work done in the background (a scheduled search, a nudge): whether to skip them. A failed read skips nobody. */
export const skipSuspended = (tenantId: string): Promise<boolean> => suspensionOf(tenantId).then(Boolean, () => false);

/** Changes the list as it is now, so two admins at once both count. `change` returns null to leave it. */
async function edit(change: (had: List) => List | null): Promise<void> {
  for (let i = 0; i < 5; i++) {
    const doc = await stateStore.get(PLATFORM_TENANT, KEY);
    const list = change(listOf(doc?.state));
    if (!list) return;
    const { saved } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: list }, { [KEY]: doc?.version ?? -1 });
    if (saved[KEY]) {
      cache = { at: Date.now(), list };
      return;
    }
  }
  throw new Error("The suspension list kept changing.");
}

/** Suspend an account. Already suspended: nothing changes, and the one in force comes back. The caller checked who asks. */
export async function suspend(tenantId: string, input: Pick<Suspension, "name" | "reason" | "by"> & { email?: string }): Promise<{ suspension: Suspension; repeated: boolean }> {
  let out: { suspension: Suspension; repeated: boolean } | undefined;
  await edit((had) => {
    if (Object.hasOwn(had.people, tenantId)) {
      out = { suspension: had.people[tenantId], repeated: true };
      return null;
    }
    const suspension: Suspension = { id: newId("sus"), name: input.name.slice(0, 120), reason: input.reason.slice(0, MAX_REASON), by: input.by, at: new Date().toISOString(), ...(input.email ? { email: codeOf(input.email) } : {}) };
    out = { suspension, repeated: false };
    return { ...had, people: { ...had.people, [tenantId]: suspension } };
  });
  return out!;
}

/** Lift a suspension by its own id; null when it isn't there (already lifted, or its time is up). */
export async function lift(id: string): Promise<Suspension | null> {
  let gone: Suspension | null = null;
  await edit((had) => {
    const without = <T extends { id: string }>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([, s]) => s.id !== id));
    const old = Object.values(had.former).find((f) => f.id === id);
    gone = Object.values(had.people).find((s) => s.id === id) ?? (old ? formerly(old) : null);
    // A deleted account may have left two codes (the email it was suspended with, and a later one): both go.
    return gone ? { people: without(had.people), former: without(had.former) } : null;
  });
  return gone;
}

/** Account export: that it is suspended, when and why (what they are told anyway); not which admin. */
export async function exportSuspension(tenantId: string): Promise<unknown> {
  const s = (await suspensions(true))[tenantId];
  return s ? { since: s.at, reason: s.reason } : null;
}

/**
 * Account erasure: the name, the reason and the account id go. The code of the email stays for SUSPENDED_EMAIL_DAYS,
 * the one they were suspended with and the one they have now.
 */
export async function eraseSuspension(tenantId: string): Promise<void> {
  if (!Object.hasOwn(await suspensions(true), tenantId)) return;
  const now = (await accountEmail(tenantId))?.email;
  await edit((had) => {
    const s = had.people[tenantId];
    if (!s) return null;
    const until = new Date(Date.now() + SUSPENDED_EMAIL_DAYS * 86_400_000).toISOString();
    const codes = new Set([...(s.email ? [s.email] : []), ...(now ? [codeOf(now)] : [])]);
    return { people: Object.fromEntries(Object.entries(had.people).filter(([t]) => t !== tenantId)), former: { ...had.former, ...Object.fromEntries([...codes].map((c) => [c, { id: s.id, at: s.at, until }])) } };
  });
}

/** Daily: drops the codes whose time is up (they already count for nothing). Returns how many went. */
export async function purgeFormerSuspensions(): Promise<number> {
  const stored = Object.keys(objectOf(objectOf<unknown>((await stateStore.get(PLATFORM_TENANT, KEY))?.state).former)).length;
  const left = Object.keys((await read(true)).former).length;
  if (stored > left) await edit((had) => had);
  return stored - left;
}

/** For tests. */
export function __resetSuspensionCache() {
  cache = reading = null;
}
