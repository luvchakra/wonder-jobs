/**
 * WorksLake core: the one implementation of search, source testing and refresh. The REST API, the
 * streaming endpoint, the MCP adapter, the admin playground and WonderWorks' scheduled searches all
 * call these functions — no adapter has its own search logic (spec §37).
 *
 * Every event and count reflects work that actually happened: a source is "completed" when its
 * connector returned, a duplicate is counted when canonicalization merged it, and a failing source
 * is recorded and reported without failing the search (spec §44).
 */
import { randomBytes } from "node:crypto";
import type { Job } from "@/domain/jobs/types";
import { canonicalize, mergeWithWarm, normalizeUrl, type Observation } from "@/domain/jobslake/canonical";
import { summarizeHealth, type SourceHealth, type SourceRun } from "@/domain/jobslake/health";
import { planSearch, type Depth, type SearchPlan } from "@/domain/jobslake/planner";
import { PROTOCOL_VERSION, validateOpportunity, type CanonicalOpportunity, type SearchEvent, type SearchRequest, type SearchResponse, type SourceOutcome, type SourceSearchStatus } from "@/domain/jobslake/protocol";
import { matchesLocations, matchesQuery, titleMatches } from "@/services/jobs/normalize";
import { ageLabel, mergeDelta, searchKey } from "@/domain/jobslake/cache";
import { answerFor, isCacheable, lookupAnswers, pruneAnswersIfDue, saveAnswers, type CacheLookup } from "./cache";
import { DestinationBlockedError } from "./safeFetch";
import { asksSince, isAvailable, listSources, NeedsSetupError, runConnector } from "./registry";
import { creditsLeft, topUpBelow } from "./paid";
import { jobsLakeStore, sourceModule, type CachedAnswer, type JobsLakeStore } from "./store";
import { MODULES, type ModuleId } from "@/modules/registry";
import { gatewayModuleForSource } from "./gatewaySources";
import { jobsLakeFlags } from "./flags";
import type { SourceRecord, TestReport } from "./types";
import { bannedCompanies, isBannedListing, prewarmLogos, recordCompanies } from "./companies";
import { after } from "next/server";
import { hiddenListingIds } from "@/server/moderation";
import { boardRef, closedRefs } from "@/server/jobs/origin";
import { postingTooOld } from "@/domain/jobs/age";
import { loadPlatformKeys } from "./platformKeys";
import { homeFirst, placeWithCountry } from "@/domain/jobslake/country";
import { closestTo, reallyIn, wordsApart, type Closest } from "@/domain/jobslake/closest";
import type { VisitorReach } from "@/domain/growth/visitorFind";
import { gatewayRefreshStamp, isGatewayFed } from "./warm";
import { loadState, waitingText } from "./loading";

export const newId = (prefix: string) => `${prefix}_${randomBytes(9).toString("base64url")}`;

/* ----------------------------------------------------------------- audit */

export async function audit(actor: string, action: string, sourceId?: string, detail?: Record<string, unknown>) {
  await jobsLakeStore().appendAudit({ at: new Date().toISOString(), actor, action, sourceId, detail });
}

/* ---------------------------------------------------------------- health */

export async function healthBySource(sinceDays = 7): Promise<Record<string, SourceHealth>> {
  const runs = await jobsLakeStore().listRuns({ sinceIso: new Date(Date.now() - sinceDays * 86_400_000).toISOString(), limit: 5000 });
  const ids = [...new Set(runs.map((r) => r.sourceId))];
  return Object.fromEntries(ids.map((id) => [id, summarizeHealth(id, runs)]));
}

/**
 * Source health for planning a search, kept per server instance for two minutes. Summarising a week of runs (up to
 * 5,000 rows) cost about 0.65 s on every search and 2.4 to 3.5 s on a cold one (measured 2026-11-21), and a week's
 * health barely moves between two searches. A search that records runs of its own drops the copy, so this instance
 * plans its next search on what it just saw (a source that failed now is still held back at once).
 */
const HEALTH_TTL_MS = 2 * 60_000;
let plannedHealth: { at: number; store: unknown; value: Record<string, SourceHealth> } | null = null;
async function healthForPlanning(now = Date.now()): Promise<Record<string, SourceHealth>> {
  const store = jobsLakeStore();
  if (plannedHealth && plannedHealth.store === store && now - plannedHealth.at < HEALTH_TTL_MS) return plannedHealth.value;
  const value = await healthBySource();
  plannedHealth = { at: now, store, value };
  return value;
}

/* --------------------------------------------------------------- helpers */

const BUDGET: Record<Depth, number> = { shallow: 9_000, normal: 14_000, deep: 22_000 };

class TimeoutError extends Error {}
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new TimeoutError(`No response within ${Math.round(ms / 1000)}s`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

// An event may name no organiser; a job must name its employer.
const basicValid = (j: Job) => !!j.title && (j.kind === "event" || (!!j.company && j.company !== "Unknown company")) && normalizeUrl(j.applyUrl) !== null && !Number.isNaN(Date.parse(j.postedAt));

function classify(e: unknown): { outcome: SourceOutcome; code: string; message: string } {
  if (e instanceof TimeoutError) return { outcome: "timeout", code: "SOURCE_TIMEOUT", message: e.message };
  if (e instanceof NeedsSetupError || (e as { code?: string })?.code === "SOURCE_NEEDS_SETUP") return { outcome: "needs_setup", code: "SOURCE_NEEDS_SETUP", message: e instanceof Error ? e.message : "Needs setup" };
  if (e instanceof DestinationBlockedError) return { outcome: "unavailable", code: "DESTINATION_BLOCKED", message: e.message };
  return { outcome: "unavailable", code: "SOURCE_UNAVAILABLE", message: e instanceof Error ? e.message.slice(0, 200) : "Unavailable" };
}

/** The candidate-safe version of a source status: category-level messages only. */
export function publicStatus(s: SourceSearchStatus): SourceSearchStatus {
  const msg: Record<SourceOutcome, string | undefined> = { ok: undefined, empty: "No matching jobs on this source", needs_setup: "Needs setup", timeout: "Didn't respond in time", unavailable: "Temporarily unavailable", skipped: s.message };
  return { sourceId: s.sourceId, sourceName: s.sourceName, outcome: s.outcome, retrieved: s.retrieved, durationMs: s.durationMs, message: msg[s.outcome], ...(s.paid ? { paid: true } : {}), ...(s.cachedAt ? { cachedAt: s.cachedAt, cacheUse: s.cacheUse } : {}) };
}

/** Which WorksLake sources a request may use: the candidate's own legacy choices, plus platform-managed sources. */
function allowedIds(sources: SourceRecord[], req: SearchRequest): string[] | undefined {
  if (!req.sourceIds?.length) return undefined;
  const wanted = new Set(req.sourceIds);
  return sources.filter((s) => wanted.has(s.id) || (s.legacySourceId ? wanted.has(s.legacySourceId) : true)).map((s) => s.id);
}

/** Opportunities in the warm pool that fit this search, from sources this search may use. */
/** Runs a store write/read that a search can do without; logs (no candidate data) and returns undefined on failure. */
async function bookkeeping<T>(what: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[jobslake] could not ${what}: ${e instanceof Error ? e.message : String(e)}`);
    return undefined;
  }
}

/**
 * The warm pool, read from the store at most every two minutes per server instance (it was read in full —
 * up to 3,000 postings with their descriptions — on every search). What a search on this instance writes
 * is merged in at once, so its own results never wait for the next read.
 */
// 10 minutes (was 2): each reload reads and parses up to 3,000 full postings, the heaviest CPU work a search does, and
// Vercel's free plan counts active CPU (owner, 2026-11-01: 90% of the month's 4 hours used). A search's own new postings
// are merged in at once (rememberInPool), so this only delays other instances' new postings by a few minutes.
const POOL_TTL_MS = 10 * 60_000;
// One pool per module's dataset: a module's search never sees another module's postings.
const pools = new WeakMap<JobsLakeStore, Map<ModuleId, { at: number; byId: Map<string, CanonicalOpportunity> }>>();
const poolsOf = (store: JobsLakeStore) => {
  let m = pools.get(store);
  if (!m) pools.set(store, (m = new Map()));
  return m;
};
async function warmPool(store: JobsLakeStore, module: ModuleId, now = Date.now()): Promise<CanonicalOpportunity[]> {
  const hit = poolsOf(store).get(module);
  if (hit && now - hit.at < POOL_TTL_MS) return [...hit.byId.values()];
  const since = new Date(now - 7 * 86_400_000).toISOString();
  const list = await store.listOpportunities({ sinceIso: since, limit: 3000, module });
  poolsOf(store).set(module, { at: now, byId: new Map(list.map((o) => [o.id, o])) });
  return list;
}
function rememberInPool(store: JobsLakeStore, module: ModuleId, opps: CanonicalOpportunity[]) {
  const hit = poolsOf(store).get(module);
  if (hit) for (const o of opps) hit.byId.set(o.id, o);
}

async function warmCandidates(req: SearchRequest, allowed: Set<string> | null, strict = false): Promise<CanonicalOpportunity[]> {
  const pool = await warmPool(jobsLakeStore(), req.module ?? "jobs");
  return pool.filter((o) => {
    if (allowed && !o.sourceRecords.some((r) => allowed.has(r.sourceId))) return false;
    // Strict (an API-key search): the posting's own fields must come from an allowed source, not just a sighting.
    if (allowed && strict && !allowed.has((o.sourceRecords.find((r) => r.canonical) ?? o.sourceRecords[0])?.sourceId ?? "")) return false;
    return matchesRequest(o, req);
  });
}

/** Whether a listing answers the search's words and places: the same test for the warm pool and for live results. */
function matchesRequest(o: CanonicalOpportunity, req: SearchRequest): boolean {
  const proj = { title: o.title, description: o.description, tags: o.enrichment.tags, skills: o.skills, location: o.locations[0] ?? "", workMode: o.workplaceType, country: o.country };
  return matchesQuery(proj, req.query.text) && matchesLocations(proj, req.query.locations);
}

function applyFilters(opps: CanonicalOpportunity[], req: SearchRequest) {
  const f = req.filters ?? {};
  return opps.filter((o) => (f.freshnessDays == null || o.freshness.ageDays <= f.freshnessDays) && (!f.workplaceTypes?.length || f.workplaceTypes.includes(o.workplaceType)) && (!f.jobTypes?.length || (!!o.jobType && f.jobTypes.includes(o.jobType))));
}

/** Before the limit cuts the list: the person's own country first, when they named no place (`homeCountry`). */
const nearestFirst = (opps: CanonicalOpportunity[], req: SearchRequest) => (req.query.locations.length ? opps : homeFirst(opps, req.homeCountry));

/* ---------------------------------------------------------------- search */

export interface SearchOptions {
  trigger: SourceRun["trigger"];
  emit?: (e: SearchEvent) => void;
  signal?: AbortSignal;
  /**
   * A hard restriction on which sources may be asked and which warm-pool postings may be served (an
   * API-key search: only sources whose terms permit redistribution). Applied on top of `sourceIds`;
   * an empty list means no source at all, never "every source".
   */
  onlySources?: string[];
  /**
   * How long sources may be asked for. A search answers inside a request the host ends at 60 s: one that ran past it was
   * cut off with every job found and no answer (2026-12-21). Past this, no further source is asked and one still
   * answering is given up on, so the search ends with what it has. None (admin playground, coverage): as long as it takes.
   */
  budgetMs?: number;
  /**
   * Someone without an account (domain/growth/visitorFind.ts). Never asks a paid source, nor one on a key with a limited
   * quota: those answer from the search cache only, so visitors can't use up what members search with. "stored" asks no
   * outside source at all. The words aren't written to the run history.
   */
  visitor?: VisitorReach;
  /**
   * Nothing answers the search in full: answer with the closest listings instead, and say what was let go
   * (`response.closest`, domain/jobslake/closest.ts; owner, 2026-12-29). Says which listings the caller can show, so one
   * it would drop doesn't count as an answer. Costs no source call: only what this search and the stored listings hold.
   */
  closest?: (o: CanonicalOpportunity) => boolean;
}

/** A candidate's search: sources are asked for this long, then its writes and stored-listing read get this much more. */
export const SEARCH_BUDGET_MS = 38_000;
/** A module's search on behalf of a visitor: their reach, and the time limit that goes with it. Nothing for a member. */
export const visiting = (input: { visitor?: VisitorReach }): Pick<SearchOptions, "visitor" | "budgetMs"> => (input.visitor ? { visitor: input.visitor, budgetMs: SEARCH_BUDGET_MS } : {});
const SETTLE_MS = 8_000;
/** Too little time left for another source to be worth asking. */
const WORTH_ASKING_MS = 3_000;

/** `work`'s result, or undefined once `ms` is up; it then carries on after the answer is sent. */
async function within<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  if (!Number.isFinite(ms)) return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), Math.max(0, ms));
  });
  const first = await Promise.race([work.then((value) => ({ value })), late]);
  clearTimeout(timer);
  if (first !== "late") return first.value;
  afterResponse(() => work.then(() => undefined));
  return undefined;
}

/** How many listings a search without words shows (the latest stored ones). */
export const LATEST_LIMIT = 100;

/**
 * A search without words: the module's latest stored listings (its warm pool, newest first), within the request's own
 * filters, never a banned company's, a closed one's or one older than two weeks. Every live source is listed with how
 * many of the shown listings came from it.
 */
/** Hidden by moderation, by its own id or (Jobs) the job id a source record carries. */
export const hiddenOpp = (o: CanonicalOpportunity, hidden: Set<string> | undefined) => !!hidden?.size && (hidden.has(o.id) || o.sourceRecords.some((r) => hidden.has(r.legacyJobId)));

const CLOSEST_LIMIT = 60;
/** How long one more look through our own stores may take, and the whole of finding the closest. */
const CLOSEST_BUDGET_MS = 4_000;
const CLOSEST_WAIT_MS = 10_000;
type Banned = { domains: Set<string>; names: Set<string>; hidden?: Set<string> };

/** The closest listings for a search nothing answered, under every rule a search's own results are held to. */
async function closestListings(found: CanonicalOpportunity[], req: SearchRequest, banned: Banned, shows: (o: CanonicalOpportunity) => boolean): Promise<{ results: CanonicalOpportunity[]; closest?: Closest }> {
  const now = Date.now();
  const byId = new Map(found.map((o) => [o.id, o]));
  const fit = applyFilters([...byId.values()], req).filter((o) => validateOpportunity(o).length === 0 && !postingTooOld(o.freshness.postedAt, now) && !isBannedListing(o, banned) && !hiddenOpp(o, banned.hidden) && shows(o));
  const near = closestTo(fit, req.query.text, req.query.locations);
  if (!near) return { results: [] };
  const list = near.list.slice(0, CLOSEST_LIMIT * 2);
  const refs = list.map((o) => boardRef(o.canonicalApplyUrl) ?? o.sourceRecords.map((r) => boardRef(r.url)).find(Boolean) ?? null);
  const gone = await closedRefs(refs.filter((r): r is string => !!r)).catch(() => new Set<string>());
  const results = list.filter((_, i) => !refs[i] || !gone.has(refs[i]!)).slice(0, Math.min(req.limit, CLOSEST_LIMIT));
  return results.length ? { results, closest: near.closest } : { results };
}

async function latestListings(req: SearchRequest, dataset: ModuleId, sources: SourceRecord[], banned: { domains: Set<string>; names: Set<string>; hidden?: Set<string> }, requestId: string, emit: (e: SearchEvent) => void, shows?: (o: CanonicalOpportunity) => boolean): Promise<{ response: SearchResponse; plan: SearchPlan }> {
  // Streamed like any search: started (no source is asked) and completed, so a stream never ends without its answer.
  emit({ type: "search_started", requestId, plannedSources: [], searchMode: req.searchMode });
  const now = Date.now();
  // Gateway-collected listings reach this store from the jobs that collect them (warm.ts), for every module.
  const pool = await jobsLakeStore().listOpportunities({ module: dataset, limit: 2000 });
  let results = pool.filter((o) => validateOpportunity(o).length === 0 && !postingTooOld(o.freshness.postedAt, now) && !isBannedListing(o, banned) && !hiddenOpp(o, banned.hidden));
  const boardRefs = results.map((o) => boardRef(o.canonicalApplyUrl) ?? o.sourceRecords.map((r) => boardRef(r.url)).find(Boolean) ?? null);
  const gone = await closedRefs(boardRefs.filter((r): r is string => !!r)).catch(() => new Set<string>());
  if (gone.size) results = results.filter((_, i) => !boardRefs[i] || !gone.has(boardRefs[i]!));
  results = nearestFirst(applyFilters(results, req), req);
  // With a place, the latest there; none there, the latest elsewhere, and the answer says so.
  let closest: Closest | undefined;
  if (shows && req.query.locations.length) {
    const near = closestTo(results.filter(shows), "", req.query.locations);
    results = near?.list ?? [];
    closest = near?.closest;
  }
  results = results.slice(0, Math.min(req.limit, LATEST_LIMIT));
  const count = (id: string) => results.filter((o) => o.sourceRecords.some((r) => r.sourceId === id)).length;
  const live = sources.filter((s) => s.status === "active" || s.status === "degraded");
  const statuses: SourceSearchStatus[] = live.map((s) => ({ sourceId: s.id, sourceName: s.name, outcome: count(s.id) ? "ok" : "empty", retrieved: count(s.id), durationMs: 0, message: "Latest stored listings" }));
  const response: SearchResponse = {
    requestId,
    protocolVersion: PROTOCOL_VERSION,
    searchMode: req.searchMode,
    results,
    ...(closest ? { closest } : {}),
    sources: statuses,
    metadata: { retrieved: 0, normalized: 0, duplicates: 0, unique: results.length, sourcesPlanned: 0, sourcesSucceeded: statuses.length, sourcesFailed: 0, warm: results.length, live: 0 },
  };
  emit({ type: "search_completed", response });
  return { response, plan: { mode: req.searchMode, depth: "shallow", useWarmPool: true, waves: [], skipped: [] } };
}

export async function search(req: SearchRequest, opts: SearchOptions): Promise<{ response: SearchResponse; plan: SearchPlan }> {
  const store = jobsLakeStore();
  const flags = jobsLakeFlags();
  const requestId = newId("req");
  const askUntil = opts.budgetMs === undefined ? Infinity : Date.now() + opts.budgetMs;
  const emit = opts.emit ?? (() => undefined);
  const only = opts.onlySources ? new Set(opts.onlySources) : null;
  const dataset = req.module ?? "jobs";
  // A gateway-fed source's cached answers end when gateway listings are refreshed (warm.ts): the refresh stamp is part
  // of their cache key, so a search after a refresh asks again and sees the new entries.
  // The opening reads don't depend on each other, so they run together (2026-11-21: one after another they took 4.6 s on
  // a cold instance and about 1 s on a warm one before any source was asked).
  const [stamp, allSources, [health], bannedCos, hidden] = await Promise.all([
    gatewayRefreshStamp().catch(() => undefined),
    listSources(dataset),
    Promise.all([healthForPlanning(), loadPlatformKeys()]),
    // Companies a platform admin banned: their listings are left out of every module's results (owner, 2026-11-01).
    // A failed read leaves nothing out, and says so in the logs.
    bannedCompanies().catch((e: unknown) => {
      console.warn(`[jobslake] couldn't read banned companies: ${e instanceof Error ? e.message : e}`);
      return { domains: new Set<string>(), names: new Set<string>() };
    }),
    // Listings hidden, banned or deleted (Admin → Moderation, or reports past the threshold): never served (2026-11-03).
    hiddenListingIds(dataset).catch((e: unknown) => {
      console.warn(`[jobslake] couldn't read moderation: ${e instanceof Error ? e.message : e}`);
      return new Set<string>();
    }),
  ]);
  const sources = allSources.filter((s) => !only || only.has(s.id)).map((s) => (stamp && isGatewayFed(s) && stamp > (s.updatedAt ?? "") ? { ...s, updatedAt: stamp } : s));
  const requested = allowedIds(sources, req);
  const allowed = only ? (requested ?? sources.map((s) => s.id)).filter((id) => only.has(id)) : requested;
  const banned = { ...bannedCos, hidden };
  // No words (owner, 2026-11-01: "just show top 100 entries if no search term is entered"): the module's latest stored
  // listings, newest first. Nothing is fetched and nothing guessed; the place filter and every exclusion still apply.
  if (!req.query.text?.trim() && !req.query.titles?.length) return latestListings(req, dataset, sources, banned, requestId, emit, opts.closest);
  // Restricted: the planner only ever sees the allowed sources, so an empty list plans nothing.
  const plannable = await Promise.all(sources.filter((s) => (!only || allowed!.includes(s.id)) && !(opts.visitor && s.paid)).map(async (s) => ({ id: s.id, name: s.name, status: s.status, available: await isAvailable(s), geography: s.geography, paid: s.paid, jobTypes: s.jobTypes })));
  const plan = planSearch({ ...req, sourceIds: allowed }, plannable, health);
  const byId = new Map(sources.map((s) => [s.id, s]));
  const planned = plan.waves.flat();
  emit({ type: "search_started", requestId, plannedSources: planned.map((p) => ({ id: p.id, name: p.name })), searchMode: req.searchMode });

  const observations: Observation[] = [];
  const statuses: SourceSearchStatus[] = [];
  const runs: SourceRun[] = [];
  const jobsBySource = new Map<string, Job[]>();
  let retrieved = 0;

  // Smart search: the request's own words plus up to three broader phrasings of them, each asked of
  // every planned source at once; a source's answers are merged and deduplicated.
  const phrasings = [req.query.text, ...(req.query.variants ?? [])].filter((q, i, all) => q.trim() && all.findIndex((x) => searchKey({ query: x, locations: [] }) === searchKey({ query: q, locations: [] })) === i).slice(0, 4);
  const criteriaFor = (q: string) => ({ query: q, locations: req.query.locations });
  // Therapists' words can say why someone is looking (health data): its run history keeps no query text.
  const runSearch = req.module === "therapists" || opts.visitor ? undefined : { query: req.query.text.slice(0, 120), places: req.query.locations.slice(0, 5).map((l) => l.slice(0, 60)), phrasings: phrasings.length };

  // The search cache: a recent answer from the same source to the same search (however worded) is
  // reused instead of asking again; a source that fails now falls back to its last answer, labelled.
  // A failed cache read just means every source is asked.
  const cacheOn = flags.jobsLakeCacheEnabled;
  const noCache: CacheLookup = { fresh: new Map(), fallback: new Map() };
  const caches = new Map<string, CacheLookup>(
    await Promise.all(phrasings.map(async (q) => [q, (cacheOn ? await bookkeeping("read the search cache", () => lookupAnswers(planned.map((p) => byId.get(p.id)!).filter(isCacheable), plan.depth, criteriaFor(q), Date.now(), dataset)) : undefined) ?? noCache] as const)),
  );
  const toCache: CachedAnswer[] = [];
  let fromCache = 0;
  // Sources that actually answered now (not a reused answer): only their postings are new to store.
  const asked = new Set<string>();

  interface Attempt {
    jobs: Job[];
    warnings: string[];
    /** The source was actually asked (not a fresh cache hit). */
    called: boolean;
    error?: ReturnType<typeof classify>;
    cachedAt?: string;
    cacheUse?: "fresh" | "fallback";
    /** Asked only for what's new since its earlier answer (from this time), and merged with it. */
    since?: string;
  }

  // A paid source is asked once, with every phrasing as a title, for no more than its remaining credits.
  const paidLimit = new Map<string, number>();
  const connectorCriteria = (src: SourceRecord, q: string) => (src.paid ? { ...criteriaFor(q), titles: phrasings.filter((x) => x !== q), maxResults: paidLimit.get(src.id) } : criteriaFor(q));

  // Every source's jobs name their country in the place, cached ones included (domain/jobslake/country.ts).
  const attempt = async (src: SourceRecord, q: string): Promise<Attempt> => {
    const a = await attemptRaw(src, q);
    return { ...a, jobs: placeWithCountry(a.jobs, src.geography) };
  };
  // Listings of our own (WonderWorks', the gateway's) cost no one's quota and are always read.
  const keptAnswersOnly = (src: SourceRecord) => !!opts.visitor && isCacheable(src) && !isGatewayFed(src) && (opts.visitor === "stored" || !!src.secretRef);
  const attemptRaw = async (src: SourceRecord, q: string): Promise<Attempt> => {
    const c = caches.get(q) ?? noCache;
    const hit = req.cache === "refresh" ? undefined : c.fresh.get(src.id);
    if (hit) return { jobs: hit.jobs.slice(0, src.limits.maxResults), warnings: [], called: false, cachedAt: hit.fetchedAt, cacheUse: "fresh" };
    if (keptAnswersOnly(src)) {
      const kept = c.fallback.get(src.id);
      return kept ? { jobs: kept.jobs.slice(0, src.limits.maxResults), warnings: [], called: false, cachedAt: kept.fetchedAt, cacheUse: "fresh" } : { jobs: [], warnings: [], called: false };
    }
    const fetchedAt = new Date().toISOString();
    // An earlier answer that's no longer fresh: a source that filters by date is asked only for what's new since then.
    const earlier = req.cache === "refresh" || !asksSince(src) ? undefined : c.fallback.get(src.id);
    try {
      const r = await withTimeout(runConnector(src, { ...connectorCriteria(src, q), ...(earlier ? { since: earlier.fetchedAt } : {}) }, plan.depth), Math.min(src.limits.timeoutMs, BUDGET[plan.depth], Math.max(1_000, askUntil - Date.now())));
      const jobs = earlier ? mergeDelta(r.jobs, earlier.jobs, src.limits.maxResults) : r.jobs.slice(0, src.limits.maxResults);
      if (cacheOn && isCacheable(src)) toCache.push(answerFor(src, plan.depth, criteriaFor(q), { jobs, warnings: r.warnings }, fetchedAt));
      return { jobs, warnings: r.warnings, called: true, ...(earlier ? { since: earlier.fetchedAt } : {}) };
    } catch (e) {
      const error = classify(e);
      const prior = error.outcome === "needs_setup" ? undefined : c.fallback.get(src.id);
      return prior ? { jobs: prior.jobs.slice(0, src.limits.maxResults), warnings: [], called: true, error, cachedAt: prior.fetchedAt, cacheUse: "fallback" } : { jobs: [], warnings: [], called: true, error };
    }
  };

  // Results as they arrive: after each source, the merged opportunities not sent yet (by any of their records),
  // within the request's own filters and limit. The final response still decides what the search found.
  const previewed = new Set<string>();
  let previewCount = 0;
  const preview = () => {
    if (!opts.emit || previewCount >= req.limit) return;
    const now = Date.now();
    const fresh = applyFilters(canonicalize(observations).opportunities.filter((o) => validateOpportunity(o).length === 0 && !postingTooOld(o.freshness.postedAt, now) && !isBannedListing(o, banned)), req).filter((o) => !o.sourceRecords.some((r) => previewed.has(r.legacyJobId)));
    const batch = fresh.slice(0, req.limit - previewCount);
    if (!batch.length) return;
    for (const o of batch) for (const r of o.sourceRecords) previewed.add(r.legacyJobId);
    previewCount += batch.length;
    emit({ type: "results_preview", results: batch });
  };

  const runOne = async (sourceId: string) => {
    const src = byId.get(sourceId)!;
    emit({ type: "source_started", sourceId, sourceName: src.name });
    const started = Date.now();
    const startedAt = new Date(started).toISOString();
    const results = await Promise.all((src.paid || src.onePhrasing ? phrasings.slice(0, 1) : phrasings).map((q) => attempt(src, q)));
    const durationMs = Date.now() - started;
    const seen = new Set<string>();
    const jobs: Job[] = [];
    for (const r of results) for (const j of r.jobs) if (!seen.has(j.id) && seen.add(j.id)) jobs.push(j);

    // A run records real calls only: fresh cache hits never asked the source, so they leave its health alone.
    const called = results.filter((r) => r.called);
    if (called.some((r) => !r.error)) asked.add(sourceId);
    const answered = called.filter((r) => !r.error);
    const failed = called.filter((r) => r.error);
    if (called.length) {
      const liveJobs = answered.flatMap((r) => r.jobs);
      const err = !answered.length ? failed[0].error! : undefined;
      runs.push({ id: newId("run"), sourceId, trigger: opts.trigger, requestId, startedAt, durationMs, outcome: err ? err.outcome : liveJobs.length ? "ok" : "empty", retrieved: err ? 0 : liveJobs.length, valid: liveJobs.filter(basicValid).length, duplicates: 0, errorCode: err?.code, message: err?.message, search: runSearch });
    }

    let status: SourceSearchStatus;
    const cached = results.filter((r) => r.cacheUse);
    const oldest = cached.map((r) => r.cachedAt!).sort()[0];
    if (!called.length && !cached.length) {
      status = { sourceId, sourceName: src.name, outcome: "skipped", retrieved: 0, durationMs, message: "Searched once you sign in" };
    } else if (!jobs.length && !answered.length && !cached.length) {
      const err = failed[0].error!;
      status = { sourceId, sourceName: src.name, outcome: err.outcome, retrieved: 0, durationMs, message: err.message };
    } else {
      jobsBySource.set(sourceId, jobs);
      for (const job of jobs) observations.push({ source: src, job });
      retrieved += jobs.length;
      if (cached.length) fromCache++;
      emit({ type: "jobs_retrieved", sourceId, count: jobs.length, totalRetrieved: retrieved });
      preview();
      // "fallback": the source didn't answer at all now; "fresh": every phrasing was a recent answer reused.
      const cacheUse = !answered.length && cached.some((r) => r.cacheUse === "fallback") ? "fallback" : cached.length === results.length && cached.every((r) => r.cacheUse === "fresh") ? "fresh" : undefined;
      const age = oldest ? ageLabel(oldest, Date.now()) : "";
      const warnings = results.flatMap((r) => r.warnings);
      const notes = [
        cacheUse === "fresh" ? `Reused its answer to the same search from ${age} ago` : "",
        cacheUse === "fallback" ? `${failed[0].error!.message} — showing its answer to the same search from ${age} ago` : "",
        !cacheUse && cached.length ? `${cached.length} of ${results.length} phrasings reused from ${age} ago` : "",
        !cacheUse && failed.length ? `${failed.length} of ${results.length} phrasings failed: ${failed[0].error!.message}` : "",
        ...results.filter((r) => r.since && !r.error).slice(0, 1).map((r) => `Asked only for jobs new since its answer ${ageLabel(r.since!, Date.now())} ago`),
        warnings.length ? `${warnings.length} board(s) failed: ${warnings.slice(0, 2).join("; ")}` : "",
      ].filter(Boolean);
      status = { sourceId, sourceName: src.name, outcome: jobs.length ? "ok" : "empty", retrieved: jobs.length, durationMs, message: notes.length ? notes.join(" · ") : undefined, ...(cacheUse ? { cachedAt: oldest, cacheUse } : {}) };
    }
    statuses.push(status);
    emit({ type: "source_completed", status });
  };

  const outOfTime = () => askUntil - Date.now() < WORTH_ASKING_MS;
  const notAsked = (list: readonly { id: string; name: string }[]) => {
    for (const p of list) {
      const status: SourceSearchStatus = { sourceId: p.id, sourceName: p.name, outcome: "skipped", retrieved: 0, durationMs: 0, message: "Not asked — the other sources took all the time this search has" };
      statuses.push(status);
      emit({ type: "source_completed", status });
    }
  };
  for (let w = 0; w < plan.waves.length; w++) {
    if (opts.signal?.aborted) break;
    if (outOfTime()) {
      notAsked(plan.waves.slice(w).flat());
      break;
    }
    let wave = plan.waves[w];
    // A paid wave tops up a thin search only, within each source's monthly credits. An unreadable budget fails closed.
    if (wave.every((p) => p.paid)) {
      // Only jobs whose title is what the candidate searched for count — not ones a broad phrasing
      // ("identity") swept in, like a "Brand Identity" designer.
      const found = canonicalize(observations).opportunities.filter((o) => titleMatches(o.title, req.query.text)).length;
      const skip = (p: (typeof wave)[number], message: string) => {
        const status: SourceSearchStatus = { sourceId: p.id, sourceName: p.name, outcome: "skipped", retrieved: 0, durationMs: 0, message, paid: true };
        statuses.push(status);
        emit({ type: "source_completed", status });
      };
      if (found >= topUpBelow()) {
        for (const p of wave) skip(p, `Not needed — free sources found ${found} matching jobs`);
        break;
      }
      const runnable: typeof wave = [];
      for (const p of wave) {
        const b = await bookkeeping("read a paid source's credit budget", () => creditsLeft(p.id));
        if (!b) skip(p, "Not asked — couldn't check its monthly credit budget");
        else if (b.left <= 0) skip(p, `Not asked — monthly credit limit reached (${b.used} of ${b.budget} used)`);
        else {
          paidLimit.set(p.id, b.left);
          runnable.push(p);
        }
      }
      wave = runnable;
    }
    // Bounded parallelism within a wave.
    for (let i = 0; i < wave.length; i += 4) {
      if (i > 0 && outOfTime()) {
        notAsked(wave.slice(i));
        break;
      }
      await Promise.all(wave.slice(i, i + 4).map((p) => runOne(p.id)));
    }
    const soFar = canonicalize(observations);
    emit({ type: "dedupe_progress", unique: soFar.opportunities.length, duplicates: soFar.duplicates });
    // Stop widening when there's already plenty — except in maximum coverage, which always goes wide.
    // A paid wave still gets its own check: many loose results don't mean many matching ones.
    if (req.searchMode !== "maximum_coverage" && w < plan.waves.length - 1 && soFar.opportunities.length >= req.limit * 2) {
      const paidAt = plan.waves.findIndex((wv, i) => i > w && wv.every((p) => p.paid));
      for (const p of plan.waves.slice(w + 1).flat().filter((p) => !p.paid)) statuses.push({ sourceId: p.id, sourceName: p.name, outcome: "skipped", retrieved: 0, durationMs: 0, message: `Enough results after wave ${w + 1}` });
      if (paidAt < 0) break;
      w = paidAt - 1;
    }
  }

  // Report sources in plan order, not in whatever order they happened to finish.
  const order = new Map(planned.map((p, i) => [p.id, i]));
  statuses.sort((a, b) => (order.get(a.sourceId) ?? 0) - (order.get(b.sourceId) ?? 0));
  const canon = canonicalize(observations);
  const valid = canon.opportunities.filter((o) => validateOpportunity(o).length === 0);
  // Every module's live results answer the search's words, as the warm pool's do (2026-11-02: "flute" showed Freelancer.com's
  // graphic designers, because its directory returns people whatever the words). Jobs' sources already run this test on
  // each posting (providers.ts::finish); other modules' own fetchers (Freelancer.com, Devpost, Himalayas …) trusted the
  // source's ranking. A listing that doesn't answer is still stored for the warm pool below.
  const answering = dataset === "jobs" ? valid : valid.filter((o) => matchesRequest(o, req));
  // Duplicates per source = its records that another, stronger source's record represents.
  for (const run of runs) run.duplicates = canon.opportunities.reduce((n, o) => n + o.sourceRecords.filter((r) => r.sourceId === run.sourceId && !r.canonical).length, 0);
  // Run history and the warm pool are bookkeeping around live results the sources already returned:
  // a failed write is logged for operators, never turned into a failed search for the candidate.
  // Only what a source returned just now is written: a posting served from the search cache was stored when it was
  // fetched, and storing it again on every search cost 1.3 to 1.5 s for nothing new (2026-11-21).
  // This search asked sources: the next one on this instance plans on their health as it now is.
  // Our own listings are read on every search (isCacheable), so a healthy read of them changes no plan.
  if (runs.some((r) => isCacheable(byId.get(r.sourceId)!) || (r.outcome !== "ok" && r.outcome !== "empty"))) plannedHealth = null;
  const fresh = valid.filter((o) => o.sourceRecords.some((r) => asked.has(r.sourceId)));
  // These writes and the warm pool read don't depend on each other, so they run together.
  // Each gets what's left of the search's time: a slow write finishes after the answer, never instead of it.
  const settleBy = askUntil + SETTLE_MS;
  const inTime = <T,>(work: Promise<T> | undefined) => (work ? within(work, settleBy - Date.now()) : undefined);
  const [, , , , warm] = await Promise.all([
    inTime(bookkeeping("record runs", () => store.recordRuns(runs))),
    inTime(cacheOn ? bookkeeping("write the search cache", () => saveAnswers(toCache, dataset)) : undefined),
    // Company directory: each employer's or organiser's reported domain, for logos and company details. One directory
    // for every module (wonderworks/brand/CompanyLogo), so an event's organiser or a seller gets its logo too (owner,
    // 2026-11-06); listings themselves stay in each module's own dataset.
    inTime(fresh.length ? bookkeeping("record companies", () => recordCompanies(fresh)) : undefined),
    inTime(flags.jobsLakeWarmPoolEnabled && fresh.length ? bookkeeping("update the warm pool", () => store.upsertOpportunities(fresh, dataset)) : undefined),
    inTime(flags.jobsLakeWarmPoolEnabled && plan.useWarmPool ? bookkeeping("read the warm pool", () => warmCandidates(req, allowed ? new Set(allowed) : null, !!only)) : undefined),
  ]);
  if (flags.jobsLakeWarmPoolEnabled) rememberInPool(store, dataset, fresh);
  // Old cached answers are dropped after the answer is sent: the search never waits on that delete.
  const prune = cacheOn ? pruneAnswersIfDue() : null;
  if (prune) afterResponse(prune);
  // Logos of organisations the directory hasn't got yet, warmed after the answer is sent: the search never waits on it.
  if (valid.length) afterResponse(() => prewarmLogos(valid).then(() => undefined));

  let results = answering;
  let warmCount = 0;
  if (flags.jobsLakeWarmPoolEnabled && plan.useWarmPool) {
    const merged = mergeWithWarm(answering, warm ?? []);
    results = merged.results;
    warmCount = merged.warm;
  }
  // Postings found closed where they actually live (a board ad whose employer page says "not found"):
  // recorded once in the shared job_origins catalogue, left out of every search after that.
  const boardRefs = results.map((o) => boardRef(o.canonicalApplyUrl) ?? o.sourceRecords.map((r) => boardRef(r.url)).find(Boolean) ?? null);
  const gone = (await within(bookkeeping("read closed postings", () => closedRefs(boardRefs.filter((r): r is string => !!r))), Math.max(1_500, settleBy - Date.now()))) ?? new Set<string>();
  if (gone.size) {
    const before = results.length;
    results = results.filter((_, i) => !boardRefs[i] || !gone.has(boardRefs[i]!));
    console.info(`[jobslake] left out ${before - results.length} posting(s) found closed`);
  }
  // A banned company's listings are never served.
  results = results.filter((o) => !isBannedListing(o, banned) && !hiddenOpp(o, hidden));
  // Only postings from the last two weeks are served; older ones are counted as too old, never shown.
  const beforeAge = results.length;
  const searchedAt = Date.now();
  results = results.filter((o) => !postingTooOld(o.freshness.postedAt, searchedAt));
  const tooOld = beforeAge - results.length;
  results = nearestFirst(applyFilters(results, req), req).slice(0, req.limit);
  let closest: Closest | undefined;
  if (opts.closest && !results.some(opts.closest)) {
    const stored = async () => (flags.jobsLakeWarmPoolEnabled && plan.useWarmPool ? (await warmPool(store, dataset)).filter((o) => !allowed || o.sourceRecords.some((r) => allowed.includes(r.sourceId))) : []);
    // The sources were asked for these words in this place, so what they hold elsewhere never got here: our own stores and
    // kept answers are read again without the place, then for the words one at a time. No outside source is asked.
    const again = async (text: string) => (await search({ ...req, query: { ...req.query, text, titles: undefined, variants: undefined, locations: [] }, cache: "use" }, { trigger: opts.trigger, onlySources: opts.onlySources, visitor: "stored", budgetMs: CLOSEST_BUDGET_MS })).response.results;
    const nearest = async () => {
      const found = [...valid, ...(await stored()), ...(req.query.locations.length ? await again(req.query.text) : [])];
      const first = await closestListings(found, req, banned, opts.closest!);
      const apart = first.closest === "place" ? [] : wordsApart(req.query.text);
      return apart.length ? closestListings([...found, ...(await Promise.all(apart.map(again))).flat()], req, banned, opts.closest!) : first;
    };
    const near = await within(bookkeeping("find the closest listings", nearest), Math.max(1_500, Math.min(CLOSEST_WAIT_MS, settleBy - Date.now())));
    if (near?.closest) ({ results, closest } = near);
  } else if (opts.closest && !results.some((o) => reallyIn(o, req.query.locations))) closest = "place";

  const response: SearchResponse = {
    requestId,
    protocolVersion: PROTOCOL_VERSION,
    searchMode: req.searchMode,
    results,
    ...(closest ? { closest } : {}),
    sources: statuses,
    metadata: {
      retrieved,
      normalized: canon.normalized,
      duplicates: canon.duplicates,
      unique: canon.opportunities.length,
      sourcesPlanned: planned.length,
      // A source standing in with an earlier answer didn't answer this time: it counts as failed.
      sourcesSucceeded: statuses.filter((s) => (s.outcome === "ok" || s.outcome === "empty") && s.cacheUse !== "fallback").length,
      sourcesFailed: statuses.filter((s) => s.outcome === "timeout" || s.outcome === "unavailable" || s.outcome === "needs_setup" || s.cacheUse === "fallback").length,
      warm: warmCount,
      ...(tooOld ? { tooOld } : {}),
      live: valid.length,
      cached: fromCache,
      phrasings,
    },
  };
  emit({ type: "search_completed", response });
  return { response, plan };
}

/* ------------------------------------------------------------------ test */

/** How the admin gets a gateway-fed source going: one press on Sources → Import (owner, 2026-11-02: one import page). */
const SETUP_HOW = "Import now";
/** A built-in source that only reads what the data gateway collected (`liveRead`, or its description says so): OSM, Houzz… */
export const gatewayFed = (src: SourceRecord) => src.builtin === true && (src.liveRead === true || /data gateway/i.test(src.description));

/** Share of a test's records that must pass the protocol validator for the source to pass. */
export const MIN_VALID_SHARE = 0.9;

/**
 * Admin Test (spec §26 step 3): a real fetch through the source's connector, validated against the
 * protocol. Only checks that actually ran are reported — nothing is ticked for show.
 */
/**
 * The word a source's Test tries when a search with no words fails or finds nothing (owner, 2026-11-05: Jooble's Test
 * "responded 400": keyword APIs refuse an empty search). A source that shows what the gateway collected has none.
 */
export const TEST_QUERY: Record<ModuleId, string> = {
  jobs: "engineer",
  internships: "intern",
  teaching: "teacher",
  scholarships: "scholarship",
  events: "conference",
  services: "plumber",
  therapists: "therapist",
  marketplace: "bag",
  cofounders: "startup",
};
export function testQuery(src: SourceRecord): string {
  if (gatewayFed(src) || gatewayModuleForSource(src.id)) return "";
  return TEST_QUERY[sourceModule(src) as ModuleId] ?? "";
}

/** Runs work after the response is sent (Next's `after`); outside a request (tests, scripts) it does nothing. */
function afterResponse(work: () => Promise<void>) {
  try {
    after(() => work().catch((e: unknown) => console.warn(`[jobslake] background work failed: ${e instanceof Error ? e.message : "unknown"}`)));
  } catch {
    // Not inside a request: skip it; the logo is still found when a card asks for it.
  }
}

export async function testSource(src: SourceRecord, actor: string): Promise<TestReport> {
  const started = Date.now();
  const checks: TestReport["checks"] = [];
  const store = jobsLakeStore();
  let report: TestReport;
  const notLoadedYet = async (waiting: string): Promise<TestReport> => {
    await audit(actor, "source.test_waiting", src.id, {});
    return { at: new Date().toISOString(), ok: false, waiting, durationMs: Date.now() - started, checks: checks.filter((c) => c.ok), discovered: 0, valid: 0, duplicates: 0, sampleTitles: [] };
  };
  try {
    const word = testQuery(src);
    const run = (query: string) => withTimeout(runConnector(src, { query, locations: [] }, "normal"), Math.max(src.limits.timeoutMs, 15_000));
    // No words first, as before; a keyword API that refuses that or finds nothing gets one more try with its module's word.
    let r: Awaited<ReturnType<typeof run>>;
    try {
      r = await run("");
      if (word && !r.jobs.length && !(r.mapping?.totalItems ?? 0)) r = await run(word);
    } catch (e) {
      // Only a refusal of the empty search itself (400/422) is retried; any other error is the source's real answer.
      if (!word || e instanceof NeedsSetupError || !/\b(400|422)\b/.test(e instanceof Error ? e.message : "")) throw e;
      try {
        r = await run(word);
      } catch {
        throw e;
      }
    }
    checks.push({ label: "Connection", ok: true, detail: `Responded in ${((Date.now() - started) / 1000).toFixed(1)}s` });
    if (src.secretRef) checks.push({ label: "Authentication", ok: true, detail: "Credential accepted" });
    if (!r.jobs.length && !(r.mapping?.totalItems ?? 0)) {
      // Nothing came back: one plain reason, not a list of checks that all follow from it.
      const load = await loadState(src);
      const waiting = waitingText(load);
      // Not loaded yet is not a fault: no failed check, no run in its health, and the page asks the admin to wait.
      if (waiting) return await notLoadedYet(waiting);
      const gw = gatewayModuleForSource(src.id);
      const label = MODULES.find((m) => m.id === (gw ?? sourceModule(src)))?.label ?? "this module";
      const why =
        load?.state === "failed" ? `Its last collection failed: ${load.reason}.`
        : load?.state === "loaded" ? "Its collection ran, but nothing it brought in can be shown."
        : gw ? `The gateway holds no ${label} listings yet. On Sources → Import, press ${SETUP_HOW}, then test again.`
        : gatewayFed(src) ? `${src.name} shows what the data gateway collected from ${src.provider}, and nothing has been collected yet. On Sources → Import, press ${SETUP_HOW}, then test again once they've collected.`
        : word ? `The source returned nothing for an empty search or a search for "${word}".` : "The source returned nothing for an empty search.";
      checks.push({ label: "Listings found", ok: false, detail: why });
      report = { at: new Date().toISOString(), ok: false, durationMs: Date.now() - started, checks, discovered: 0, valid: 0, duplicates: 0, sampleTitles: [] };
      await store.recordRuns([{ id: newId("run"), sourceId: src.id, trigger: "test", startedAt: new Date(started).toISOString(), durationMs: report.durationMs, outcome: "empty", retrieved: 0, valid: 0, duplicates: 0 }]);
      await audit(actor, "source.test_failed", src.id, { discovered: 0, valid: 0, error: "no listings" });
      return report;
    }
    if (r.mapping) {
      const { validateMapping } = await import("@/domain/jobslake/mapping");
      const cfg = src.config.kind === "json_api" ? src.config.api.mapping : src.config.kind === "mcp" ? src.config.mcp.mapping : undefined;
      if (cfg) for (const c of validateMapping(cfg, r.mapping).checks) checks.push(c);
    }
    checks.push({ label: "Jobs returned", ok: r.jobs.length > 0, detail: `${r.jobs.length} jobs` });
    const canon = canonicalize(r.jobs.map((job) => ({ source: src, job })));
    const invalid = canon.opportunities.map((o) => ({ o, issues: validateOpportunity(o) })).filter((x) => x.issues.length);
    const validCount = canon.opportunities.length - invalid.length;
    // Records that fail validation are never served — search drops them — so a few don't block a
    // source (spec §26: "1,842 discovered, 1,799 valid"). A source whose records mostly fail does.
    const reasons = [...new Set(invalid.flatMap((x) => x.issues.map((i) => `${i.field} ${i.problem}`)))].slice(0, 3).join("; ");
    const validShare = canon.opportunities.length ? validCount / canon.opportunities.length : 0;
    checks.push({ label: "Protocol v1 validation", ok: validCount > 0 && validShare >= MIN_VALID_SHARE, detail: invalid.length ? `${validCount} of ${canon.opportunities.length} valid; ${invalid.length} left out (${reasons})${validShare >= MIN_VALID_SHARE ? "" : ` — at least ${MIN_VALID_SHARE * 100}% must be valid`}` : `${validCount} of ${canon.opportunities.length} valid` });
    const urlOk = canon.opportunities.filter((o) => o.quality.validApplyUrl).length;
    checks.push({ label: "Apply URLs", ok: urlOk > 0 && urlOk / canon.opportunities.length >= MIN_VALID_SHARE, detail: `${urlOk} of ${canon.opportunities.length} valid` });
    // Potential duplicates: postings the warm pool already holds from another source.
    const pool = await store.listOpportunities({ limit: 5000, module: sourceModule(src) });
    const poolUrls = new Set(pool.filter((o) => !o.sourceRecords.some((x) => x.sourceId === src.id)).map((o) => normalizeUrl(o.canonicalApplyUrl)));
    const dupes = canon.opportunities.filter((o) => poolUrls.has(normalizeUrl(o.canonicalApplyUrl))).length + canon.duplicates;
    if (r.warnings.length) checks.push({ label: "Partial failures", ok: false, detail: r.warnings.slice(0, 3).join("; ") });
    const ok = checks.every((c) => c.ok);
    report = { at: new Date().toISOString(), ok, durationMs: Date.now() - started, checks, discovered: r.jobs.length, valid: validCount, duplicates: dupes, sampleTitles: canon.opportunities.slice(0, 5).map((o) => `${o.title} · ${o.employer.name}`) };
    await store.recordRuns([{ id: newId("run"), sourceId: src.id, trigger: "test", startedAt: new Date(started).toISOString(), durationMs: report.durationMs, outcome: r.jobs.length ? "ok" : "empty", retrieved: r.jobs.length, valid: validCount, duplicates: dupes }]);
  } catch (e) {
    // A module that says "not being collected" itself (Services) is the same case as an empty answer.
    const waiting = e instanceof NeedsSetupError ? waitingText(await loadState(src)) : null;
    if (waiting) return await notLoadedYet(waiting);
    const c = classify(e);
    checks.push({ label: c.outcome === "needs_setup" ? "Authentication" : "Connection", ok: false, detail: c.message });
    report = { at: new Date().toISOString(), ok: false, durationMs: Date.now() - started, checks, discovered: 0, valid: 0, duplicates: 0, sampleTitles: [], error: c.message };
    await store.recordRuns([{ id: newId("run"), sourceId: src.id, trigger: "test", startedAt: new Date(started).toISOString(), durationMs: report.durationMs, outcome: c.outcome, retrieved: 0, valid: 0, duplicates: 0, errorCode: c.code, message: c.message }]);
  }
  await audit(actor, report.ok ? "source.test_passed" : "source.test_failed", src.id, { discovered: report.discovered, valid: report.valid, error: report.error });
  return report;
}

/* --------------------------------------------------------------- refresh */

/** Re-read one opportunity from its canonical source (POST /opportunities/:id/refresh). */
export async function refreshOpportunity(opp: CanonicalOpportunity, module: ModuleId = "jobs"): Promise<{ status: "updated" | "gone" | "unavailable"; opportunity: CanonicalOpportunity; message?: string }> {
  const canonical = opp.sourceRecords.find((r) => r.canonical) ?? opp.sourceRecords[0];
  const src = (await listSources(module)).find((s) => s.id === canonical.sourceId);
  if (!src) return { status: "unavailable", opportunity: opp, message: "Its source is no longer registered" };
  try {
    const r = await withTimeout(runConnector(src, { query: opp.title, locations: [] }, "shallow"), src.limits.timeoutMs);
    const again = r.jobs.find((j) => j.id === canonical.legacyJobId);
    if (!again) return { status: "gone", opportunity: opp, message: `No longer listed on ${src.name}` };
    const fresh = canonicalize([{ source: src, job: again }]).opportunities[0];
    const merged: CanonicalOpportunity = { ...fresh, id: opp.id, sourceRecords: [...fresh.sourceRecords, ...opp.sourceRecords.filter((x) => x.sourceId !== src.id).map((x) => ({ ...x, canonical: false }))] };
    await jobsLakeStore().upsertOpportunities([merged], module);
    return { status: "updated", opportunity: merged };
  } catch (e) {
    return { status: "unavailable", opportunity: opp, message: classify(e).message };
  }
}
