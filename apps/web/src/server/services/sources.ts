/**
 * The Talent & Services module's own WorksLake sources: a separate dataset (module = 'services'), so none of these ever
 * answers a Jobs, Internships or Teaching search and none of theirs ever answers a Talent & Services one
 * (server/jobslake/registry.ts::listSources).
 *
 * Real sources only, each through its official API:
 * - WonderWorks pros: listings pros post in their WonderWorks workspace (local and remote).
 * - Freelancer.com experts: its public user-directory API (/api/users/0.1/users/directory), asked for the client's words.
 *   Remote project work only; the pro's own Freelancer.com page opens. It reports a rating, reviews and an on-time share
 *   for a pro; WonderWorks shows exactly those and computes nothing.
 * Not here, on purpose: Urban Company, Justdial, Upwork and Fiverr publish no open search API, and WorksLake never
 * scrapes a site against its terms. Local, visit-based services therefore come only from pros who post on WonderWorks.
 */
import { gatewayConfigured } from "@/server/gateway/secrets";
import type { Job } from "@/domain/jobs/types";
import { PROTOCOL_VERSION } from "@/domain/jobslake/protocol";
import { finish, getJson, type SearchCriteria } from "@/server/jobs/providers";
import { matchesLocations, normalizePosting, type RawPosting } from "@/services/jobs/normalize";
import { fixtureJobsOn } from "@/server/jobslake/e2eFixture";
import { DEFAULT_LIMITS, type SourceRecord } from "@/server/jobslake/types";
import { siteUrl } from "@/lib/siteUrl";
import { CRAFT_CATEGORY, craftsFor, directoryTradeOf, houzzCategoryOf, proTags, wedmegoodVendorOf, type Category } from "@/modules/services/domain";
import { nearestCity } from "@/wonderworks/find/cities";
import { OSM_GATEWAY_NAME } from "@/wonderworks/find/osm";
import { gatewayListings } from "@/server/gateway/listings";
import type { GatewayListing } from "../../../../data-gateway/src/core.mjs";

const EPOCH = "2026-10-30T00:00:00.000Z";
const FEED_CAPS = ["Search", "Freshness", "Apply URL"];

function source(p: Pick<SourceRecord, "id" | "name" | "provider" | "category" | "geography" | "description"> & Partial<SourceRecord>): SourceRecord {
  return { protocolVersion: PROTOCOL_VERSION, status: "active", roleFamilies: [], config: { kind: "builtin" }, limits: DEFAULT_LIMITS, builtin: true, createdAt: EPOCH, updatedAt: EPOCH, accessStrategy: "official_api", capabilities: FEED_CAPS, jobTypes: [], module: "services", ...p };
}

export const WONDERSTAR_SERVICES = "svc_wonderstar";
export const FREELANCER_EXPERTS = "svc_freelancer";
export const OPENSTREETMAP = "svc_osm";
export const HOUZZ = "svc_houzz";
/** The name the gateway's Houzz sources carry (their `attribution`): how this source recognises its own listings. */
export const HOUZZ_GATEWAY_NAME = "Houzz (houzz.in)";
export const WEDMEGOOD = "svc_wedmegood";
/** The name the gateway's WedMeGood sources carry (their `attribution`). */
export const WEDMEGOOD_GATEWAY_NAME = "WedMeGood (wedmegood.com)";
export { OSM_GATEWAY_NAME };

/**
 * Directories whose public pages state each business as schema.org data (name, town, rating, its page there), collected
 * by the data gateway from listing pages (`structured` sources), politely and daily, never per search (WJ-970). Each is
 * recognised by its gateway `attribution`. Where the trade comes from: the page's breadcrumb (`crumb`), the first part
 * of the business's own address on the directory (`path`, "/wedding-photographers/<name>"), or the definition's own
 * name for a directory read one trade at a time (`attribution`, "Hotfrog India · Plumbers (hotfrog.in)"). Where the city is in the
 * stated place: its first part ("Mumbai, Maharashtra") or its last ("Borivali - Kandivali, Mumbai"). No phone, email or
 * street is ever collected.
 */
export interface DirectorySource {
  id: string;
  gatewayName: string;
  name: string;
  provider: string;
  geography: string[];
  description: string;
  trade: "crumb" | "path" | "attribution";
  /** A family of definitions, one per trade, each named "<gatewayName> · <Trade> (<host>)". */
  family?: boolean;
  city: "first" | "last";
  /** The trade a listing of this directory falls under when its own words name none (Fresha lists salons and spas only). */
  fallback?: Category;
  /** Whether the trade's own words are shown (a breadcrumb like "Hair Salon The United Arab Emirates Sharjah" is not). */
  label: boolean;
}

const DIR_NOTE = "Collected by the data gateway from its public listing pages, politely and daily, never per search. No phone, email or street address. Terms pending: the directory's terms on automated reading.";
export const DIRECTORIES: DirectorySource[] = [
  { id: "svc_fresha", gatewayName: "Fresha (fresha.com)", name: "Fresha salons & spas", provider: "Fresha", geography: ["IN", "GB", "US", "AU", "AE"], trade: "crumb", city: "first", fallback: "Beauty & wellness", label: false, description: `Hair and beauty salons, barbers, nail salons, spas and massage studios listed on Fresha, as its city pages state them: name, town, rating. ${DIR_NOTE}` },
  { id: "svc_hotfrog_in", gatewayName: "Hotfrog India", family: true, name: "Hotfrog India", provider: "Hotfrog", geography: ["IN"], trade: "attribution", city: "first", label: true, description: `Plumbers, electricians, carpenters, painters, pest control, packers and movers, cleaners, interior designers, AC service, wedding photographers, planners and caterers in India's large cities, as each business listed itself on Hotfrog: name and town. ${DIR_NOTE}` },
  { id: "svc_threebestrated_in", gatewayName: "ThreeBestRated (threebestrated.in)", name: "ThreeBestRated India", provider: "ThreeBestRated", geography: ["IN"], trade: "crumb", city: "first", label: true, description: `The three businesses ThreeBestRated rates best for a trade in each of about 80 Indian cities: electricians, plumbers, carpenters, painters, pest control, AC service, cleaners, packers and movers, interior designers, builders, wedding planners, photographers, caterers, event managers, beauty parlours and gyms; name and town. ${DIR_NOTE}` },
  { id: "svc_weddingbazaar", gatewayName: "WeddingBazaar (weddingbazaar.com)", name: "WeddingBazaar vendors", provider: "WeddingBazaar", geography: ["IN"], trade: "path", city: "first", label: true, description: `Wedding photographers, makeup and mehndi artists, planners, decorators, choreographers, DJs, entertainers and pandits in Indian cities, as their WeddingBazaar profiles state them: name and city. ${DIR_NOTE}` },
  { id: "svc_yellowpages_ca", gatewayName: "Yellow Pages Canada", family: true, name: "Yellow Pages Canada", provider: "Yellow Pages Canada", geography: ["CA"], trade: "attribution", city: "first", label: true, description: `Plumbers, electricians, movers, house cleaners, painters and pest control in Canada's large cities, as Yellow Pages Canada lists them: name and town. ${DIR_NOTE}` },
  { id: "svc_yellowpages_us", gatewayName: "Yellow Pages US (yellowpages.com)", name: "Yellow Pages US", provider: "Yellow Pages", geography: ["US"], trade: "crumb", city: "first", label: true, description: `Plumbers, electricians, cleaners, movers, painters, roofers, landscapers and other local trades in large US cities, as Yellow Pages lists them: name, town, rating. ${DIR_NOTE}` },
  { id: "svc_yellowpages_au", gatewayName: "Yellow Pages Australia (yellowpages.com.au)", name: "Yellow Pages Australia", provider: "Yellow Pages Australia", geography: ["AU"], trade: "crumb", city: "first", label: true, description: `Plumbers, electricians, cleaners, removalists and painters in Australia's large cities, as Yellow Pages Australia lists them: name, town, rating. ${DIR_NOTE}` },
];
const DIRECTORY_IDS = new Set(DIRECTORIES.map((d) => d.id));

export const SERVICES_SOURCES: SourceRecord[] = [
  source({ id: WONDERSTAR_SERVICES, name: "WonderWorks pros", provider: "WonderWorks", category: "portal", geography: ["global"], description: "Services pros post on WonderWorks: local, visit-based work and remote projects." }),
  source({ id: FREELANCER_EXPERTS, name: "Freelancer.com experts", provider: "Freelancer.com", category: "aggregator", geography: ["remote"], capabilities: [...FEED_CAPS, "Rating"], description: "Remote freelancers from Freelancer.com's public user directory." }),
  source({
    id: OPENSTREETMAP,
    liveRead: true,
    name: "OpenStreetMap",
    provider: "OpenStreetMap contributors",
    category: "aggregator",
    geography: ["IN"],
    description: "Local trade businesses mapped in OpenStreetMap (open data, ODbL): plumbers, electricians, AC, carpenters, painters and repair shops. Collected weekly by the data gateway, never asked per search. Businesses only; no phone or email is copied.",
  }),
  source({
    id: HOUZZ,
    liveRead: true,
    name: "Houzz professionals",
    provider: "Houzz",
    category: "aggregator",
    geography: ["IN"],
    capabilities: [...FEED_CAPS, "Rating"],
    description: "Interior designers, architects, contractors and renovation firms listed on Houzz India, as their public profiles state them: name, city, rating and review count, services listed, own website. Collected by the data gateway from the public profile pages, politely and on a schedule, never per search. No phone or email is copied. Terms pending: Houzz's terms on automated access.",
  }),
  source({
    id: WEDMEGOOD,
    liveRead: true,
    name: "WedMeGood vendors",
    provider: "WedMeGood",
    category: "aggregator",
    geography: ["IN"],
    capabilities: [...FEED_CAPS, "Rating"],
    description: "Wedding and event vendors listed on WedMeGood (photographers, makeup artists, decorators, caterers, mehendi artists, planners, DJs and more), as their public profiles state them: name, city, rating and review count. Collected by the data gateway from the public profile pages, politely and on a schedule, never per search. No phone, email or street address.",
  }),
  ...DIRECTORIES.map((d) =>
    source({ id: d.id, liveRead: true, name: d.name, provider: d.provider, category: "aggregator", geography: d.geography, capabilities: [...FEED_CAPS, "Rating"], description: d.description }),
  ),
];

/** Whether this deployment can ask the source now. The first two need no credential; OpenStreetMap needs the data gateway. */
export const servicesSourceAvailable = (s: SourceRecord) => fixtureJobsOn() || (s.id === OPENSTREETMAP || s.id === HOUZZ || s.id === WEDMEGOOD || DIRECTORY_IDS.has(s.id) ? gatewayConfigured() : SERVICES_SOURCES.some((x) => x.id === s.id));

/** One user of Freelancer.com's directory, only the fields asked for. */
export interface FreelancerUser {
  id: number;
  username: string;
  display_name?: string | null;
  public_name?: string | null;
  tagline?: string | null;
  profile_description?: string | null;
  hourly_rate?: number | null;
  closed?: boolean | null;
  role?: string | null;
  is_profile_visible?: boolean | null;
  registration_date?: number | null;
  primary_currency?: { code?: string } | null;
  location?: { country?: { name?: string | null }; city?: string | null } | null;
  jobs?: { name: string }[] | null;
  reputation?: { entire_history?: { overall?: number | null; reviews?: number | null; complete?: number | null; on_time?: number | null } } | null;
}

const pct = (v: number | null | undefined) => (typeof v === "number" && v >= 0 && v <= 1 ? Math.round(v * 100) : undefined);
const positive = (v: number | null | undefined) => (typeof v === "number" && v > 0 ? v : undefined);

/** A directory user as a posting: only what Freelancer.com reported. A pro with no skills and no description isn't listed. */
export function rawFromFreelancerUser(u: FreelancerUser): RawPosting | null {
  if (u.closed || u.role === "employer" || u.is_profile_visible === false) return null;
  const name = (u.public_name || u.display_name || u.username || "").trim();
  const skills = (u.jobs ?? []).map((j) => j.name).filter(Boolean);
  const about = (u.profile_description ?? "").trim();
  if (!name || (!skills.length && !about)) return null;
  const h = u.reputation?.entire_history;
  const country = u.location?.country?.name ?? undefined;
  const rate = positive(u.hourly_rate);
  return {
    externalId: String(u.id),
    title: (u.tagline ?? "").trim() || skills.slice(0, 4).join(", ") || name,
    company: name,
    // Remote work is open to a client anywhere: the pro's own country travels as a fact (`country:`), not as a restriction.
    location: "Remote",
    remote: true,
    description: about || `Skills: ${skills.join(", ")}`,
    tags: proTags({
      skills: skills.slice(0, 8),
      ...(rate ? { rate: { amount: rate, currency: u.primary_currency?.code ?? "USD" } } : {}),
      ...(positive(h?.overall) ? { rating: Math.round(h!.overall! * 100) / 100 } : {}),
      ...(positive(h?.reviews) ? { reviews: h!.reviews! } : {}),
      ...(positive(h?.complete) ? { completed: h!.complete! } : {}),
      ...(pct(h?.on_time) !== undefined ? { onTimePct: pct(h?.on_time) } : {}),
      ...(country ? { country } : {}),
    }),
    // A directory profile is not a dated posting: its only date is when the account was made, which WorksLake's two-week
    // age rule (domain/jobs/age.ts) read as "too old" and dropped every pro. No date, so it isn't judged for age.
    postedAt: null,
    applyUrl: `https://www.freelancer.com/u/${encodeURIComponent(u.username)}`,
    employerSite: false,
  };
}

const DIRECTORY = "https://www.freelancer.com/api/users/0.1/users/directory/";

/** Freelancer.com's directory asked for the client's words; one page (the API ranks by relevance). */
export async function fetchFreelancerExperts(c: SearchCriteria): Promise<Job[]> {
  const q = c.query.trim();
  if (!q) return [];
  const url = `${DIRECTORY}?query=${encodeURIComponent(q)}&limit=40&jobs=true&reputation=true&country_details=true&profile_description=true`;
  const res = await getJson<{ result?: { users?: FreelancerUser[] } }>(url);
  const seen = new Set<string>();
  const out: Job[] = [];
  for (const u of res.result?.users ?? []) {
    const raw = rawFromFreelancerUser(u);
    if (!raw) continue;
    const job = normalizePosting(FREELANCER_EXPERTS, raw);
    if (seen.has(job.id) || !matchesLocations(job, c.locations)) continue;
    seen.add(job.id);
    out.push(job);
  }
  return out;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * An OpenStreetMap business the gateway collected, as a posting: its name, trade, the nearest city (from its position,
 * within 25 km of a city centre) and its own website if it has an https one. Only what OSM has: no price, rating, phone
 * or email (a sole trader's phone is personal data, and the owner asked for business listings). `null` for a record that
 * isn't a named business with a known trade.
 */
export function rawFromOsm(l: GatewayListing): (RawPosting & { city?: string }) | null {
  const a = l.attributes;
  const craft = str(a.craft);
  const name = str(l.title);
  if (!name || !CRAFT_CATEGORY[craft]) return null;
  const lat = num(a.lat) ?? num(a.clat);
  const lon = num(a.lon) ?? num(a.clon);
  const city = lat !== undefined && lon !== undefined ? nearestCity(lat, lon)?.name : str(a.city) || undefined;
  const web = /^https:\/\/[^\s]+$/i.test(str(a.website)) ? str(a.website) : undefined;
  const area = [str(a.suburb), city].filter(Boolean).join(", ");
  return {
    externalId: l.id,
    title: name,
    company: name,
    location: city ?? "India",
    city,
    description: `${CRAFT_CATEGORY[craft]}${area ? ` in ${area}` : ""}. Listed on OpenStreetMap.`,
    tags: proTags({ craft, ...(city ? { city } : {}), ...(web ? { web } : {}) }),
    postedAt: null,
    // Where OpenStreetMap lists it; the business's own website (tagged by its mappers) is carried as a fact.
    applyUrl: l.canonicalUrl,
    employerSite: false,
  };
}

/**
 * What the data gateway collected for Services from one source (recognised by its `attribution`), as postings: the gateway
 * answers a hundred at a time, so a few pages cover a search; a business shows once; the client's places are answered by
 * each business's own city. Nothing here fetches from the outside: collection is the gateway's, weekly or hourly, bounded.
 *
 * Only this source's own listings are asked for (WJ-1170): the pages used to hold every Services source's listings,
 * newest first, so Houzz's hundreds filled them and OpenStreetMap's plumbers and electricians never reached Find.
 * A source with no active gateway definition says it needs setup, never "nothing matched".
 */
async function readGateway(sourceId: string, gatewayName: string | ((sourceName: string) => boolean), name: string, queries: string[], places: string[], max: number | undefined, map: (l: GatewayListing) => (RawPosting & { city?: string }) | null, needsSetup: (m: string) => Error): Promise<Job[]> {
  const only = typeof gatewayName === "string" ? { sourceNames: [gatewayName] } : { sourceMatch: gatewayName };
  const rows = Math.min(1000, Math.max(500, max ?? 0));
  const out: Job[] = [];
  const seen = new Set<string>();
  for (const query of queries) {
    for (let offset = 0; offset < rows; offset += 100) {
      const g = await gatewayListings("services", { query, limit: 100, offset, ...only });
      if (!g.configured) throw needsSetup(`${name} listings come from the data gateway, which isn't set up on this deployment.`);
      if (g.active === 0) throw needsSetup(`${name} isn't being collected: the data gateway has no active source for it (Admin → Sources → Import).`);
      for (const l of g.results) {
        if (typeof gatewayName === "string" ? l.sourceName !== gatewayName : !gatewayName(l.sourceName)) continue;
        const raw = map(l);
        if (!raw || seen.has(raw.externalId)) continue;
        if (places.length && !(raw.city && places.some((p) => raw.city!.toLowerCase().includes(p) || p.includes(raw.city!.toLowerCase())))) continue;
        seen.add(raw.externalId);
        out.push(normalizePosting(sourceId, raw));
      }
      if (g.results.length < 100) break;
    }
  }
  return out;
}

const placesOf = (c: SearchCriteria) => c.locations.map((p) => p.trim().toLowerCase()).filter(Boolean);

/**
 * OpenStreetMap businesses for a client's words and places. The trade comes from the client's words; the place is the
 * nearest city of each business, so a business with no address still answers "Pune".
 */
export function fetchOsmBusinesses(c: SearchCriteria, needsSetup: (m: string) => Error): Promise<Job[]> {
  const crafts = craftsFor(c.query);
  return readGateway(OPENSTREETMAP, OSM_GATEWAY_NAME, "OpenStreetMap businesses", crafts.length ? crafts : [c.query], placesOf(c), c.maxResults, rawFromOsm, needsSetup);
}

/**
 * A Houzz professional the gateway collected, as a posting: what their own public profile states — name, the city of
 * their address (never the street or postcode), their description, the rating and review count Houzz shows, the
 * services they list and their own website. No phone or email. `null` for a record that isn't one of Houzz's service
 * categories (photographers, furniture and bedding shops are left out) or has no name.
 */
export function rawFromHouzz(l: GatewayListing): (RawPosting & { city?: string }) | null {
  const a = l.attributes;
  const name = str(l.title);
  const category = houzzCategoryOf(l.canonicalUrl);
  if (!name || !category) return null;
  const city = str(l.location).split(",")[0].trim() || undefined;
  const rating = num(a.rating);
  const reviews = num(a.reviews);
  const web = /^https:\/\/[^\s]+$/i.test(str(a.website)) ? str(a.website) : undefined;
  const services = str(a.services).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 8);
  return {
    externalId: l.id,
    title: name,
    company: name,
    location: city ?? "India",
    city,
    description: str(l.description) || `${category}${city ? ` in ${city}` : ""}. Listed on Houzz.`,
    tags: proTags({ cat: category, ...(city ? { city } : {}), ...(web ? { web } : {}), ...(services.length ? { skills: services } : {}), ...(rating !== undefined && rating > 0 && rating <= 5 ? { rating } : {}), ...(reviews !== undefined && reviews >= 0 ? { reviews } : {}) }),
    postedAt: null,
    // The business's Houzz profile; its own website (as it states it) is carried as a fact.
    applyUrl: l.canonicalUrl,
    employerSite: false,
  };
}

/**
 * A WedMeGood vendor the gateway collected, as a posting: what their own public profile states — name, city, description,
 * the rating and review count shown. The trade and city come from the page's breadcrumb. No phone, email or street.
 * `null` for a vendor that isn't a service (wear, jewellery, cards, venues...) or has no name or trail.
 */
export function rawFromWedMeGood(l: GatewayListing): (RawPosting & { city?: string }) | null {
  const a = l.attributes;
  const name = str(l.title);
  const v = wedmegoodVendorOf(str(a.breadcrumb));
  if (!name || !v) return null;
  const city = v.city || str(l.location).split(",").pop()?.trim() || undefined;
  const rating = num(a.rating);
  const reviews = num(a.reviews);
  return {
    externalId: l.id,
    title: name,
    company: name,
    location: city ?? "India",
    city,
    description: str(l.description) || `${v.trade}${city ? ` in ${city}` : ""}. Listed on WedMeGood.`,
    tags: proTags({ cat: "Wedding & events", skills: [v.trade], ...(city ? { city } : {}), ...(rating !== undefined && rating > 0 && rating <= 5 ? { rating } : {}), ...(reviews !== undefined && reviews > 0 ? { reviews: Math.round(reviews) } : {}) }),
    postedAt: null,
    // The vendor's WedMeGood profile.
    applyUrl: l.canonicalUrl,
    employerSite: false,
  };
}

/** WedMeGood vendors for a client's words and places (wedding and event services). */
export function fetchWedMeGoodVendors(c: SearchCriteria, needsSetup: (m: string) => Error): Promise<Job[]> {
  return readGateway(WEDMEGOOD, WEDMEGOOD_GATEWAY_NAME, "WedMeGood vendors", [c.query], placesOf(c), c.maxResults, rawFromWedMeGood, needsSetup);
}

/** Houzz professionals for a client's words and places (design, build and renovation work). */
export function fetchHouzzProfessionals(c: SearchCriteria, needsSetup: (m: string) => Error): Promise<Job[]> {
  return readGateway(HOUZZ, HOUZZ_GATEWAY_NAME, "Houzz professionals", [c.query], placesOf(c), c.maxResults, rawFromHouzz, needsSetup);
}

const humanize = (slug: string) => {
  const t = decodeURIComponent(slug).replace(/[-_]+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
};

/**
 * A business a directory lists (DIRECTORIES), as a posting: what its listing states — name, the city of its stated place,
 * the rating and review count shown — and the trade its page names, as this module's trade. `null` for a listing with no
 * name or a trade this module doesn't offer (a cake shop on a wedding site, say). Its own website is never taken from a
 * directory (some state a map link there); the listing's page on the directory opens.
 */
export function rawFromDirectory(d: DirectorySource, l: GatewayListing): (RawPosting & { city?: string }) | null {
  const a = l.attributes;
  const name = str(l.title);
  if (!name) return null;
  let words = "";
  if (d.trade === "crumb") {
    const crumbs = str(a.breadcrumb).split(/[>›]/).map((x) => x.trim()).filter(Boolean);
    words = [...crumbs].reverse().find((c) => directoryTradeOf(c)) ?? "";
  } else if (d.trade === "attribution") {
    words = /·\s*([^()]+?)\s*(\(|$)/.exec(l.sourceName)?.[1] ?? "";
  } else {
    try { words = humanize(new URL(l.canonicalUrl).pathname.split("/").filter(Boolean)[0] ?? ""); } catch { words = ""; }
  }
  const cat = (words && directoryTradeOf(words)) || d.fallback;
  if (!cat) return null;
  const parts = str(l.location).split(",").map((x) => x.trim()).filter((x) => x && !/^\d+$/.test(x));
  const city = (d.city === "first" ? parts[0] : parts[parts.length - 1]) || undefined;
  const rating = num(a.rating);
  const reviews = num(a.reviews);
  const label = d.label && words ? words : cat;
  return {
    externalId: l.id,
    title: name,
    company: name,
    location: city ?? d.geography[0],
    city,
    description: str(l.description) || `${label}${city ? ` in ${city}` : ""}. Listed on ${d.provider}.`,
    tags: proTags({ cat, ...(d.label && words ? { skills: [words] } : {}), ...(city ? { city } : {}), ...(rating !== undefined && rating > 0 && rating <= 5 ? { rating } : {}), ...(reviews !== undefined && reviews > 0 ? { reviews: Math.round(reviews) } : {}) }),
    postedAt: null,
    // The business's page on the directory.
    applyUrl: l.canonicalUrl,
    employerSite: false,
  };
}

/** Whether a gateway listing's source is one of this directory's definitions. */
export const directoryOf = (d: DirectorySource) => (sourceName: string) => (d.family ? sourceName.startsWith(`${d.gatewayName} · `) : sourceName === d.gatewayName);

/** One directory's businesses for a client's words and places. */
export function fetchDirectory(d: DirectorySource, c: SearchCriteria, needsSetup: (m: string) => Error): Promise<Job[]> {
  return readGateway(d.id, directoryOf(d), d.name, [c.query], placesOf(c), c.maxResults, (l) => rawFromDirectory(d, l), needsSetup);
}

/**
 * Fetch one Talent & Services source. Under the E2E fixture only the WonderWorks pros source is real (the test's own
 * listings); outside sources answer nothing.
 */
export async function runServicesSource(s: SourceRecord, c: SearchCriteria, needsSetup: (m: string) => Error = (m) => new Error(m)): Promise<{ jobs: Job[]; warnings: string[] }> {
  if (fixtureJobsOn() && s.id !== WONDERSTAR_SERVICES) return { jobs: [], warnings: [] };
  switch (s.id) {
    case WONDERSTAR_SERVICES: {
      const { openServicePosts } = await import("./listings");
      // The client's words and places narrow pros' listings, as every source's postings (finish).
      const raws: RawPosting[] = (await openServicePosts()).map(({ posting, org }) => ({
        externalId: posting.id,
        title: posting.title,
        company: org.name,
        location: posting.location,
        remote: posting.workMode === "remote",
        description: posting.description,
        tags: [posting.terms.category ?? "", ...(posting.terms.skills ?? [])].filter(Boolean),
        postedAt: posting.updatedAt,
        // A quote is requested in WonderWorks; this is where the listing lives.
        applyUrl: new URL(`/app/m/services?listing=${posting.id}`, siteUrl().origin).toString(),
        employerSite: true,
        applyPath: "platform" as const,
      }));
      return { jobs: finish(WONDERSTAR_SERVICES, raws, c), warnings: [] };
    }
    case FREELANCER_EXPERTS:
      return { jobs: await fetchFreelancerExperts(c), warnings: [] };
    case OPENSTREETMAP:
      return { jobs: await fetchOsmBusinesses(c, needsSetup), warnings: [] };
    case HOUZZ:
      return { jobs: await fetchHouzzProfessionals(c, needsSetup), warnings: [] };
    case WEDMEGOOD:
      return { jobs: await fetchWedMeGoodVendors(c, needsSetup), warnings: [] };
    default: {
      const d = DIRECTORIES.find((x) => x.id === s.id);
      if (d) return { jobs: await fetchDirectory(d, c, needsSetup), warnings: [] };
      throw new Error("No connector");
    }
  }
}
