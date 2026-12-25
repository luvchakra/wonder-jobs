import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";
import { getSupabaseAdmin } from "@/server/supabase";
import { dataEvery, loadDataDb, type DataTable } from "@/server/dataDb";
import { MODULE_IDS } from "@/modules/registry";
import { PROSPECT_DATASETS } from "../../../../data-gateway/src/core.mjs";

/**
 * Storage safeguards (owner, 2026-11-01: "build the safeguards ... give the safeguards parameter adjustment fine tune
 * option in admin"). The free database stops taking writes at 500 MB, so a daily pass in the scheduled-runs cron:
 *  1. removes WorksLake listings no source has shown for `staleDays`, except any a person saved or responded to;
 *  2. keeps each gateway source to `gatewayMaxPerSource` listings per module (newest kept) and no listing older than
 *     `gatewayMaxAgeDays`; a source's rows in a prospect dataset (WJ-816) are counted apart, against `prospectMaxPerSource`,
 *     so feeding a dataset never costs a module its listings;
 *  3. measures the database against `limitMb` and alerts on Admin → Overview past `alertPercent`;
 *  4. removes listings posted more than `listingMaxAgeWeeks` weeks ago, in every module whose listings are postings
 *     (owner, 2026-12-12: "anything more than 4 weeks will be removed from the platform", configurable in weeks,
 *     default 4), except any a person saved, applied to or responded to; the same threshold keeps such postings from
 *     being written again (`postedTooLongAgo`). Directory modules (a practice's, a shop's records) have no posting
 *     date to judge, so only the not-seen rules above apply to them; an event still to come is never removed for age.
 * Every number is the admin's (Settings → Storage); `enabled` false stops the deleting, never the measuring.
 */
export interface SafeguardSettings {
  enabled: boolean;
  /** Listing retention: a posting older than this many weeks is removed (owner, 2026-12-12; default 4). */
  listingMaxAgeWeeks: number;
  staleDays: number;
  gatewayMaxPerSource: number;
  gatewayMaxAgeDays: number;
  /** Rows one source may hold in a prospect dataset (businesses, channels), apart from its module listings. */
  prospectMaxPerSource: number;
  limitMb: number;
  /** The optional data database's plan size (DDB, dataDb), for its headroom on Admin → Databases. */
  dataLimitMb: number;
  alertPercent: number;
  /** At most this many rows deleted in one pass, so a first run never stalls the cron. */
  maxDeletesPerRun: number;
}

export const SAFEGUARD_DEFAULTS: SafeguardSettings = { enabled: true, listingMaxAgeWeeks: 4, staleDays: 21, gatewayMaxPerSource: 5000, gatewayMaxAgeDays: 21, prospectMaxPerSource: 50000, limitMb: 500, dataLimitMb: 500, alertPercent: 70, maxDeletesPerRun: 5000 };

/** The allowed range of each number; anything outside is clamped. */
export const SAFEGUARD_RANGES: Record<Exclude<keyof SafeguardSettings, "enabled">, [number, number]> = {
  listingMaxAgeWeeks: [1, 52],
  staleDays: [3, 365],
  gatewayMaxPerSource: [100, 200000],
  gatewayMaxAgeDays: [1, 365],
  prospectMaxPerSource: [100, 300000],
  limitMb: [100, 1000000],
  dataLimitMb: [100, 1000000],
  alertPercent: [10, 99],
  maxDeletesPerRun: [100, 100000],
};

export interface SafeguardRun {
  at: string;
  opportunitiesDeleted: number;
  opportunitiesKept: number;
  gatewayDeleted: number;
  /** Of those removed, how many were past the retention threshold (posted more than listingMaxAgeWeeks ago). */
  agedOut?: number;
  dbBytes: number | null;
  error?: string;
}

const KEY = "wj.dbsafeguards" as const;
type Doc = { settings?: Partial<SafeguardSettings>; lastRun?: SafeguardRun };

export function cleanSafeguards(raw: Partial<SafeguardSettings> | undefined): SafeguardSettings {
  const out = { ...SAFEGUARD_DEFAULTS };
  if (typeof raw?.enabled === "boolean") out.enabled = raw.enabled;
  for (const [k, [lo, hi]] of Object.entries(SAFEGUARD_RANGES) as [keyof typeof SAFEGUARD_RANGES, [number, number]][]) {
    const v = Number(raw?.[k]);
    if (Number.isFinite(v)) out[k] = Math.min(hi, Math.max(lo, Math.round(v)));
  }
  return out;
}

async function readDoc(): Promise<Doc> {
  return ((await stateStore.get(PLATFORM_TENANT, KEY))?.state as Doc | undefined) ?? {};
}

export async function loadSafeguards(): Promise<{ settings: SafeguardSettings; lastRun: SafeguardRun | null }> {
  const d = await readDoc();
  return { settings: cleanSafeguards(d.settings), lastRun: d.lastRun ?? null };
}

export async function saveSafeguards(patch: Partial<SafeguardSettings>): Promise<SafeguardSettings> {
  const d = await readDoc();
  const settings = cleanSafeguards({ ...d.settings, ...patch });
  await stateStore.put(PLATFORM_TENANT, KEY, { ...d, settings });
  (globalThis as { __wjRetention?: unknown }).__wjRetention = undefined;
  return settings;
}

/** The database's size and largest tables (migration 0047); null where the database can't say. */
export async function dbUsage(): Promise<{ dbBytes: number; tables: { name: string; rows: number; bytes: number }[] } | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const { data, error } = await sb.rpc("db_usage");
  if (error || !data) return null;
  const d = data as { db_bytes: number; tables: { name: string; rows: number; bytes: number }[] };
  return { dbBytes: Number(d.db_bytes), tables: d.tables ?? [] };
}

/** Pure: whether usage is past the alert line, and the share used. */
export function usageLevel(dbBytes: number, s: Pick<SafeguardSettings, "limitMb" | "alertPercent">): { percent: number; alert: boolean } {
  const percent = Math.round((dbBytes / (s.limitMb * 1024 * 1024)) * 1000) / 10;
  return { percent, alert: percent >= s.alertPercent };
}

/**
 * Pure: the stale listings that may go. A listing stays when anyone saved or responded to it: by its own id, its id
 * without the module prefix, or a legacy WonderWorks job id one of its source records carries.
 */
export function deletable(rows: { id: string; legacy?: unknown }[], keep: Set<string>): string[] {
  return rows
    .filter((r) => {
      const bare = r.id.includes(":") ? r.id.slice(r.id.indexOf(":") + 1) : r.id;
      if (keep.has(r.id) || keep.has(bare)) return false;
      const legacy = Array.isArray(r.legacy) ? r.legacy.map((x) => (x && typeof x === "object" ? (x as { legacyJobId?: unknown }).legacyJobId : undefined)) : [];
      return !legacy.some((l) => typeof l === "string" && keep.has(l));
    })
    .map((r) => r.id);
}

/**
 * Modules whose listings are directory records (a practice, a business, a shop's catalogue), not postings: the date a
 * source gives them is when the record was last updated, so they are never removed for age, only when no source shows
 * them any more. Prospect datasets (businesses, channels) are directories too.
 */
export const DIRECTORY_MODULES: readonly string[] = ["therapists", "services", "marketplace", ...PROSPECT_DATASETS];
/** The modules whose listings are postings, and so go once older than the retention threshold. */
export const POSTING_MODULES: readonly string[] = MODULE_IDS.filter((m) => !DIRECTORY_MODULES.includes(m));

const WEEK = 7 * 86_400_000;
/** Pure: the retention cutoff: a posting dated before it is past the threshold. */
export function retentionCutoff(s: Pick<SafeguardSettings, "listingMaxAgeWeeks">, now = Date.now()): string {
  return new Date(now - s.listingMaxAgeWeeks * WEEK).toISOString();
}

/** Pure: an event whose own start or end date is today or later is still to come, whatever its listing's age. */
export function stillToCome(attributes: unknown, now = Date.now()): boolean {
  if (!attributes || typeof attributes !== "object") return false;
  const a = attributes as { startDate?: unknown; endDate?: unknown };
  const today = new Date(now).toISOString().slice(0, 10);
  return [a.endDate, a.startDate].some((d) => typeof d === "string" && Number.isFinite(Date.parse(d)) && d.slice(0, 10) >= today);
}

/**
 * Pure: whether a listing is past the retention threshold, judged by its posting date. Undated listings, directory
 * modules and events still to come are never past it (the not-seen rules handle them).
 */
export function postedTooLongAgo(l: { module: string; postedAt?: string | null; attributes?: unknown }, cutoffIso: string, now = Date.now()): boolean {
  if (!POSTING_MODULES.includes(l.module) || !l.postedAt) return false;
  const t = Date.parse(l.postedAt);
  return Number.isFinite(t) && t < Date.parse(cutoffIso) && !stillToCome(l.attributes, now);
}

/** The cutoff new listings are checked against when written, or null when retention is off (cached for a minute). */
const rg = globalThis as unknown as { __wjRetention?: { at: number; cutoff: string | null } };
export async function writeCutoff(now = Date.now()): Promise<string | null> {
  if (rg.__wjRetention && now - rg.__wjRetention.at < 60_000) return rg.__wjRetention.cutoff;
  const { settings } = await loadSafeguards().catch(() => ({ settings: SAFEGUARD_DEFAULTS }));
  const cutoff = settings.enabled ? retentionCutoff(settings, now) : null;
  rg.__wjRetention = { at: now, cutoff };
  return cutoff;
}

/** Every listing id any person saved, applied to or responded to, across Jobs and every module's store. */
async function referencedIds(): Promise<Set<string>> {
  const sb = getSupabaseAdmin()!;
  const keep = new Set<string>();
  const stores = ["wj.jobs", "wj.applications", ...MODULE_IDS.filter((m) => m !== "jobs").map((m) => `wj.m.${m}`)];
  const add = (o: unknown) => {
    if (o && typeof o === "object") for (const k of Object.keys(o)) keep.add(k);
  };
  for (let from = 0; ; from += 500) {
    const { data, error } = await sb.from("app_state").select("store, saved:state->state->saved, responses:state->state->responses, apps:state->state->applications").in("store", stores).range(from, from + 499);
    if (error) throw new Error(`couldn't read saved listings: ${error.message}`);
    for (const r of data ?? []) {
      add(r.saved);
      add(r.responses);
      if (r.apps && typeof r.apps === "object")
        for (const a of Object.values(r.apps as Record<string, unknown>)) {
          const job = (a as { jobId?: unknown })?.jobId;
          if (typeof job === "string") keep.add(job);
        }
    }
    if (!data || data.length < 500) break;
  }
  return keep;
}

/** The daily pass. Measures always; deletes only when enabled, and never more than maxDeletesPerRun. */
/**
 * How far each source is over its limit, counted per module: a source's listings in one module never count against
 * another, and its rows in a prospect dataset have their own limit (WJ-816).
 */
export function overCap(rows: { source_id: string; module: string }[], s: Pick<SafeguardSettings, "gatewayMaxPerSource" | "prospectMaxPerSource">): { source: string; module: string; over: number }[] {
  const per = new Map<string, { source: string; module: string; n: number }>();
  for (const r of rows) {
    const key = `${r.source_id}|${r.module}`;
    const e = per.get(key) ?? { source: r.source_id, module: r.module, n: 0 };
    e.n++;
    per.set(key, e);
  }
  return [...per.values()].map((e) => ({ source: e.source, module: e.module, over: e.n - (PROSPECT_DATASETS.includes(e.module) ? s.prospectMaxPerSource : s.gatewayMaxPerSource) })).filter((e) => e.over > 0);
}

export async function runSafeguards(now = new Date()): Promise<SafeguardRun> {
  const { settings } = await loadSafeguards();
  const run: SafeguardRun = { at: now.toISOString(), opportunitiesDeleted: 0, opportunitiesKept: 0, gatewayDeleted: 0, agedOut: 0, dbBytes: null };
  const sb = getSupabaseAdmin();
  try {
    if (sb && settings.enabled) {
      // The listings may be in the optional data database (dataDb); saves and applications stay in the main one.
      await loadDataDb();
      let budget = settings.maxDeletesPerRun;
      const keep = await referencedIds();
      const cutoff = retentionCutoff(settings, now.getTime());
      // The same pass in every database that holds listings: the shared or main one, and each module's own (dataDb).
      const homes = dataEvery("jobslake_opportunities").map((h, i) => ({ opps: h.from, gw: dataEvery("gateway_listings")[i].from }));
      for (const home of homes) {
        if (budget <= 0) break;
        const data = (t: DataTable) => (t === "gateway_listings" ? home.gw() : home.opps());
        /** Deletes these rows, except any someone kept; returns how many went. */
        const remove = async (t: DataTable, rows: { id: string; legacy?: unknown }[]) => {
          const ids = deletable(rows, keep);
          if (t === "jobslake_opportunities") run.opportunitiesKept += rows.length - ids.length;
          for (let i = 0; i < ids.length; i += 200) {
            const { error: e } = await data(t).delete().in("id", ids.slice(i, i + 200));
            if (e) throw new Error(`couldn't remove old listings: ${e.message}`);
          }
          budget -= ids.length;
          if (t === "jobslake_opportunities") run.opportunitiesDeleted += ids.length;
          else run.gatewayDeleted += ids.length;
          return ids.length;
        };
        // 0. Retention: postings older than the threshold, module by module (each read uses its module index).
        for (const mod of POSTING_MODULES) {
          if (budget <= 0) break;
          const { data: old, error } = await data("jobslake_opportunities").select("id, legacy:data->sourceRecords").eq("module", mod).lt("posted_at", cutoff).limit(budget);
          if (error) throw new Error(`couldn't list old listings: ${error.message}`);
          run.agedOut! += await remove("jobslake_opportunities", (old ?? []) as { id: string; legacy?: unknown }[]);
          if (budget <= 0) break;
          const { data: gold, error: eg } = await data("gateway_listings").select("id, published:doc->publishedAt, attributes:doc->attributes").eq("module", mod).lt("sort_at", cutoff).limit(budget);
          if (eg) throw new Error(`couldn't list old gateway listings: ${eg.message}`);
          const aged = ((gold ?? []) as { id: string; published?: unknown; attributes?: unknown }[]).filter((r) => typeof r.published === "string" && postedTooLongAgo({ module: mod, postedAt: r.published, attributes: r.attributes }, cutoff, now.getTime()));
          run.agedOut! += await remove("gateway_listings", aged);
        }
        if (budget <= 0) break;
        // 1. Stale WorksLake listings, except those someone kept.
        const staleCut = new Date(now.getTime() - settings.staleDays * 86_400_000).toISOString();
        const { data: stale, error } = await data("jobslake_opportunities").select("id, legacy:data->sourceRecords").lt("last_observed_at", staleCut).order("last_observed_at", { ascending: true }).limit(budget);
        if (error) throw new Error(`couldn't list stale listings: ${error.message}`);
        await remove("jobslake_opportunities", (stale ?? []) as { id: string; legacy?: unknown }[]);
        if (budget <= 0) break;
        // 2. Gateway: nothing not re-seen within the age limit, and each source to its newest N; kept ones stay.
        const ageCut = new Date(now.getTime() - settings.gatewayMaxAgeDays * 86_400_000).toISOString();
        const { data: unseen, error: ea } = await data("gateway_listings").select("id").lt("observed_at", ageCut).limit(budget);
        if (ea) throw new Error(`couldn't list old gateway listings: ${ea.message}`);
        await remove("gateway_listings", (unseen ?? []) as { id: string }[]);
        const { data: srcs } = await data("gateway_listings").select("source_id, module").limit(100000);
        for (const { source, module, over: extra } of overCap((srcs ?? []) as { source_id: string; module: string }[], settings)) {
          if (budget <= 0) break;
          const { data: oldest } = await data("gateway_listings").select("id").eq("source_id", source).eq("module", module).order("observed_at", { ascending: true }).limit(Math.min(extra, budget));
          await remove("gateway_listings", (oldest ?? []) as { id: string }[]);
        }
      }
    }
  } catch (e) {
    run.error = e instanceof Error ? e.message : String(e);
  }
  run.dbBytes = (await dbUsage().catch(() => null))?.dbBytes ?? null;
  const d = await readDoc();
  await stateStore.put(PLATFORM_TENANT, KEY, { ...d, lastRun: run });
  return run;
}
