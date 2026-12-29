import { getSupabaseAdmin, touchTenant } from "../supabase";
import { sha256Hex } from "../crypto";
import { NETWORK_NOTICE_VERSION, PRIVACY_NOTICE_ACCEPTED_FROM, PRIVACY_NOTICE_VERSION, SHORT_CARD_FROM } from "@/content/privacy";

/**
 * Consent / notice records and data-subject request records (migration 0008). Both append-only.
 * Supabase-backed when configured, in memory otherwise. Tenant filters are explicit on every query.
 */
export interface ConsentRecord {
  purpose: string;
  noticeVersion: string;
  granted: boolean;
  at: string;
}

export type PrivacyRequestKind = "export" | "erasure";
export type PrivacyRequestEvent = "requested" | "completed" | "refused";

/** The identifier kept for a data-subject request: a one-way hash, so it survives erasure without the id. */
export const subjectRef = (tenantId: string) => sha256Hex(`wonderjobs-subject:${tenantId}`);

/** Whether a decision on the notice lets the member in: an acceptance of a version that still counts. */
export const noticeCounts = (r: { noticeVersion: string; granted: boolean } | undefined) => !!r && r.granted && r.noticeVersion >= PRIVACY_NOTICE_ACCEPTED_FROM && r.noticeVersion <= PRIVACY_NOTICE_VERSION;

/** Whether the member was told what `version` says: they accepted it or a later one, or closed the card about it. */
export const toldOf = (history: ConsentRecord[], version: string) => history.some((c) => (c.purpose === "privacy_notice" || c.purpose === "privacy_notice_seen") && c.granted && c.noticeVersion >= version);

/**
 * Whether the member was told that everyone is on the Network: the notice they agreed to says so, or they closed a card
 * that did. The one-line card (from SHORT_CARD_FROM) doesn't say it, so closing that one makes nobody findable.
 */
export const toldOfNetwork = (history: ConsentRecord[]) =>
  history.some((c) => c.granted && c.noticeVersion >= NETWORK_NOTICE_VERSION && (c.purpose === "privacy_notice" || (c.purpose === "privacy_notice_seen" && c.noticeVersion < SHORT_CARD_FROM)));

const g = globalThis as { __wjConsents?: Map<string, ConsentRecord[]>; __wjPrivacyRequests?: { subjectRef: string; kind: string; event: string; detail?: string; at: string }[] };
const memConsents = () => (g.__wjConsents ??= new Map());
const memRequests = () => (g.__wjPrivacyRequests ??= []);

export async function recordConsent(tenantId: string, rec: Omit<ConsentRecord, "at">): Promise<ConsentRecord> {
  accepted.delete(tenantId);
  const at = new Date().toISOString();
  const sb = getSupabaseAdmin();
  if (!sb) {
    const list = memConsents().get(tenantId) ?? [];
    list.push({ ...rec, at });
    memConsents().set(tenantId, list);
    return { ...rec, at };
  }
  await touchTenant(tenantId);
  const { error } = await sb.from("consent_records").insert({ tenant_id: tenantId, purpose: rec.purpose, notice_version: rec.noticeVersion, granted: rec.granted });
  if (error) throw new Error(error.message);
  return { ...rec, at };
}

export async function consentHistory(tenantId: string): Promise<ConsentRecord[]> {
  const sb = getSupabaseAdmin();
  if (!sb) return [...(memConsents().get(tenantId) ?? [])].reverse();
  const { data, error } = await sb.from("consent_records").select("purpose, notice_version, granted, at").eq("tenant_id", tenantId).order("at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data as { purpose: string; notice_version: string; granted: boolean; at: string }[]).map((r) => ({ purpose: r.purpose, noticeVersion: r.notice_version, granted: r.granted, at: r.at }));
}

/** The latest decision for a purpose, or undefined. */
export async function latestConsent(tenantId: string, purpose: string): Promise<ConsentRecord | undefined> {
  return (await consentHistory(tenantId)).find((c) => c.purpose === purpose);
}

/**
 * Accounts this server has seen agree to the notice. Only a yes is kept: a no or a failed read is asked again,
 * so an acceptance counts at once on every server. The version is part of the build, so a new notice starts empty.
 */
const accepted = new Map<string, Promise<boolean>>();

/** Whether the account's latest answer to the privacy notice accepts a version that still counts. Throws if it can't be read. */
export function noticeAccepted(tenantId: string): Promise<boolean> {
  const known = accepted.get(tenantId);
  if (known) return known;
  const read = readNoticeAccepted(tenantId);
  // Kept while it's being read too, so a page's first requests share one query.
  accepted.set(tenantId, read);
  const drop = () => {
    if (accepted.get(tenantId) === read) accepted.delete(tenantId);
  };
  read.then((yes) => yes || drop(), drop);
  return read;
}

async function readNoticeAccepted(tenantId: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const last = (await consentHistory(tenantId)).find((c) => c.purpose === "privacy_notice");
    return noticeCounts(last);
  }
  const { data, error } = await sb.from("consent_records").select("notice_version, granted").eq("tenant_id", tenantId).eq("purpose", "privacy_notice").order("at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const last = (data as { notice_version: string; granted: boolean }[])[0];
  return !!last && noticeCounts({ noticeVersion: last.notice_version, granted: last.granted });
}

/** The account is erased: this server asks again rather than remembering it. */
export function forgetNoticeAccepted(tenantId: string) {
  accepted.delete(tenantId);
}

export async function recordPrivacyRequest(tenantId: string, kind: PrivacyRequestKind, event: PrivacyRequestEvent, detail?: string): Promise<void> {
  const ref = subjectRef(tenantId);
  const sb = getSupabaseAdmin();
  if (!sb) {
    memRequests().push({ subjectRef: ref, kind, event, detail, at: new Date().toISOString() });
    return;
  }
  const { error } = await sb.from("privacy_requests").insert({ subject_ref: ref, kind, event, detail: detail ?? null });
  if (error) throw new Error(error.message);
}

export async function privacyRequests(tenantId: string): Promise<{ kind: string; event: string; detail?: string | null; at: string }[]> {
  const ref = subjectRef(tenantId);
  const sb = getSupabaseAdmin();
  if (!sb) return memRequests().filter((r) => r.subjectRef === ref);
  const { data, error } = await sb.from("privacy_requests").select("kind, event, detail, at").eq("subject_ref", ref).order("at", { ascending: true }).limit(500);
  if (error) throw new Error(error.message);
  return data as { kind: string; event: string; detail: string | null; at: string }[];
}

const erasedCache = new Set<string>();
/**
 * Whether this account has been erased. Erasure is permanent, so a positive answer is cached. Used to
 * stop anything re-creating the account afterwards: a late payment webhook, or another device whose
 * access token is still valid for up to an hour after the sign-in identity was deleted.
 */
export async function isErased(tenantId: string): Promise<boolean> {
  if (erasedCache.has(tenantId)) return true;
  const ref = subjectRef(tenantId);
  const sb = getSupabaseAdmin();
  let erased: boolean;
  if (!sb) erased = memRequests().some((r) => r.subjectRef === ref && r.kind === "erasure" && r.event === "completed");
  else {
    const { data, error } = await sb.from("privacy_requests").select("id").eq("subject_ref", ref).eq("kind", "erasure").eq("event", "completed").limit(1);
    if (error) throw new Error(error.message);
    erased = (data?.length ?? 0) > 0;
  }
  if (erased) erasedCache.add(tenantId);
  return erased;
}

/** Memory mode only: erasure removes consent rows (Supabase does it by cascade). */
export function forgetConsentsInMemory(tenantId: string) {
  memConsents().delete(tenantId);
}

/** Tests. */
export function resetPrivacyMemory() {
  erasedCache.clear();
  accepted.clear();
  g.__wjConsents = new Map();
  g.__wjPrivacyRequests = [];
}
