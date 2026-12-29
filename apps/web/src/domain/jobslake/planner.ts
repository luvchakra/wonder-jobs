/**
 * The source planner (spec §39–40, §68): which sources a search should use, in which wave, how
 * deeply — and a plain reason for each choice, so the admin can see why a source was or wasn't
 * asked. Deterministic: the same inputs always produce the same plan.
 */
import type { JobType } from "@/domain/jobs/jobType";
import { STATUS_LABEL, type SearchMode, type SearchRequest, type SourceStatus } from "./protocol";
import type { SourceHealth } from "./health";

export type Depth = "shallow" | "normal" | "deep";

export interface PlannableSource {
  id: string;
  name: string;
  status: SourceStatus;
  /** False when the source needs credentials this deployment doesn't have. */
  available: boolean;
  /** "global", "remote", or ISO country codes like "IN". */
  geography: string[];
  /** Charged per result: planned in its own last wave, run only when the free sources found too few. */
  paid?: boolean;
  /** Lists only these job types (a part-time or gig board). */
  jobTypes?: JobType[];
}

export interface PlannedSource {
  id: string;
  name: string;
  wave: 1 | 2 | 3 | 4;
  reason: string;
  paid?: boolean;
}

export interface SkippedSource {
  id: string;
  name: string;
  reason: string;
}

export interface SearchPlan {
  mode: SearchMode;
  depth: Depth;
  useWarmPool: boolean;
  waves: PlannedSource[][];
  skipped: SkippedSource[];
}

const COUNTRY_HINTS: [RegExp, string][] = [
  [/\b(india|bengaluru|bangalore|mumbai|delhi|gurgaon|gurugram|noida|hyderabad|chennai|pune|kolkata|ahmedabad)\b/i, "IN"],
  [/\b(usa|united states|new york|san francisco|seattle|austin|boston|chicago)\b/i, "US"],
  [/\b(uk|united kingdom|london|manchester)\b/i, "GB"],
  [/\b(germany|berlin|munich|hamburg)\b/i, "DE"],
  [/\b(singapore)\b/i, "SG"],
];

/** Where the candidate wants to work, coarsely: countries named, and whether remote is acceptable. */
export function locationScope(locations: string[]) {
  const countries = new Set<string>();
  let remote = locations.length === 0;
  for (const l of locations) {
    if (/remote|anywhere|worldwide/i.test(l)) remote = true;
    for (const [re, cc] of COUNTRY_HINTS) if (re.test(l)) countries.add(cc);
  }
  return { countries: [...countries], remote, anywhere: locations.length === 0 };
}

function geographyFit(src: PlannableSource, scope: ReturnType<typeof locationScope>) {
  if (scope.anywhere || src.geography.includes("global")) return true;
  // Remote roles are reachable from anywhere — WonderWorks' own location matcher accepts them for any
  // search and lets scoring weigh region restrictions — so remote boards fit every search.
  if (src.geography.includes("remote")) return true;
  return src.geography.some((g) => scope.countries.includes(g)) || (scope.countries.length === 0 && !scope.remote);
}

function score(h: SourceHealth | undefined) {
  if (!h || h.state === "no_data") return 0.5;
  const yieldRate = h.retrieved ? h.valid / h.retrieved : 0;
  return (h.successRate ?? 0) * 0.7 + Math.min(1, yieldRate) * 0.3 - (h.state === "degraded" ? 0.2 : 0);
}

const pct = (x: number | null) => (x == null ? "no runs yet" : `${Math.round(x * 100)}% success`);

/** WonderWorks employers: the source of jobs companies post in their hiring workspace. */
export const FIRST_PARTY_SOURCE = "employers";

/** A source that is down is left alone this long, then one search asks it again: that is the only way it can be seen to be back. */
export const DOWN_RETRY_MS = 60 * 60_000;

function restingAfterFailures(h: SourceHealth | undefined, now: number): boolean {
  return h?.state === "down" && !!h.lastRunAt && now - Date.parse(h.lastRunAt) < DOWN_RETRY_MS;
}

export function planSearch(
req: Pick<SearchRequest, "searchMode" | "sourceIds" | "query" | "filters" | "homeCountry">, sources: PlannableSource[], health: Record<string, SourceHealth>, now = Date.now()): SearchPlan {
  const scope = locationScope(req.query.locations);
  const skipped: SkippedSource[] = [];
  const eligible: PlannableSource[] = [];
  for (const s of sources) {
    if (req.sourceIds && req.sourceIds.length && !req.sourceIds.includes(s.id)) continue;
    if (s.status !== "active" && s.status !== "degraded") {
      skipped.push({ id: s.id, name: s.name, reason: `Status is ${STATUS_LABEL[s.status]}` });
      continue;
    }
    if (!s.available) {
      skipped.push({ id: s.id, name: s.name, reason: "Needs credentials on this deployment" });
      continue;
    }
    if (restingAfterFailures(health[s.id], now) && req.searchMode !== "maximum_coverage") {
      skipped.push({ id: s.id, name: s.name, reason: "Down on its recent runs" });
      continue;
    }
    eligible.push(s);
  }
  // Paid sources never compete for the free waves: they top up at the end, if at all.
  const paid = eligible.filter((s) => s.paid);
  // A part-time or gig board answers a general search with few of its jobs: it follows the general sources,
  // unless the search asks for one of its job types — then it leads.
  const wanted = [...(req.query.jobTypes ?? []), ...(req.filters?.jobTypes ?? [])];
  const niche = (s: PlannableSource) => (s.jobTypes?.length ? (s.jobTypes.some((t) => wanted.includes(t)) ? -1 : 1) : 0);
  const ranked = eligible.filter((s) => !s.paid).map((s) => ({ s, fit: geographyFit(s, scope), sc: score(health[s.id]) })).sort((a, b) => Number(b.fit) - Number(a.fit) || niche(a.s) - niche(b.s) || b.sc - a.sc || a.s.name.localeCompare(b.s.name));
  // No place asked for: sources that cover the person's own country lead, so another country's register can't fill the
  // search before they are asked ("Enough results after wave 1").
  const home = req.homeCountry;
  if (home && scope.anywhere) {
    const away = (s: PlannableSource) => Number(!s.geography.some((g) => g === home || g === "global" || g === "remote"));
    ranked.sort((a, b) => away(a.s) - away(b.s));
  }
  const why = (x: (typeof ranked)[number]) => `${x.fit ? "Covers your locations" : "Outside your locations — discovery"} · ${pct(health[x.s.id]?.successRate ?? null)}`;
  // Jobs companies posted on WonderWorks (the only ones open to Easy Apply) are its own listings, read from its own
  // database: always in the first wave, in every mode, beside the strongest sources, and never left for a wave that
  // "enough results" can skip (owner, 2026-10-28).
  const own = ranked.filter((x) => x.s.id === FIRST_PARTY_SOURCE);
  const fits = ranked.filter((x) => x.fit && x.s.id !== FIRST_PARTY_SOURCE);
  const misses = ranked.filter((x) => !x.fit && x.s.id !== FIRST_PARTY_SOURCE);
  const ownPlanned = own.map((x) => ({ id: x.s.id, name: x.s.name, wave: 1 as const, reason: "Jobs companies posted on WonderWorks, always searched" }));

  const waves: PlannedSource[][] = [];
  if (req.searchMode === "fast") {
    waves.push(fits.slice(0, 4).map((x) => ({ id: x.s.id, name: x.s.name, wave: 1, reason: why(x) })));
    for (const x of [...fits.slice(4), ...misses]) skipped.push({ id: x.s.id, name: x.s.name, reason: x.fit ? "Fast mode uses the four strongest sources" : "Outside your locations" });
  } else if (req.searchMode === "balanced") {
    waves.push(fits.slice(0, 4).map((x) => ({ id: x.s.id, name: x.s.name, wave: 1, reason: why(x) })));
    if (fits.length > 4) waves.push(fits.slice(4).map((x) => ({ id: x.s.id, name: x.s.name, wave: 2, reason: why(x) })));
    for (const x of misses) skipped.push({ id: x.s.id, name: x.s.name, reason: "Outside your locations" });
  } else {
    waves.push(fits.slice(0, 4).map((x) => ({ id: x.s.id, name: x.s.name, wave: 1, reason: why(x) })));
    if (fits.length > 4) waves.push(fits.slice(4).map((x) => ({ id: x.s.id, name: x.s.name, wave: 2, reason: why(x) })));
    if (misses.length) waves.push(misses.map((x) => ({ id: x.s.id, name: x.s.name, wave: 3, reason: why(x) })));
  }
  if (req.searchMode === "fast") for (const s of paid) skipped.push({ id: s.id, name: s.name, reason: "Fast mode doesn't use paid sources" });
  else if (paid.length) waves.push(paid.map((s) => ({ id: s.id, name: s.name, wave: 4, paid: true, reason: "Paid — asked only when the free sources find too few" })));
  if (ownPlanned.length) {
    if (waves[0]) waves[0] = [...ownPlanned, ...waves[0]];
    else waves.unshift(ownPlanned);
  }
  return {
    mode: req.searchMode,
    depth: req.searchMode === "fast" ? "shallow" : req.searchMode === "balanced" ? "normal" : "deep",
    useWarmPool: req.searchMode !== "maximum_coverage",
    waves: waves.filter((w) => w.length),
    skipped,
  };
}
