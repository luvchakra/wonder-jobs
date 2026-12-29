/**
 * Per-tenant state documents (one JSON document per client store).
 * Supabase-backed when configured; in-memory otherwise so local development
 * and previews keep working (the browser also keeps a localStorage copy).
 *
 * Reads and writes are batched: the client loads every store in one request
 * and saves all dirty stores in one request, and the Supabase path does each
 * of those in a single database round trip.
 */
import { getSupabaseAdmin, touchTenant } from "./supabase";
import { sameJson } from "@/domain/state/merge";

// The "wj.m.*" documents are the live modules' own stores (wonderworks/store.ts), one per module; stateStores.test.ts checks every live module has one.
export const STATE_STORES = ["wj.career", "wj.jobs", "wj.applications", "wj.automation", "wj.ai", "wj.workflow", "wj.actions", "wj.ui", "wj.m.internships", "wj.m.teaching", "wj.m.services", "wj.m.therapists", "wj.m.events", "wj.m.cofounders", "wj.m.marketplace", "wj.m.scholarships", "wj.m.schedules"] as const;
export type StateStoreName = (typeof STATE_STORES)[number];
/**
 * Documents only server routes write (JobsApply sessions: helper-reported evidence and the audit trail).
 * Never accepted by `/api/state` and never returned by `getAll`, so the browser can neither overwrite
 * nor bulk-read them; they're reached only through their own tenant-checked routes.
 */
// wj.plan: a tenant's own usage counters; wj.plans: the operator's plan configuration, held under the platform tenant.
// wj.digest: the activity digest's on/off choice and its send log (server-written; the client reads it through /api/digest).
// wj.billingadmin / wj.apiplan: billing-admin state (automatic discounts, the money-call ledger) and WorksLake API pricing, platform tenant only.
// wj.scheduler / wj.cronruns: the platform scheduler's settings and its recent cron runs (counts only), platform tenant only.
// wj.companynames: names whose Wikidata website lookup found nothing, with the date (nameDomains.ts), platform tenant only.
// wj.ratingruns: the company-ratings job's run history (counts and masked key names only), platform tenant only.
// wj.notifyprefs: what the person wants pushed or emailed (Notification center).
// wj.setupdecisions: which data-source decisions the owner marked done on Sources → Import (id → when, by whom, note), platform tenant only.
// wj.moderation: listings hidden, banned or deleted (by reports past the threshold, an admin or their poster) and the report threshold, platform tenant only; never a reporter.
// wj.suspensions: accounts a platform admin suspended (server/suspensions.ts): the name, the reason they are told, who and when, platform tenant only.
// wj.keynotes: the admin's tags, note and reminder date on each platform key (never a value), platform tenant only.
// wj.keyruns: Admin → Keys' play button: each key family's last run of the sources that use it (counts and outcomes only, never a value), platform tenant only.
// wj.liverun: the collection runner's live progress (an Import now press sent to GitHub, and the run's steps), platform tenant only.
// wj.importruns: every import run (Import now, a module's import, each hourly collection) with each source's outcome, the newest 60, platform tenant only.
// wj.gatewayrefresh: when gateway listings were last stored in WorksLake for every module, and how many per module, platform tenant only.
// wj.setupjob: Sources → Import's server job (Test & activate all): its items, each one's outcome, and its lease, platform tenant only.
// wj.loadalerts: admins waiting to hear that a source's listings have loaded (server/jobslake/loadAlerts.ts), platform tenant only.
// wj.datadb: the optional WorksLake data database's connection (URL, encrypted service key, on/off), platform tenant only.
// wj.dbsafeguards: the storage safeguards' settings and last run (Admin → Settings → Storage), platform tenant only.
// wj.schedruns: each module scheduled search's run state (next run, what it last found, listing ids seen), cron-written.
// wj.notifyadmin: the platform's notification settings (Admin → Settings → Notifications), platform tenant only.
// wj.mailed: which notification emails went to this person and when (keys and times only), so one is never sent twice.
// wj.accountmenu / wj.youmenu / wj.findkindsmenu: the account menu's, the You page's and Find's coming-soon menu's order and hidden items, set by a platform admin for every user, platform tenant only.
// wj.avatar: the candidate's profile photo (a small JPEG/PNG/WebP), read and written only through /api/avatar.
// wj.sensitive: the candidate's answers to sensitive questions (EEO, work authorization, declarations) and ID numbers — all encrypted.
// wj.studyrules: the rules for Skill Up tests (Admin → Courses → Tests & exams), platform tenant only.
// wj.courses: who may open each Skill Up course, its wording, lessons and order (Admin → Courses), platform tenant only. Holds the emails an admin chose; server/skillup/catalogue.ts exports and erases them with the account.
// wj.study: Skill Up tests, assignment answers and certificates (server/skillup/study.ts), written only by its own routes.
// wj.learnlog: a member's Skill Up activity by day (lessons opened, time, finished), written only by /api/skill-up/activity; Admin → Courses → Analytics counts it without saying who.
// wj.courseshares: the Skill Up links a member made and those they opened, by random code (server/skillup/sharing.ts); senders see counts, never who.
// wj.coursereviews: the ratings and reviews a member gave Skill Up courses (server/skillup/reviews.ts); other members see the stars, words, first name and initial.
// wj.noticecount, wj.testmailcount: how many notification emails, and how many sign-in emails of the test site, went today (a count, never to whom), platform tenant only.
// wj.skilluptotals: Skill Up's totals for the WonderApps dashboard (server/skillup/totals.ts): counts and course names, never who or what anyone wrote, platform tenant only.
// wj.skillupask: the key the dashboard's Refresh asks for those totals with (migration 0082); it allows that count and nothing else, platform tenant only.
// wj.crashes: what broke on the live site lately (server/platform/crash.ts), platform tenant only; never who it happened to.
// wj.teamemails: when the WonderApps portal was last told which emails the team gets, and by which release (server/platform/teamEmails.ts), platform tenant only.
// wj.askai: WonderWorks AI's switches, monthly limit and spending by feature (server/ai/budget.ts): amounts and counts, never what was asked or who asked, platform tenant only.
// wj.brand / wj.brandfiles: the product's name, colours and wording, and its uploaded logo and icon (Admin → Settings → Branding), platform tenant only.
// wj.network: when a member left the Network (server/network/network.ts), so they are never added again by default.
export const SERVER_STORES = ["wj.jobsapply", "wj.plan", "wj.plans", "wj.digest", "wj.billingadmin", "wj.apiplan", "wj.sensitive", "wj.scheduler", "wj.cronruns", "wj.ratingruns", "wj.companynames", "wj.avatar", "wj.accountmenu", "wj.youmenu", "wj.findkindsmenu", "wj.mailed", "wj.notifyprefs", "wj.notifyadmin", "wj.schedruns", "wj.setupdecisions", "wj.dbsafeguards", "wj.datadb", "wj.datadbs", "wj.setupjob", "wj.gatewayrefresh", "wj.importruns", "wj.moderation", "wj.jsearchcap", "wj.landing", "wj.liverun", "wj.keynotes", "wj.keyruns", "wj.coverage", "wj.look", "wj.study", "wj.studyrules", "wj.courses", "wj.learnlog", "wj.courseshares", "wj.coursereviews", "wj.crashes", "wj.noticecount", "wj.testmailcount", "wj.suspensions", "wj.loadalerts", "wj.teamemails", "wj.askai", "wj.brand", "wj.brandfiles", "wj.feedbackbutton", "wj.modulerow", "wj.founding", "wj.network", "wj.skilluptotals", "wj.skillupask"] as const;
export type ServerStoreName = (typeof SERVER_STORES)[number];
export type AnyStoreName = StateStoreName | ServerStoreName;
export const MAX_STATE_BYTES = 2_000_000;
/** A batched save may carry every store at once. */
export const MAX_BATCH_BYTES = 6_000_000;

export interface StateDoc {
  state: unknown;
  version: number;
  updatedAt: string;
}

export type StateDocs = Partial<Record<StateStoreName, StateDoc>>;
export type SaveResult = Partial<Record<AnyStoreName, { version: number; updatedAt: string }>>;

/** What a checked save did: `conflicts` holds the account's own copy of each document that had changed, left as it was. */
export interface CheckedSave {
  saved: SaveResult;
  conflicts: Partial<Record<AnyStoreName, StateDoc>>;
}

export interface StateStore {
  get(tenantId: string, store: AnyStoreName): Promise<StateDoc | undefined>;
  getAll(tenantId: string): Promise<StateDocs>;
  put(tenantId: string, store: AnyStoreName, state: unknown): Promise<StateDoc>;
  /** Tenants that have a document for this store. Used by the scheduled-run cron to find work. */
  listTenants(store: AnyStoreName, limit?: number): Promise<string[]>;
  putMany(tenantId: string, docs: Partial<Record<AnyStoreName, unknown>>): Promise<SaveResult>;
  /**
   * Saves each document only if the account's copy is still the version it was made from, so nobody's changes are
   * written over unseen (WJ-1340). A document the account doesn't have is created; a version of -1 (not known) never
   * matches one it has.
   */
  putChecked(tenantId: string, docs: Partial<Record<AnyStoreName, unknown>>, versions: Partial<Record<AnyStoreName, number>>): Promise<CheckedSave>;
  remove(tenantId: string, store: AnyStoreName): Promise<void>;
}

class MemoryStateStore implements StateStore {
  private data = new Map<string, StateDoc>();
  private key(t: string, s: string) {
    return `${t}::${s}`;
  }
  async get(t: string, s: AnyStoreName) {
    return this.data.get(this.key(t, s));
  }
  async getAll(t: string) {
    const out: StateDocs = {};
    for (const s of STATE_STORES) {
      const doc = this.data.get(this.key(t, s));
      if (doc) out[s] = doc;
    }
    return out;
  }
  async put(t: string, s: AnyStoreName, state: unknown) {
    const prev = this.data.get(this.key(t, s));
    const doc = { state, version: (prev?.version ?? 0) + 1, updatedAt: new Date().toISOString() };
    this.data.set(this.key(t, s), doc);
    return doc;
  }
  async listTenants(store: AnyStoreName, limit = 200) {
    const out: string[] = [];
    for (const key of this.data.keys()) {
      const [tenant, s] = key.split("::");
      if (s === store && !out.includes(tenant)) out.push(tenant);
      if (out.length >= limit) break;
    }
    return out;
  }
  async putMany(t: string, docs: Partial<Record<AnyStoreName, unknown>>) {
    const out: SaveResult = {};
    for (const [s, state] of Object.entries(docs) as [AnyStoreName, unknown][]) {
      const doc = await this.put(t, s, state);
      out[s] = { version: doc.version, updatedAt: doc.updatedAt };
    }
    return out;
  }
  async putChecked(t: string, docs: Partial<Record<AnyStoreName, unknown>>, versions: Partial<Record<AnyStoreName, number>>) {
    const out: CheckedSave = { saved: {}, conflicts: {} };
    for (const [s, state] of Object.entries(docs) as [AnyStoreName, unknown][]) {
      const now = this.data.get(this.key(t, s));
      if (now && now.version !== versions[s] && !sameJson(now.state, state)) out.conflicts[s] = now;
      else Object.assign(out.saved, await this.putMany(t, { [s]: state }));
    }
    return out;
  }
  async remove(t: string, s: AnyStoreName) {
    this.data.delete(this.key(t, s));
  }
}

class SupabaseStateStore implements StateStore {
  /** False once the batched function is known to be missing (migration 0002 not applied yet). */
  private rpcAvailable = true;

  private sb() {
    const sb = getSupabaseAdmin();
    if (!sb) throw new Error("Supabase is not configured");
    return sb;
  }
  async get(t: string, s: AnyStoreName) {
    const { data, error } = await this.sb().from("app_state").select("state, version, updated_at").eq("tenant_id", t).eq("store", s).maybeSingle();
    if (error) throw new Error(`Could not load ${s}: ${error.message}`);
    return data ? { state: data.state, version: data.version as number, updatedAt: data.updated_at as string } : undefined;
  }
  async getAll(t: string) {
    const { data, error } = await this.sb().from("app_state").select("store, state, version, updated_at").eq("tenant_id", t);
    if (error) throw new Error(`Could not load state: ${error.message}`);
    const out: StateDocs = {};
    for (const row of (data ?? []) as { store: string; state: unknown; version: number; updated_at: string }[]) {
      if (isStateStoreName(row.store)) out[row.store] = { state: row.state, version: row.version, updatedAt: row.updated_at };
    }
    return out;
  }
  async listTenants(store: AnyStoreName, limit = 200) {
    const { data, error } = await this.sb().from("app_state").select("tenant_id").eq("store", store).order("updated_at", { ascending: false }).limit(limit);
    if (error) throw new Error(`Could not list tenants: ${error.message}`);
    return [...new Set((data ?? []).map((r) => (r as { tenant_id: string }).tenant_id))];
  }
  async put(t: string, s: AnyStoreName, state: unknown) {
    const res = await this.putMany(t, { [s]: state });
    const r = res[s];
    if (!r) throw new Error(`Could not save ${s}`);
    return { state, version: r.version, updatedAt: r.updatedAt };
  }
  async putMany(t: string, docs: Partial<Record<AnyStoreName, unknown>>) {
    if (this.rpcAvailable) {
      const { data, error } = await this.sb().rpc("put_state", { p_tenant: t, p_docs: docs });
      if (!error) return (data ?? {}) as SaveResult;
      // PGRST202 = function not found in the schema cache: fall back until the migration lands.
      if (error.code !== "PGRST202" && !/put_state/.test(error.message)) throw new Error(`Could not save state: ${error.message}`);
      this.rpcAvailable = false;
    }
    await touchTenant(t);
    const out: SaveResult = {};
    for (const [s, state] of Object.entries(docs) as [AnyStoreName, unknown][]) {
      const prev = await this.get(t, s);
      const doc = { version: (prev?.version ?? 0) + 1, updatedAt: new Date().toISOString() };
      const { error } = await this.sb().from("app_state").upsert({ tenant_id: t, store: s, state, version: doc.version, updated_at: doc.updatedAt }, { onConflict: "tenant_id,store" });
      if (error) throw new Error(`Could not save ${s}: ${error.message}`);
      out[s] = doc;
    }
    return out;
  }
  async putChecked(t: string, docs: Partial<Record<AnyStoreName, unknown>>, versions: Partial<Record<AnyStoreName, number>>) {
    await touchTenant(t);
    const out: CheckedSave = { saved: {}, conflicts: {} };
    await Promise.all(
      (Object.entries(docs) as [AnyStoreName, unknown][]).map(async ([s, state]) => {
        const updatedAt = new Date().toISOString();
        const from = versions[s] ?? -1;
        // The version is part of the update's own condition: two saves made from the same one can't both land.
        if (from > 0) {
          const { data, error } = await this.sb().from("app_state").update({ state, version: from + 1, updated_at: updatedAt }).eq("tenant_id", t).eq("store", s).eq("version", from).select("version");
          if (error) throw new Error(`Could not save ${s}: ${error.message}`);
          if (data?.length) {
            out.saved[s] = { version: from + 1, updatedAt };
            return;
          }
        }
        let now = await this.get(t, s);
        if (!now) {
          const { error } = await this.sb().from("app_state").insert({ tenant_id: t, store: s, state, version: 1, updated_at: updatedAt });
          if (!error) {
            out.saved[s] = { version: 1, updatedAt };
            return;
          }
          // 23505: another save created it a moment ago.
          if (error.code === "23505") now = await this.get(t, s);
          if (!now) throw new Error(`Could not save ${s}: ${error.message}`);
        }
        if (sameJson(now.state, state)) out.saved[s] = { version: now.version, updatedAt: now.updatedAt };
        else out.conflicts[s] = now;
      }),
    );
    return out;
  }
  async remove(t: string, s: AnyStoreName) {
    const { error } = await this.sb().from("app_state").delete().eq("tenant_id", t).eq("store", s);
    if (error) throw new Error(`Could not remove ${s}: ${error.message}`);
  }
}

const g = globalThis as unknown as { __wjStateStore?: StateStore };
export const stateStore: StateStore = getSupabaseAdmin() ? new SupabaseStateStore() : (g.__wjStateStore ?? (g.__wjStateStore = new MemoryStateStore()));

export function isStateStoreName(s: string): s is StateStoreName {
  return (STATE_STORES as readonly string[]).includes(s);
}
