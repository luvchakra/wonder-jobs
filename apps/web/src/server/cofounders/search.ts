/**
 * Co-founders Find: one search of WorksLake's Co-founders dataset (module = 'cofounders'), turned into the people and
 * teams who match, and the per-source provenance the searcher sees ("searched X across Y").
 *
 * The WorksLake answer only says which listings matched. Each is then read again from its owner's current public listing
 * (never from a cached copy) and kept only while its owner is still open to being found, and only if the searcher and
 * the listing's people haven't blocked each other. The searcher's own profile and teams are never listed to them.
 */
import { search, visiting } from "@/server/jobslake/core";
import type { VisitorReach } from "@/domain/growth/visitorFind";
import type { Closest } from "@/domain/jobslake/closest";
import type { Session } from "../auth";
import { COFOUNDERS, type CofounderListing } from "@/modules/cofounders/domain";
import { openProfiles } from "./profiles";
import { openTeams } from "./teams";
import { WONDERWORKS_COFOUNDERS } from "./profiles";
import { COF_OUTSIDE, gatewayOutside } from "./outside";
import { productHuntStartups, redditPosts } from "./keyed";
import { COF_PRODUCT_HUNT, COF_REDDIT } from "./sources";
import { founderIds, hiddenFor, members } from "./store";

export type SourceState = "ok" | "empty" | "needs_setup" | "unavailable" | "skipped";

export interface CofoundersSourceLine {
  id: string;
  name: string;
  state: SourceState;
  count: number;
  message?: string;
}

export interface CofoundersSearchResult {
  searched: { query: string; places: string[] };
  results: CofounderListing[];
  /** Nothing answered in full: these are the closest (wonderworks/find/closest.ts). */
  closest?: Closest;
  sources: CofoundersSourceLine[];
}

const MAX_RESULTS = 200;

/**
 * Without a session (Find without an account): only the public posts and startups. What a person or team shows, they show
 * to everyone on WonderWorks, never to the open web (modules/cofounders/share.ts), so theirs aren't even read.
 */
export async function searchCofounders(s: Session | null, input: { query: string; places: string[]; refresh?: boolean; visitor?: VisitorReach }): Promise<CofoundersSearchResult> {
  const query = input.query.trim().slice(0, 120);
  const places = input.places.map((p) => p.trim()).filter(Boolean).slice(0, 5);
  const [{ response, plan }, people, teams, hidden, mine] = await Promise.all([
    search({ query: { text: query, locations: places }, searchMode: "balanced", limit: MAX_RESULTS, module: COFOUNDERS, cache: input.refresh ? "refresh" : "use" }, { trigger: "search", closest: (o) => o.sourceRecords.some((r) => (s && r.sourceId === WONDERWORKS_COFOUNDERS) || [COF_OUTSIDE, COF_REDDIT, COF_PRODUCT_HUNT].includes(r.sourceId)), ...visiting(input) }),
    s ? openProfiles() : [],
    s ? openTeams() : [],
    s ? hiddenFor(s.tenantId) : { people: new Set<string>(), teams: new Set<string>() },
    s ? members().find({ tenant_id: s.tenantId }) : [],
  ]);
  const OURS = [WONDERWORKS_COFOUNDERS, COF_OUTSIDE, COF_REDDIT, COF_PRODUCT_HUNT];
  const matched = new Set(response.results.flatMap((o) => o.sourceRecords.filter((r) => OURS.includes(r.sourceId)).map((r) => r.sourceJobId)));
  const results: CofounderListing[] = [];
  for (const p of people) if (matched.has(p.listing.id) && p.tenant !== s?.tenantId && !hidden.people.has(p.tenant)) results.push(p.listing);
  const myTeamIds = new Set(mine.map((m) => m.team_id));
  for (const t of teams) {
    if (!matched.has(t.listing.id) || myTeamIds.has(t.id) || hidden.teams.has(t.id)) continue;
    // A team is hidden from someone who blocked, or was blocked by, any of its founders.
    if ((await founderIds(t.id)).some((f) => hidden.people.has(f))) continue;
    results.push(t.listing);
  }
  // Posts and startups from outside: read again from their own source (the gateway's stored copy, or Reddit and Product Hunt's
  // kept answers), never from WorksLake's cache, and only those this search matched.
  const known = new Set(results.map((r) => r.id));
  const [gw, reddit, ph] = await Promise.all([gatewayOutside().catch(() => null), redditPosts().catch(() => []), productHuntStartups().catch(() => [])]);
  for (const l of [...(gw?.listings ?? []), ...reddit, ...ph]) {
    if (!matched.has(l.id) || known.has(l.id)) continue;
    known.add(l.id);
    results.push(l);
  }
  const lines: CofoundersSourceLine[] = response.sources.map((src) => ({
    id: src.sourceId,
    name: src.sourceName,
    state: src.outcome === "ok" ? "ok" : src.outcome === "empty" ? "empty" : src.outcome === "needs_setup" ? "needs_setup" : src.outcome === "skipped" ? "skipped" : "unavailable",
    count: results.filter((r) => r.sourceId === src.sourceId).length,
    ...(src.message ? { message: src.message } : {}),
    ...(!s && src.sourceId === WONDERWORKS_COFOUNDERS ? { state: "skipped" as const, message: "Shown once you sign in" } : {}),
  }));
  for (const sk of plan.skipped) if (!lines.some((l) => l.id === sk.id)) lines.push({ id: sk.id, name: sk.name, state: /credential/i.test(sk.reason) ? "needs_setup" : "skipped", count: 0, message: /credential/i.test(sk.reason) ? "Needs setup" : sk.reason });
  return { searched: { query, places }, results, ...(response.closest && results.length ? { closest: response.closest } : {}), sources: lines };
}
