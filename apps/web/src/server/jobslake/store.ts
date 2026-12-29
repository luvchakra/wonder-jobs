/**
 * WorksLake persistence: Supabase (migration 0007) when configured, memory otherwise.
 *
 * If Supabase is configured but migration 0007 hasn't been applied, the store falls back to memory
 * and `status()` says so — the admin portal shows it, so nobody mistakes an in-memory history that
 * resets on restart for durable storage.
 *
 * Each module has its own dataset (WonderWorks, migration 0033): sources and warm-pool postings carry a `module`, and
 * every read filters by it — defaulting to "jobs" — so Jobs never sees another module's rows and no module sees Jobs'.
 */
import type { CanonicalOpportunity } from "@/domain/jobslake/protocol";
import type { SourceRun } from "@/domain/jobslake/health";
import { getSupabaseAdmin } from "@/server/supabase";
import { dataEvery, dataFrom, dataWritable, loadDataDb, WRITE_FRESH_MS, type DataTable } from "@/server/dataDb";
import type { Job } from "@/domain/jobs/types";
import type { AuditEvent, SourceRecord, StoredCredential } from "./types";
import type { ModuleId } from "@/modules/registry";

/** The dataset a source or a posting belongs to (migration 0033). Every read and write names one; Jobs is the default. */
export const sourceModule = (s: Pick<SourceRecord, "module">): ModuleId => s.module ?? "jobs";

/**
 * A warm-pool row's key. Jobs' rows keep the posting's own id (unchanged); another module's are prefixed with the
 * module, so the same posting seen by two modules is two rows and one module's write can never move or overwrite
 * a Jobs row (the table's primary key is still the id alone).
 */
export const opportunityRowId = (module: ModuleId, id: string) => (module === "jobs" ? id : `${module}:${id}`);

/** One source's answer to one search, as the search cache keeps it (domain/jobslake/cache.ts). */
export interface CachedAnswer {
  /** Hash of (source, its config version, depth, normalized search) — see server/jobslake/cache.ts. */
  key: string;
  sourceId: string;
  depth: string;
  jobs: Job[];
  retrieved: number;
  warnings: string[];
  fetchedAt: string;
}

export interface StoreStatus {
  backend: "supabase" | "memory";
  durable: boolean;
  message: string;
}

export interface ListedTitle {
  id: string;
  title: string;
  country: string;
  postedAt: string;
}

export interface JobsLakeStore {
  status(): Promise<StoreStatus>;
  listSources(module?: ModuleId): Promise<SourceRecord[]>;
  putSource(rec: SourceRecord): Promise<void>;
  deleteSource(id: string): Promise<void>;
  recordRuns(runs: SourceRun[]): Promise<void>;
  listRuns(opts?: { sourceId?: string; limit?: number; sinceIso?: string }): Promise<(SourceRun & { relevant?: number; strong?: number })[]>;
  recordContribution(requestId: string, bySource: Record<string, { relevant: number; strong: number }>): Promise<void>;
  appendAudit(e: AuditEvent): Promise<void>;
  listAudit(limit?: number, sourceId?: string): Promise<AuditEvent[]>;
  putCredential(c: StoredCredential): Promise<void>;
  getCredential(ref: string): Promise<StoredCredential | undefined>;
  /** Every credential whose ref starts with this. */
  listCredentials(prefix: string): Promise<StoredCredential[]>;
  deleteCredential(ref: string): Promise<void>;
  upsertOpportunities(opps: CanonicalOpportunity[], module?: ModuleId): Promise<void>;
  getOpportunity(id: string, module?: ModuleId): Promise<CanonicalOpportunity | undefined>;
  listOpportunities(opts?: { limit?: number; sinceIso?: string; module?: ModuleId }): Promise<CanonicalOpportunity[]>;
  /** Only the titles of what `listOpportunities` lists, latest observed first: a small part of the cost of reading them. */
  listTitles(opts: { limit: number; sinceIso: string; module?: ModuleId }): Promise<ListedTitle[]>;
  getOpportunities(ids: string[], module?: ModuleId): Promise<CanonicalOpportunity[]>;
  /** How many listings a module holds (observed since `sinceIso`), counted in the database without reading them. */
  countOpportunities(opts?: { sinceIso?: string; module?: ModuleId }): Promise<number>;
  /** The search cache, in the database that holds `module`'s data (dataDb). */
  getCachedAnswers(keys: string[], module?: ModuleId): Promise<CachedAnswer[]>;
  putCachedAnswers(entries: CachedAnswer[], module?: ModuleId): Promise<void>;
  /** Drops answers fetched before `beforeIso`; returns how many. */
  pruneCachedAnswers(beforeIso: string): Promise<number>;
}

type RunRow = SourceRun & { relevant?: number; strong?: number };

const storedCredential = (r: { ref: string; ciphertext: string; masked: string; created_at: string; replaced_at: string | null }): StoredCredential => ({ ref: r.ref, ciphertext: r.ciphertext, masked: r.masked, createdAt: new Date(r.created_at).toISOString(), replacedAt: r.replaced_at ?? undefined });

class MemoryStore implements JobsLakeStore {
  sources = new Map<string, SourceRecord>();
  runs: RunRow[] = [];
  audit: AuditEvent[] = [];
  creds = new Map<string, StoredCredential>();
  /** module → id → posting. */
  pools = new Map<ModuleId, Map<string, CanonicalOpportunity>>();
  private pool(module: ModuleId) {
    let p = this.pools.get(module);
    if (!p) this.pools.set(module, (p = new Map()));
    return p;
  }
  answers = new Map<string, CachedAnswer>();
  constructor(private reason = "No database configured — WorksLake history is kept in memory and resets when the server restarts.") {}
  async status(): Promise<StoreStatus> {
    return { backend: "memory", durable: false, message: this.reason };
  }
  async listSources(module: ModuleId = "jobs") {
    return [...this.sources.values()].filter((s) => sourceModule(s) === module);
  }
  async putSource(rec: SourceRecord) {
    this.sources.set(rec.id, structuredClone(rec));
  }
  async deleteSource(id: string) {
    this.sources.delete(id);
  }
  async recordRuns(runs: SourceRun[]) {
    this.runs.unshift(...runs.map((r) => ({ ...r })));
    if (this.runs.length > 5000) this.runs.length = 5000;
  }
  async listRuns(opts: { sourceId?: string; limit?: number; sinceIso?: string } = {}) {
    return this.runs.filter((r) => (!opts.sourceId || r.sourceId === opts.sourceId) && (!opts.sinceIso || r.startedAt >= opts.sinceIso)).slice(0, opts.limit ?? 500);
  }
  async recordContribution(requestId: string, bySource: Record<string, { relevant: number; strong: number }>) {
    for (const r of this.runs) if (r.requestId === requestId && bySource[r.sourceId]) Object.assign(r, bySource[r.sourceId]);
  }
  async appendAudit(e: AuditEvent) {
    this.audit.unshift(e);
    if (this.audit.length > 2000) this.audit.length = 2000;
  }
  async listAudit(limit = 100, sourceId?: string) {
    return this.audit.filter((a) => !sourceId || a.sourceId === sourceId).slice(0, limit);
  }
  async putCredential(c: StoredCredential) {
    this.creds.set(c.ref, c);
  }
  async getCredential(ref: string) {
    return this.creds.get(ref);
  }
  async listCredentials(prefix: string) {
    return [...this.creds.values()].filter((c) => c.ref.startsWith(prefix));
  }
  async deleteCredential(ref: string) {
    this.creds.delete(ref);
  }
  async upsertOpportunities(opps: CanonicalOpportunity[], module: ModuleId = "jobs") {
    const pool = this.pool(module);
    for (const o of opps) pool.set(o.id, o);
    if (pool.size > 20_000) {
      const oldest = [...pool.values()].sort((a, b) => a.freshness.lastObservedAt.localeCompare(b.freshness.lastObservedAt)).slice(0, pool.size - 20_000);
      for (const o of oldest) pool.delete(o.id);
    }
  }
  async getOpportunity(id: string, module: ModuleId = "jobs") {
    const pool = this.pool(module);
    return pool.get(id) ?? [...pool.values()].find((o) => o.sourceRecords.some((r) => r.legacyJobId === id));
  }
  async listOpportunities(opts: { limit?: number; sinceIso?: string; module?: ModuleId } = {}) {
    return [...this.pool(opts.module ?? "jobs").values()]
      .filter((o) => !opts.sinceIso || o.freshness.lastObservedAt >= opts.sinceIso)
      .sort((a, b) => b.freshness.lastObservedAt.localeCompare(a.freshness.lastObservedAt))
      .slice(0, opts.limit ?? 500);
  }
  async listTitles(opts: { limit: number; sinceIso: string; module?: ModuleId }) {
    return (await this.listOpportunities(opts)).map((o) => ({ id: o.id, title: o.title, country: o.country, postedAt: o.postedAt }));
  }
  async getOpportunities(ids: string[], module: ModuleId = "jobs") {
    const pool = this.pool(module);
    return ids.flatMap((id) => pool.get(id) ?? []);
  }
  async countOpportunities(opts: { sinceIso?: string; module?: ModuleId } = {}) {
    return [...this.pool(opts.module ?? "jobs").values()].filter((o) => !opts.sinceIso || o.freshness.lastObservedAt >= opts.sinceIso).length;
  }
  async getCachedAnswers(keys: string[]) {
    return keys.flatMap((k) => (this.answers.has(k) ? [structuredClone(this.answers.get(k)!)] : []));
  }
  async putCachedAnswers(entries: CachedAnswer[]) {
    for (const e of entries) this.answers.set(e.key, structuredClone(e));
    if (this.answers.size > 2000) {
      const oldest = [...this.answers.values()].sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt)).slice(0, this.answers.size - 2000);
      for (const e of oldest) this.answers.delete(e.key);
    }
  }
  async pruneCachedAnswers(beforeIso: string) {
    let n = 0;
    for (const [k, e] of this.answers) if (e.fetchedAt < beforeIso && this.answers.delete(k)) n++;
    return n;
  }
}

const TITLES_PAGE = 1000;
/** Ids asked for in one call: they go in its address. */
const IDS_PAGE = 100;
const MISSING = /42P01|PGRST205|does not exist|schema cache/i;

/** Supabase-backed store that degrades to memory, visibly, when the WorksLake tables are missing. */
class SupabaseStore implements JobsLakeStore {
  private fallback: MemoryStore | null = null;
  private probed: Promise<void> | null = null;
  private sb() {
    const sb = getSupabaseAdmin();
    if (!sb) throw new Error("Supabase is not configured");
    return sb.schema("wonderjobs");
  }
  /** A WorksLake data table for one module, in whichever database holds that module's data (dataDb). */
  private data(t: DataTable, module: string = "jobs") {
    const q = dataFrom(t, module);
    if (!q) throw new Error("Supabase is not configured");
    return q;
  }
  private async ready(): Promise<MemoryStore | null> {
    await loadDataDb();
    if (!this.probed) {
      this.probed = (async () => {
        const { error } = await this.sb().from("jobslake_sources").select("id").limit(1);
        if (error && MISSING.test(`${error.code} ${error.message}`)) this.fallback = new MemoryStore("Database is connected, but the WorksLake tables don't exist yet — apply migration 0007_jobslake.sql. Until then WorksLake history is kept in memory and resets when the server restarts.");
      })();
    }
    await this.probed;
    return this.fallback;
  }
  private fail(what: string, error: { message: string }): never {
    throw new Error(`WorksLake could not ${what}: ${error.message}`);
  }

  async status(): Promise<StoreStatus> {
    const fb = await this.ready();
    return fb ? fb.status() : { backend: "supabase", durable: true, message: "Stored in the WonderWorks database." };
  }
  async listSources(module: ModuleId = "jobs") {
    const fb = await this.ready();
    if (fb) return fb.listSources(module);
    const { data, error } = await this.sb().from("jobslake_sources").select("record").eq("module", module);
    if (error) this.fail("load sources", error);
    return (data ?? []).map((r) => r.record as SourceRecord);
  }
  async putSource(rec: SourceRecord) {
    const fb = await this.ready();
    if (fb) return fb.putSource(rec);
    const { error } = await this.sb().from("jobslake_sources").upsert({ id: rec.id, record: rec, status: rec.status, module: sourceModule(rec), updated_at: new Date().toISOString() });
    if (error) this.fail("save the source", error);
  }
  async deleteSource(id: string) {
    const fb = await this.ready();
    if (fb) return fb.deleteSource(id);
    const { error } = await this.sb().from("jobslake_sources").delete().eq("id", id);
    if (error) this.fail("delete the source", error);
  }
  async recordRuns(runs: SourceRun[]) {
    const fb = await this.ready();
    if (fb) return fb.recordRuns(runs);
    if (!runs.length) return;
    const rows = runs.map((r) => ({ id: r.id, source_id: r.sourceId, trigger: r.trigger, request_id: r.requestId ?? null, started_at: r.startedAt, duration_ms: r.durationMs, outcome: r.outcome, retrieved: r.retrieved, valid: r.valid, duplicates: r.duplicates, error_code: r.errorCode ?? null, message: r.message ?? null, search: r.search ?? null }));
    const { error } = await this.sb().from("jobslake_runs").insert(rows);
    if (error) this.fail("record runs", error);
  }
  async listRuns(opts: { sourceId?: string; limit?: number; sinceIso?: string } = {}) {
    const fb = await this.ready();
    if (fb) return fb.listRuns(opts);
    let q = this.sb().from("jobslake_runs").select("*").order("started_at", { ascending: false }).limit(opts.limit ?? 500);
    if (opts.sourceId) q = q.eq("source_id", opts.sourceId);
    if (opts.sinceIso) q = q.gte("started_at", opts.sinceIso);
    const { data, error } = await q;
    if (error) this.fail("load runs", error);
    return (data ?? []).map((r) => ({ id: r.id, sourceId: r.source_id, trigger: r.trigger, requestId: r.request_id ?? undefined, startedAt: new Date(r.started_at).toISOString(), durationMs: r.duration_ms, outcome: r.outcome, retrieved: r.retrieved, valid: r.valid, duplicates: r.duplicates, relevant: r.relevant ?? undefined, strong: r.strong ?? undefined, errorCode: r.error_code ?? undefined, message: r.message ?? undefined, search: r.search ?? undefined }));
  }
  async recordContribution(requestId: string, bySource: Record<string, { relevant: number; strong: number }>) {
    const fb = await this.ready();
    if (fb) return fb.recordContribution(requestId, bySource);
    for (const [sourceId, v] of Object.entries(bySource)) {
      const { error } = await this.sb().from("jobslake_runs").update({ relevant: v.relevant, strong: v.strong }).eq("request_id", requestId).eq("source_id", sourceId);
      if (error) this.fail("record contribution", error);
    }
  }
  async appendAudit(e: AuditEvent) {
    const fb = await this.ready();
    if (fb) return fb.appendAudit(e);
    const { error } = await this.sb().from("jobslake_audit").insert({ at: e.at, actor: e.actor, action: e.action, source_id: e.sourceId ?? null, detail: e.detail ?? {} });
    if (error) this.fail("write the audit trail", error);
  }
  async listAudit(limit = 100, sourceId?: string) {
    const fb = await this.ready();
    if (fb) return fb.listAudit(limit, sourceId);
    let q = this.sb().from("jobslake_audit").select("*").order("at", { ascending: false }).limit(limit);
    if (sourceId) q = q.eq("source_id", sourceId);
    const { data, error } = await q;
    if (error) this.fail("load the audit trail", error);
    return (data ?? []).map((r) => ({ at: new Date(r.at).toISOString(), actor: r.actor, action: r.action, sourceId: r.source_id ?? undefined, detail: r.detail ?? {} }));
  }
  async putCredential(c: StoredCredential) {
    const fb = await this.ready();
    if (fb) return fb.putCredential(c);
    const { error } = await this.sb().from("jobslake_credentials").upsert({ ref: c.ref, ciphertext: c.ciphertext, masked: c.masked, created_at: c.createdAt, replaced_at: c.replacedAt ?? null });
    if (error) this.fail("save the credential", error);
  }
  async getCredential(ref: string) {
    const fb = await this.ready();
    if (fb) return fb.getCredential(ref);
    const { data, error } = await this.sb().from("jobslake_credentials").select("*").eq("ref", ref).maybeSingle();
    if (error) this.fail("load the credential", error);
    return data ? storedCredential(data) : undefined;
  }
  async listCredentials(prefix: string) {
    const fb = await this.ready();
    if (fb) return fb.listCredentials(prefix);
    const { data, error } = await this.sb().from("jobslake_credentials").select("ref, ciphertext, masked, created_at, replaced_at").like("ref", `${prefix.replace(/[\\%_]/g, "\\$&")}%`).limit(1000);
    if (error) this.fail("load the credentials", error);
    return (data ?? []).map(storedCredential);
  }
  async deleteCredential(ref: string) {
    const fb = await this.ready();
    if (fb) return fb.deleteCredential(ref);
    const { error } = await this.sb().from("jobslake_credentials").delete().eq("ref", ref);
    if (error) this.fail("delete the credential", error);
  }
  async upsertOpportunities(opps: CanonicalOpportunity[], module: ModuleId = "jobs") {
    const fb = await this.ready();
    if (fb) return fb.upsertOpportunities(opps, module);
    await loadDataDb(false, WRITE_FRESH_MS);
    // Where the pool lives isn't known yet (dataDb): skip rather than write it to the wrong database.
    if (!dataWritable()) return;
    // Listing retention (owner, 2026-12-12): a posting already older than the threshold isn't written again.
    const { postedTooLongAgo, writeCutoff } = await import("./safeguards");
    const cutoff = await writeCutoff();
    if (cutoff) opps = opps.filter((o) => !postedTooLongAgo({ module, postedAt: o.postedAt }, cutoff));
    for (let i = 0; i < opps.length; i += 200) {
      const rows = opps.slice(i, i + 200).map((o) => ({ id: opportunityRowId(module, o.id), data: o, employer: o.employer.name, title: o.title, posted_at: o.postedAt, last_observed_at: o.freshness.lastObservedAt, module }));
      const { error } = await this.data("jobslake_opportunities", module).upsert(rows);
      if (error) this.fail("update the warm pool", error);
    }
  }
  async getOpportunity(id: string, module: ModuleId = "jobs") {
    const fb = await this.ready();
    if (fb) return fb.getOpportunity(id, module);
    const { data, error } = await this.data("jobslake_opportunities", module).select("data").eq("id", opportunityRowId(module, id)).eq("module", module).maybeSingle();
    if (error) this.fail("load the opportunity", error);
    if (data) return data.data as CanonicalOpportunity;
    // A legacy WonderWorks job id: look for the opportunity whose source records carry it.
    const { data: byLegacy, error: e2 } = await this.data("jobslake_opportunities", module).select("data").eq("module", module).contains("data", { sourceRecords: [{ legacyJobId: id }] }).limit(1);
    if (e2) this.fail("load the opportunity", e2);
    return (byLegacy?.[0]?.data as CanonicalOpportunity | undefined) ?? undefined;
  }
  async listOpportunities(opts: { limit?: number; sinceIso?: string; module?: ModuleId } = {}) {
    const fb = await this.ready();
    if (fb) return fb.listOpportunities(opts);
    let q = this.data("jobslake_opportunities", opts.module ?? "jobs").select("data").eq("module", opts.module ?? "jobs").order("last_observed_at", { ascending: false }).limit(opts.limit ?? 500);
    if (opts.sinceIso) q = q.gte("last_observed_at", opts.sinceIso);
    const { data, error } = await q;
    if (error) this.fail("load the warm pool", error);
    return (data ?? []).map((r) => r.data as CanonicalOpportunity);
  }
  async listTitles(opts: { limit: number; sinceIso: string; module?: ModuleId }) {
    const fb = await this.ready();
    if (fb) return fb.listTitles(opts);
    const mod = opts.module ?? "jobs";
    const out: ListedTitle[] = [];
    // The database answers at most 1,000 rows a call.
    for (let from = 0; from < opts.limit; from += TITLES_PAGE) {
      const { data, error } = await this.data("jobslake_opportunities", mod).select("title, posted_at, id:data->>id, country:data->>country").eq("module", mod).gte("last_observed_at", opts.sinceIso).order("last_observed_at", { ascending: false }).order("id").range(from, Math.min(from + TITLES_PAGE, opts.limit) - 1);
      if (error) this.fail("load the listings' titles", error);
      const rows = (data ?? []) as unknown as { id: string; title: string; country: string | null; posted_at: string | null }[];
      out.push(...rows.map((r) => ({ id: r.id, title: r.title, country: r.country ?? "", postedAt: r.posted_at ? new Date(r.posted_at).toISOString() : "" })));
      if (rows.length < TITLES_PAGE) break;
    }
    return out;
  }
  async getOpportunities(ids: string[], module: ModuleId = "jobs") {
    const fb = await this.ready();
    if (fb) return fb.getOpportunities(ids, module);
    const parts = Array.from({ length: Math.ceil(ids.length / IDS_PAGE) }, (_, i) => ids.slice(i * IDS_PAGE, (i + 1) * IDS_PAGE));
    const read = await Promise.all(
      parts.map(async (part) => {
        const { data, error } = await this.data("jobslake_opportunities", module).select("data").eq("module", module).in("id", part.map((id) => opportunityRowId(module, id)));
        if (error) this.fail("load the opportunities", error);
        return (data ?? []).map((r) => r.data as CanonicalOpportunity);
      }),
    );
    return read.flat();
  }
  async countOpportunities(opts: { sinceIso?: string; module?: ModuleId } = {}) {
    const fb = await this.ready();
    if (fb) return fb.countOpportunities(opts);
    // An index-only count on (module, last_observed_at): ~0.1 s, where reading the listings to count them took 15 s+.
    let q = this.data("jobslake_opportunities", opts.module ?? "jobs").select("id", { count: "exact", head: true }).eq("module", opts.module ?? "jobs");
    if (opts.sinceIso) q = q.gte("last_observed_at", opts.sinceIso);
    const { count, error } = await q;
    if (error) this.fail("count the warm pool", error);
    return count ?? 0;
  }
  async getCachedAnswers(keys: string[], module: ModuleId = "jobs") {
    const fb = await this.ready();
    if (fb) return fb.getCachedAnswers(keys);
    if (!keys.length) return [];
    const { data, error } = await this.data("jobslake_search_cache", module).select("*").in("key", keys);
    if (error) this.fail("read the search cache", error);
    return (data ?? []).map((r) => ({ key: r.key, sourceId: r.source_id, depth: r.depth, jobs: r.jobs as Job[], retrieved: r.retrieved, warnings: (r.warnings ?? []) as string[], fetchedAt: new Date(r.fetched_at).toISOString() }));
  }
  async putCachedAnswers(entries: CachedAnswer[], module: ModuleId = "jobs") {
    const fb = await this.ready();
    if (fb) return fb.putCachedAnswers(entries);
    if (!entries.length) return;
    await loadDataDb(false, WRITE_FRESH_MS);
    if (!dataWritable()) return;
    const rows = entries.map((e) => ({ key: e.key, source_id: e.sourceId, depth: e.depth, jobs: e.jobs, retrieved: e.retrieved, warnings: e.warnings, fetched_at: e.fetchedAt }));
    const { error } = await this.data("jobslake_search_cache", module).upsert(rows);
    if (error) this.fail("write the search cache", error);
  }
  async pruneCachedAnswers(beforeIso: string) {
    const fb = await this.ready();
    if (fb) return fb.pruneCachedAnswers(beforeIso);
    // Every database that may hold some of the cache (each module's own, the shared or main one).
    let total = 0;
    for (const db of dataEvery("jobslake_search_cache")) {
      const { error, count } = await db.from().delete({ count: "exact" }).lt("fetched_at", beforeIso);
      if (error) this.fail("prune the search cache", error);
      total += count ?? 0;
    }
    return total;
  }
}

const g = globalThis as unknown as { __jobsLakeStore?: JobsLakeStore };
/** One store per server process (survives dev HMR). */
export function jobsLakeStore(): JobsLakeStore {
  if (!g.__jobsLakeStore) g.__jobsLakeStore = getSupabaseAdmin() ? new SupabaseStore() : new MemoryStore();
  return g.__jobsLakeStore;
}

/** Tests only. */
export function __setJobsLakeStore(s: JobsLakeStore | undefined) {
  g.__jobsLakeStore = s;
}
export { MemoryStore as __MemoryStore };
