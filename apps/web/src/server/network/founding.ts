/**
 * Who is a Founding member (rule: domain/network/founding). Each real member gets a number when they agree to the
 * privacy notice, in the order they do (`wonderjobs.member_numbers`, migration 0073); it never changes. The rule is kept
 * under the platform tenant and only platform admins change it. Of a number, only "founding" ever leaves the server to
 * other members, and only on a profile they may open (`network.ts::viewMember`).
 */
import { cleanFounding, foundingAt, isTestEmail, lastFounding, type FoundingRule } from "@/domain/network/founding";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import type { Session } from "../auth";
import { table } from "../db/table";
import { routeFailed } from "../platform/crash";
import { stateStore } from "../state";
import { getSupabaseAdmin } from "../supabase";

const KEY = "wj.founding" as const;
const FRESH_MS = 60_000;

type NumberRow = { tenant_id: string; number: number; created_at: string };
const numbers = () => table<NumberRow>("member_numbers");

let kept: { at: number; rule: FoundingRule } | null = null;
export const forgetFoundingForTests = () => {
  kept = null;
};

/** The rule in force; `fresh` skips the minute's cache. Throws when it can't be read. */
export async function foundingRule(fresh = false): Promise<FoundingRule> {
  if (!fresh && kept && Date.now() - kept.at < FRESH_MS) return kept.rule;
  const rule = cleanFounding((await stateStore.get(PLATFORM_TENANT, KEY))?.state);
  kept = { at: Date.now(), rule };
  return rule;
}

const numberOf = async (tenantId: string) => (await numbers().one({ tenant_id: tenantId }))?.number;

/**
 * The member's number, giving them the next one if they have none. Null for an account that isn't a real member: a test
 * address, or no email at all. Call it only for someone who agreed to the privacy notice.
 */
export async function numberMember(s: Session): Promise<number | null> {
  if (!s.email || isTestEmail(s.email)) return null;
  const had = await numberOf(s.tenantId);
  if (had) return had;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb.rpc("claim_member_number", { p_tenant: s.tenantId });
    if (error) throw new Error(`Could not number the member: ${error.message}`);
    return (data as number | null) ?? null;
  }
  const last = (await numbers().all({ order: "created_at", limit: 1_000_000 })).reduce((m, r) => Math.max(m, r.number), 0);
  await numbers().insert({ tenant_id: s.tenantId, number: last + 1, created_at: new Date().toISOString() });
  return last + 1;
}

/** Whether a badge shows; a failed read shows none rather than breaking the page or claiming one. */
async function badge(number: () => Promise<number | null | undefined>): Promise<boolean> {
  try {
    const [n, rule] = await Promise.all([number(), foundingRule()]);
    return !!n && foundingAt(n, rule);
  } catch (e) {
    routeFailed("founding member read failed", e);
    return false;
  }
}
export const isFounding = (tenantId: string) => badge(() => numberOf(tenantId));
/** Which of these accounts are Founding members; none when it can't be read. */
export async function foundingAmong(tenantIds: string[]): Promise<Set<string>> {
  try {
    const [rows, rule] = await Promise.all([numbers().findIn("tenant_id", [...new Set(tenantIds)]), foundingRule()]);
    return new Set(rows.filter((r) => foundingAt(r.number, rule)).map((r) => r.tenant_id));
  } catch (e) {
    routeFailed("founding members read failed", e);
    return new Set();
  }
}
/** The caller's own, for a route behind `requireSession`: they have agreed to the notice. */
export const myFounding = (s: Session) => badge(() => numberMember(s));

/* ---- Admin → Founding members ---------------------------------------------------------------------------------- */

export interface FoundingPerson {
  number: number;
  name: string;
  email: string;
  joined: string;
  state: "founding" | "left_out" | "after";
}
export interface FoundingList {
  rule: FoundingRule;
  /** How many carry the badge now. */
  count: number;
  people: FoundingPerson[];
  /** The list stops before the last badge: `count` is of those listed. */
  cut: boolean;
}
const LIST_MAX = 500;

/** The members in the order they joined, up to a few past the last badge. Platform admins only: the caller checked. */
export async function foundingList(): Promise<FoundingList> {
  const rule = await foundingRule(true);
  const rows = (await numbers().all({ order: "number", limit: LIST_MAX })).filter((r) => r.number <= lastFounding(rule) + 20);
  const [who, names] = await Promise.all([accountsOf(new Set(rows.map((r) => r.tenant_id))), table<{ tenant_id: string; name: string }>("network_profiles").findIn("tenant_id", rows.map((r) => r.tenant_id), {}, { columns: ["tenant_id", "name"] })]);
  const named = new Map(names.map((n) => [n.tenant_id, n.name]));
  const people = rows.map((r): FoundingPerson => {
    const a = who.get(r.tenant_id);
    return { number: r.number, name: named.get(r.tenant_id) || a?.name || "", email: a?.email ?? "", joined: a?.at ?? r.created_at, state: rule.leftOut.includes(r.number) ? "left_out" : foundingAt(r.number, rule) ? "founding" : "after" };
  });
  return { rule, count: people.filter((p) => p.state === "founding").length, people, cut: rows.length === LIST_MAX };
}

/** The sign-in email, name and start of each account asked for. */
async function accountsOf(ids: Set<string>): Promise<Map<string, { email: string; name: string; at: string }>> {
  const out = new Map<string, { email: string; name: string; at: string }>();
  const sb = getSupabaseAdmin();
  if (!sb || !ids.size) return out;
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list accounts: ${error.message}`);
    for (const u of data.users) {
      const meta = (u.user_metadata ?? {}) as { full_name?: string; name?: string };
      if (ids.has(u.id)) out.set(u.id, { email: u.email ?? "", name: meta.full_name || meta.name || "", at: u.created_at });
    }
    if (data.users.length < 1000 || out.size === ids.size) return out;
  }
}

/** Change part of the rule. Compared with what is stored, so two admins at once both count; audited. */
export async function changeFounding(change: { on?: boolean; limit?: number; leaveOut?: number; putBack?: number }, actor: string): Promise<FoundingRule> {
  for (let i = 0; i < 5; i++) {
    const doc = await stateStore.get(PLATFORM_TENANT, KEY);
    const had = cleanFounding(doc?.state);
    const leftOut = had.leftOut.filter((n) => n !== change.putBack);
    if (change.leaveOut) leftOut.push(change.leaveOut);
    const rule = cleanFounding({ on: change.on ?? had.on, limit: change.limit ?? had.limit, leftOut });
    const { saved } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: { ...rule, updatedAt: new Date().toISOString(), updatedBy: actor } }, { [KEY]: doc?.version ?? -1 });
    if (!saved[KEY]) continue;
    kept = { at: Date.now(), rule };
    await (await import("@/server/jobslake/core")).audit(actor, "founding.rule", undefined, { ...change });
    return rule;
  }
  throw new Error("The rule kept changing. Try again.");
}

/* ---- the member's own data ------------------------------------------------------------------------------------- */

export async function exportMemberNumber(tenantId: string): Promise<unknown> {
  const r = await numbers().one({ tenant_id: tenantId });
  return r ? { number: r.number, since: r.created_at, foundingMember: foundingAt(r.number, await foundingRule()) } : null;
}
export async function eraseMemberNumber(tenantId: string): Promise<void> {
  await numbers().remove({ tenant_id: tenantId });
}
