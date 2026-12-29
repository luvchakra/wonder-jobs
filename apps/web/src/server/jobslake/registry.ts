/**
 * The WorksLake source registry (spec §48): built-in sources (today's WonderWorks fetchers, with the
 * combined "careers" source split into its Greenhouse / Lever / Ashby platforms), the partnership
 * catalogue, and admin-added sources. Also resolves each source to the connector that fetches it.
 *
 * A source is only ever Active because a real connection was validated — partnership portals stay
 * "Do not use" until the partner's endpoint and credential pass a test AND an admin confirms a signed
 * agreement permits the use; scrapers without established permission are DO_NOT_USE (spec §46–47).
 */
import type { Job } from "@/domain/jobs/types";
import { JOB_SOURCES } from "@/domain/jobs/sources";
import { PROTOCOL_VERSION, type SourceStatus } from "@/domain/jobslake/protocol";
import { PARTNER_PRESETS, PARTNER_STATUS_REASON } from "@/domain/jobslake/partners";
import type { Depth } from "@/domain/jobslake/planner";
import { CAREER_BOARDS, WORKDAY_BOARDS, finish, JAZZHR_COMPANIES, placesToSearch, SMARTRECRUITERS_COMPANIES, SOURCE_FETCHERS, type SearchCriteria } from "@/server/jobs/providers";
import { fetchAtsBoard, fetchAtsBoards, type AtsBoard } from "./ats";
import { fetchFeed, fetchJsonApi, fetchMcp, fetchPartner, fetchStructured, type CustomFetchResult } from "./custom";
import { readCredential } from "./credentials";
import { fixtureJobs, fixtureJobsOn } from "./e2eFixture";
import { jobsLakeStore, sourceModule } from "./store";
import type { ModuleId } from "@/modules/registry";
import { INTERNSHIP_SOURCES, internshipSourceAvailable, runInternshipSource } from "@/server/internships/sources";
import { runTeachingSource, TEACHING_SOURCES, teachingSourceAvailable } from "@/server/teaching/sources";
import { runServicesSource, SERVICES_SOURCES, servicesSourceAvailable } from "@/server/services/sources";
import { EVENTS_SOURCES, eventsSourceAvailable, runEventsSource } from "@/server/events/sources";
import { runTherapistsSource, THERAPISTS_SOURCES, therapistsSourceAvailable } from "@/server/therapists/sources";
import { COFOUNDERS_SOURCES, cofoundersSourceAvailable, runCofoundersSource } from "@/server/cofounders/sources";
import { MARKETPLACE_SOURCES, marketplaceSourceAvailable, runMarketplaceSource } from "@/server/marketplace/sources";
import { runScholarshipSource, SCHOLARSHIP_SOURCES, scholarshipSourceAvailable } from "@/server/scholarships/sources";
import { DEFAULT_LIMITS, type SourceRecord } from "./types";
import { GATEWAY_SOURCES, gatewayModuleForSource } from "./gatewaySources";
import { MODULE_IDS } from "@/wonderworks/manifest";
import { loadPlatformKeys } from "./platformKeys";

const EPOCH = "2026-09-24T00:00:00.000Z";
const ATS_CAPS = ["Search", "Job details", "Freshness", "Employer identity", "Apply URL"];
const FEED_CAPS = ["Search", "Freshness", "Apply URL"];

function builtin(p: Pick<SourceRecord, "id" | "name" | "provider" | "category" | "accessStrategy" | "geography" | "description" | "capabilities"> & Partial<SourceRecord>): SourceRecord {
  return { protocolVersion: PROTOCOL_VERSION, status: "active", roleFamilies: [], config: { kind: "builtin" }, limits: DEFAULT_LIMITS, builtin: true, createdAt: EPOCH, updatedAt: EPOCH, module: "jobs", ...p };
}

const boardsOf = (ats: "greenhouse" | "lever" | "ashby"): AtsBoard[] => CAREER_BOARDS.filter((b) => b.ats === ats).map((b) => ({ platform: b.ats, slug: b.slug, company: b.company, domain: b.domain }));
const companies = (ats: "greenhouse" | "lever" | "ashby") => boardsOf(ats).map((b) => b.company).join(", ");
const workdayBoards = (): AtsBoard[] => WORKDAY_BOARDS.map((b) => ({ platform: "workday", slug: b.slug, company: b.company, domain: b.domain }));
const JSEARCH_TERMS = "terms pending: JSearch collects Google for Jobs listings; neither Google nor the boards have agreed; confirm JSearch/RapidAPI terms on storing and showing results";
const legacyNote = (id: string) => JOB_SOURCES.find((s) => s.id === id)?.note ?? "";

export const BUILTIN_SOURCES: SourceRecord[] = [
  builtin({ id: "greenhouse", name: "Greenhouse", provider: "Greenhouse", category: "ats", accessStrategy: "official_api", geography: ["global"], legacySourceId: "careers", capabilities: ATS_CAPS, description: `Greenhouse Job Board API — career sites of ${companies("greenhouse")}.` }),
  builtin({ id: "lever", name: "Lever", provider: "Lever", category: "ats", accessStrategy: "official_api", geography: ["global"], legacySourceId: "careers", capabilities: ATS_CAPS, description: `Lever Postings API — career sites of ${companies("lever")}.` }),
  builtin({ id: "ashby", name: "Ashby", provider: "Ashby", category: "ats", accessStrategy: "official_api", geography: ["global"], legacySourceId: "careers", capabilities: ATS_CAPS, description: `Ashby Job Posting API — career sites of ${companies("ashby")}.` }),
  builtin({ id: "workday", name: "Workday career sites", provider: "Workday", category: "ats", accessStrategy: "structured", geography: ["global"], legacySourceId: "careers", capabilities: ATS_CAPS, statusReason: "terms pending: Workday's terms (read 2026-12-24) need a separate agreement for its APIs and don't name employers' career sites, whose public jobs endpoint this reads; confirm with Workday", description: `Workday career sites (public jobs endpoint) — ${WORKDAY_BOARDS.map((b) => b.company).join(", ")}.` }),
  builtin({ id: "smartrecruiters", name: "SmartRecruiters career sites", provider: "SmartRecruiters", category: "ats", accessStrategy: "official_api", geography: ["IN", "global"], legacySourceId: "smartrecruiters", capabilities: ATS_CAPS, description: `SmartRecruiters public Posting API — career sites of ${SMARTRECRUITERS_COMPANIES.map((c) => c.company).join(", ")}.` }),
  builtin({ id: "jazzhr", name: "JazzHR career sites", provider: "JazzHR", category: "ats", accessStrategy: "official_api", geography: ["IN", "global", "remote"], legacySourceId: "jazzhr", capabilities: ATS_CAPS, description: `JazzHR public job feed — career sites of ${JAZZHR_COMPANIES.join(", ")}.` }),
  builtin({ id: "themuse", name: "The Muse", provider: "The Muse", category: "aggregator", accessStrategy: "official_api", geography: ["global", "IN"], legacySourceId: "themuse", capabilities: FEED_CAPS, statusReason: "terms pending: The Muse's terms (read 2026-12-24) allow only personal, non-commercial use and no aggregation; get its permission or switch this off", description: legacyNote("themuse") }),
  builtin({ id: "remotive", name: "Remotive", provider: "Remotive", category: "aggregator", accessStrategy: "official_api", geography: ["remote"], legacySourceId: "remotive", capabilities: FEED_CAPS, statusReason: "terms pending: Remotive's API terms (read 2026-12-24) call it a breach to collect sign-ups to show a listing; agree its paid API or switch this off", description: legacyNote("remotive") }),
  builtin({ id: "jobicy", name: "Jobicy", provider: "Jobicy", category: "aggregator", accessStrategy: "official_api", geography: ["remote"], legacySourceId: "jobicy", capabilities: [...FEED_CAPS, "Salary"], description: legacyNote("jobicy") }),
  builtin({ id: "remoteok", name: "Remote OK", provider: "Remote OK", category: "aggregator", accessStrategy: "official_api", geography: ["remote"], legacySourceId: "remoteok", capabilities: FEED_CAPS, description: legacyNote("remoteok") }),
  builtin({ id: "himalayas", name: "Himalayas", provider: "Himalayas", category: "aggregator", accessStrategy: "official_api", geography: ["remote"], legacySourceId: "himalayas", capabilities: FEED_CAPS, description: legacyNote("himalayas") }),
  builtin({ id: "himalayas_parttime", name: "Himalayas part-time", provider: "Himalayas", category: "aggregator", accessStrategy: "official_api", geography: ["remote"], legacySourceId: "himalayas_parttime", jobTypes: ["part_time", "temporary"], capabilities: [...FEED_CAPS, "Salary", "Job type"], description: legacyNote("himalayas_parttime") }),
  builtin({ id: "freelancer", name: "Freelancer.com gigs", provider: "Freelancer.com", category: "aggregator", accessStrategy: "official_api", geography: ["global", "remote"], legacySourceId: "freelancer", jobTypes: ["gig"], capabilities: [...FEED_CAPS, "Job type"], statusReason: "terms pending: Freelancer.com's API terms (read 2026-12-24) allow charging, but not a product that competes with it, and caches must be refreshed every 24 hours; confirm with Freelancer.com", description: legacyNote("freelancer") }),
  builtin({ id: "employers", name: "WonderWorks employers", provider: "WonderWorks", category: "portal", accessStrategy: "official_api", geography: ["global"], legacySourceId: "employers", capabilities: [...FEED_CAPS, "Job type"], description: "Jobs companies post in their WonderWorks hiring workspace." }),
  // Public remote-job feeds (WJ-544). Working Nomads publishes no reuse terms (noted for the owner); We Work Remotely's feed page
  // allows any use with attribution to it ("Anyone can use the feed…", weworkremotely.com/remote-job-rss-feed), which each card's source line gives.
  builtin({ id: "workingnomads", name: "Working Nomads", provider: "Working Nomads", category: "aggregator", accessStrategy: "official_feed", geography: ["remote"], legacySourceId: "workingnomads", capabilities: FEED_CAPS, statusReason: "terms pending: Working Nomads links a public jobs API but its terms (read 2026-12-24) bar commercial use of the service and competing products; confirm with Working Nomads", description: legacyNote("workingnomads") }),
  builtin({ id: "weworkremotely", name: "We Work Remotely", provider: "We Work Remotely", category: "aggregator", accessStrategy: "official_feed", geography: ["remote"], legacySourceId: "weworkremotely", capabilities: [...FEED_CAPS, "Job type"], description: legacyNote("weworkremotely") }),
  // NHS Jobs (WJ-897): England and Wales' NHS vacancies (nurses, doctors, pharmacists, carers, admin) from its public XML search.
  builtin({ id: "nhsjobs", name: "NHS Jobs", provider: "NHS Business Services Authority", category: "portal", accessStrategy: "official_api", geography: ["GB"], legacySourceId: "nhsjobs", capabilities: [...FEED_CAPS, "Salary", "Job type"], statusReason: "terms pending: NHS Jobs' acceptable use (read 2026-12-24) bars commercial use without the NHS Business Services Authority's prior written agreement; get it or switch this off", description: legacyNote("nhsjobs") }),
  builtin({ id: "arbeitnow", name: "Arbeitnow", provider: "Arbeitnow", category: "aggregator", accessStrategy: "official_api", geography: ["DE", "remote"], legacySourceId: "arbeitnow", capabilities: FEED_CAPS, statusReason: "terms pending: Arbeitnow (read 2026-12-24) asks commercial users to agree a monthly fee; agree one or switch this off", description: legacyNote("arbeitnow") }),
  builtin({ id: "theirstack", name: "TheirStack", provider: "TheirStack", category: "aggregator", accessStrategy: "licensed", geography: ["global"], legacySourceId: "theirstack", capabilities: [...FEED_CAPS, "Salary", "Employer identity"], secretRef: "env:THEIRSTACK", paid: true, description: legacyNote("theirstack") }),
  // WorksLake's shared USAJOBS and Jooble connectors, asked with Jobs' own words (WJ-545). Needs setup until the owner sets the key.
  // Recruitee's Offers API and Personio's XML feed: public, documented, no key (WJ-550). WorksLake's shared connectors.
  builtin({ id: "recruitee", name: "Recruitee career sites", provider: "Recruitee", category: "ats", accessStrategy: "official_api", geography: ["EU", "global"], legacySourceId: "recruitee", capabilities: ATS_CAPS, description: legacyNote("recruitee") }),
  builtin({ id: "personio", name: "Personio career sites", provider: "Personio", category: "ats", accessStrategy: "official_feed", geography: ["DE", "EU"], legacySourceId: "personio", capabilities: ATS_CAPS, description: legacyNote("personio") }),
  // JSearch: Google for Jobs (LinkedIn, Indeed, Naukri, foundit, TimesJobs, career sites) through RapidAPI (owner, 2026-11-05: "yes add JSearch").
  // Metered per request, so asked once per search, under a daily cap (JSEARCH_DAILY_MAX); licensed, so never reachable by an API key.
  builtin({ id: "jsearch", name: "JSearch (Google for Jobs)", provider: "OpenWeb Ninja", category: "aggregator", accessStrategy: "licensed", geography: ["global", "IN"], legacySourceId: "jsearch", capabilities: [...FEED_CAPS, "Salary"], secretRef: "env:JSEARCH", onePhrasing: true, statusReason: JSEARCH_TERMS, description: legacyNote("jsearch") }),
  builtin({ id: "jooble", name: "Jooble", provider: "Jooble", category: "aggregator", accessStrategy: "official_api", geography: ["global", "IN"], legacySourceId: "jooble", capabilities: FEED_CAPS, secretRef: "env:JOOBLE", statusReason: "terms pending: Jooble's API guide (read 2026-12-24) doesn't say whether listings may be reused, and its site terms bar republishing without written permission; confirm with Jooble", description: legacyNote("jooble") }),
  builtin({ id: "usajobs", name: "USAJOBS", provider: "USAJOBS", category: "portal", accessStrategy: "official_api", geography: ["US"], legacySourceId: "usajobs", capabilities: [...FEED_CAPS, "Salary"], secretRef: "env:USAJOBS", description: legacyNote("usajobs") }),
  builtin({ id: "adzuna_in", name: "Adzuna India", provider: "Adzuna", category: "aggregator", accessStrategy: "official_api", geography: ["IN"], legacySourceId: "adzuna_in", capabilities: [...FEED_CAPS, "Salary"], secretRef: "env:ADZUNA", statusReason: "terms pending: Adzuna's API terms (read 2026-12-24) need a commercial licence to show listings behind a login or paywall; get one from Adzuna or switch this off", description: legacyNote("adzuna_in") }),
  builtin({ id: "adzuna_in_parttime", name: "Adzuna India part-time", provider: "Adzuna", category: "aggregator", accessStrategy: "official_api", geography: ["IN"], legacySourceId: "adzuna_in_parttime", jobTypes: ["part_time"], capabilities: [...FEED_CAPS, "Salary", "Job type"], secretRef: "env:ADZUNA", statusReason: "terms pending: Adzuna's API terms (read 2026-12-24) need a commercial licence to show listings behind a login or paywall; get one from Adzuna or switch this off", description: legacyNote("adzuna_in_parttime") }),
];

/**
 * The partner portals. None has an open job-search API: each stays "Do not use" until its
 * partnership hands over an endpoint and credential, a test passes, and an admin confirms the
 * signed agreement at activation (admin.ts). Until then WorksLake doesn't read it — and never scrapes it.
 */
export const PARTNERSHIP_SOURCES: SourceRecord[] = PARTNER_PRESETS.map((p) =>
  builtin({ id: `partner_${p.id}`, name: p.name, provider: p.name, category: "portal", accessStrategy: "partner_api", geography: p.geography, capabilities: ["Search", "Apply URL"], status: "do_not_use", statusReason: PARTNER_STATUS_REASON, config: { kind: "partnership", partner: p.id }, description: `${p.name} jobs through a ${p.name} partnership or data-licensing agreement.` }),
);

/**
 * Every source WorksLake knows for one module's dataset (default Jobs): built-ins (with any admin status override),
 * admin-added, partnership. A module's search only ever asks its own sources.
 */
export async function listSources(module: ModuleId = "jobs"): Promise<SourceRecord[]> {
  const stored = await jobsLakeStore().listSources(module);
  const byId = new Map(stored.map((s) => [s.id, s]));
  // Another module's own built-in sources (WonderWorks): Internships' in server/internships/sources.ts, Teaching's in server/teaching/sources.ts, Talent & Services' in server/services/sources.ts, Therapists' in server/therapists/sources.ts, Co-founders' in server/cofounders/sources.ts.
  const builtins = [...BUILTIN_SOURCES, ...PARTNERSHIP_SOURCES, ...INTERNSHIP_SOURCES, ...TEACHING_SOURCES, ...SERVICES_SOURCES, ...THERAPISTS_SOURCES, ...EVENTS_SOURCES, ...COFOUNDERS_SOURCES, ...MARKETPLACE_SOURCES, ...SCHOLARSHIP_SOURCES, ...GATEWAY_SOURCES].filter((b) => sourceModule(b) === module).map((b) => {
    const o = byId.get(b.id);
    if (!o) return b;
    // Built-ins keep their definition from code; only the admin's status/limits choices and the last test persist.
    const kept = { ...b, statusReason: o.statusReason ?? b.statusReason, limits: o.limits ?? b.limits, updatedAt: o.updatedAt, lastTest: o.lastTest, activatedAt: o.activatedAt };
    // A gateway bridge (works_gateway_*) keeps the status its code gives: the gateway's own activation is the approval.
    if (b.config.kind !== "partnership") return { ...kept, status: gatewayModuleForSource(b.id) ? b.status : o.status };
    // A partner portal also keeps the connection its partnership handed over, its credential ref and
    // the agreement record. Fail closed: no connection, or "active" without an agreement, is Do not use.
    const connection = o.config.kind === "partnership" ? o.config.connection : undefined;
    const live = o.status === "active" || o.status === "degraded";
    const status: SourceStatus = connection && (!live || o.agreement) ? o.status : "do_not_use";
    return { ...kept, config: { ...b.config, connection }, secretRef: o.secretRef, agreement: o.agreement, status, statusReason: status === "do_not_use" ? PARTNER_STATUS_REASON : o.statusReason };
  });
  const added = stored.filter((s) => !s.builtin);
  return [...builtins, ...added];
}

export async function getSource(id: string): Promise<SourceRecord | undefined> {
  // Jobs first (most sources, and the old behaviour), then the gateway's module, then every other module's own sources,
  // so a source opened from the admin list resolves whichever module it belongs to.
  const first = (await listSources(gatewayModuleForSource(id) ?? "jobs")).find((s) => s.id === id);
  if (first) return first;
  for (const m of MODULE_IDS) {
    if (m === "jobs") continue;
    const found = (await listSources(m)).find((s) => s.id === id);
    if (found) return found;
  }
  return undefined;
}

/** Whether this deployment can actually query the source right now (credentials present, connector exists). */
export async function isAvailable(s: SourceRecord): Promise<boolean> {
  // Keys the admin set on the platform (Settings → API keys) count as much as the deployment's own variables.
  await loadPlatformKeys();
  switch (s.config.kind) {
    case "builtin":
      if (sourceModule(s) === "teaching") return teachingSourceAvailable(s);
      if (sourceModule(s) === "services") return servicesSourceAvailable(s);
      if (sourceModule(s) === "therapists") return therapistsSourceAvailable(s);
      if (sourceModule(s) === "events") return eventsSourceAvailable(s);
      if (sourceModule(s) === "cofounders") return cofoundersSourceAvailable(s);
      if (sourceModule(s) === "marketplace") return marketplaceSourceAvailable(s);
      if (sourceModule(s) === "scholarships") return scholarshipSourceAvailable(s);
      if (sourceModule(s) !== "jobs") return internshipSourceAvailable(s);
      return (fixtureJobsOn() && s.id !== "employers") || ["greenhouse", "lever", "ashby", "workday"].includes(s.id) || (SOURCE_FETCHERS[s.id]?.available() ?? false);
    case "ats_board":
    case "feed":
    case "structured":
      return true;
    case "json_api":
    case "mcp":
      return s.config.kind === "json_api" ? !(s.config.api.credentialHeader || s.config.api.auth) || !!(s.secretRef && (await readCredential(s.secretRef))) : !s.config.mcp.credentialHeader || !!(s.secretRef && (await readCredential(s.secretRef)));
    case "partnership":
      return !!s.config.connection && !!(s.secretRef && (await readCredential(s.secretRef)));
    case "scraper":
      return false;
  }
}

export class NeedsSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NeedsSetupError";
  }
}

export interface ConnectorResult {
  jobs: Job[];
  /** Partial problems that didn't fail the source (e.g. one board of many). */
  warnings: string[];
  sample?: unknown;
  mapping?: import("@/domain/jobslake/mapping").MappingResult;
}

/**
 * Fetch one source. Throws NeedsSetupError for missing credentials; any other throw is the source
 * being unavailable. Every job carries the source's own id (or its legacy WonderWorks id for ATS and
 * built-ins, so existing job ids never change).
 */
/** The source can be asked for only what's new since its last answer (a built-in connector that filters by date). */
export function asksSince(s: Pick<SourceRecord, "id" | "config">): boolean {
  return s.config.kind === "builtin" && !!SOURCE_FETCHERS[s.id]?.delta;
}

export async function runConnector(s: SourceRecord, c: SearchCriteria, depth: Depth): Promise<ConnectorResult> {
  // The keys an admin set on Admin → Keys, read before any connector checks for one: a source's Test runs on a fresh
  // server that hadn't read them yet, so USAJOBS said "needs credentials" though both keys were set (owner, 2026-11-05).
  await loadPlatformKeys();
  const cfg = s.config;
  switch (cfg.kind) {
    case "builtin": {
      if (sourceModule(s) === "teaching") return runTeachingSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) === "services") return runServicesSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) === "therapists") return runTherapistsSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) === "events") return runEventsSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) === "cofounders") return runCofoundersSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) === "marketplace") return runMarketplaceSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) === "scholarships") return runScholarshipSource(s, c, (m) => new NeedsSetupError(m));
      if (sourceModule(s) !== "jobs") return runInternshipSource(s, c, depth, (m) => new NeedsSetupError(m));
      // WonderWorks employers stays real under the fixture: its listings are the test's own jobs, posted in a hiring workspace.
      if (fixtureJobsOn() && s.id !== "employers") return { jobs: await fixtureJobs(s, c, BUILTIN_SOURCES), warnings: [] };
      if (s.id === "greenhouse" || s.id === "lever" || s.id === "ashby" || s.id === "workday") {
        const r = await fetchAtsBoards(s.id === "workday" ? workdayBoards() : boardsOf(s.id), c, depth);
        return { jobs: r.jobs, warnings: r.failures.map((f) => `${f.slug}: ${f.message}`) };
      }
      const f = SOURCE_FETCHERS[s.id];
      if (!f) throw new Error("No connector");
      if (!f.available()) throw new NeedsSetupError(`${s.name} needs credentials on this deployment.`);
      return { jobs: await f.fetch(c), warnings: [] };
    }
    case "ats_board":
      return { jobs: await fetchAtsBoard({ platform: cfg.platform, slug: cfg.slug, company: cfg.company, domain: cfg.domain }, c, depth), warnings: [] };
    case "json_api": {
      const secret = await readCredential(s.secretRef);
      if ((cfg.api.credentialHeader || cfg.api.auth) && !secret) throw new NeedsSetupError("The API credential is missing.");
      const r = await eachPlace(cfg.api.locationParam ? c : undefined, c, (one) => fetchJsonApi(cfg.api, one, secret, s.limits.timeoutMs));
      // A paged API read for Find's refresh asks for more than a search's page (warm.ts); otherwise the source's own cap.
      const cap = cfg.api.pagination && c.maxResults ? Math.max(c.maxResults, s.limits.maxResults) : s.limits.maxResults;
      return { jobs: finish(s.id, r.raws, c).slice(0, cap), warnings: [], sample: r.sample, mapping: r.mapping };
    }
    case "feed": {
      const r = await fetchFeed(cfg.feed, s.limits.timeoutMs);
      return { jobs: finish(s.id, r.raws, c).slice(0, s.limits.maxResults), warnings: [], sample: r.sample };
    }
    case "structured": {
      const r = await fetchStructured(cfg.page, s.limits.timeoutMs);
      return { jobs: finish(s.id, r.raws, c).slice(0, s.limits.maxResults), warnings: [], sample: r.sample };
    }
    case "mcp": {
      const secret = await readCredential(s.secretRef);
      if (cfg.mcp.credentialHeader && !secret) throw new NeedsSetupError("The MCP server credential is missing.");
      const r = await eachPlace(cfg.mcp.locationArgument ? c : undefined, c, (one) => fetchMcp(cfg.mcp, one, secret, s.limits.timeoutMs));
      return { jobs: finish(s.id, r.raws, c).slice(0, s.limits.maxResults), warnings: [], sample: r.sample, mapping: r.mapping };
    }
    case "scraper":
      throw new NeedsSetupError("No scraper engine is enabled on this deployment. Scraped sources can't be activated.");
    case "partnership": {
      if (!cfg.connection) throw new NeedsSetupError(`${PARTNER_STATUS_REASON}.`);
      const secret = await readCredential(s.secretRef);
      if (!secret) throw new NeedsSetupError("The partner credential is missing.");
      const r = await fetchPartner(cfg.connection, c, secret, s.limits.timeoutMs);
      return { jobs: finish(s.id, r.raws, c).slice(0, s.limits.maxResults), warnings: [], sample: r.sample, mapping: r.mapping };
    }
  }
}

/** Statuses an admin may set directly (activation goes through a passing test instead). */
export const ADMIN_SETTABLE: SourceStatus[] = ["paused", "disabled"];

/**
 * A source that takes one place per request (`placeAware`), asked once for each place searched and the
 * answers combined — the same posting once. Otherwise (no place parameter, or one place or none) a single call.
 */
export async function eachPlace(placeAware: SearchCriteria | undefined, c: SearchCriteria, fetchOne: (c: SearchCriteria) => Promise<CustomFetchResult>): Promise<CustomFetchResult> {
  const places = placeAware ? placesToSearch(placeAware) : [];
  if (places.length < 2) return fetchOne(c);
  const parts = await Promise.all(places.map((p) => fetchOne({ ...c, locations: [p] })));
  const seen = new Set<string>();
  const raws = parts.flatMap((r) => r.raws).filter((r) => {
    const k = String(r.externalId ?? `${r.title}|${r.company}|${r.location}`);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { ...parts[0], raws };
}
