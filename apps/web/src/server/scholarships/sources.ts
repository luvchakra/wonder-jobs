/**
 * The Scholarships & Projects module's own WorksLake sources: a separate dataset (module = 'scholarships'), so none of
 * these ever answers another module's search and none of theirs ever answers this one
 * (server/jobslake/registry.ts::listSources).
 *
 * Real sources with documented reuse rights only (docs/WONDERWORKS_PLATFORM.md, "where real listings come from"):
 * - WonderWorks organisations: scholarships and projects posted in a WonderWorks workspace.
 * - Grants.gov: its public search API (`search2`, no key), only opportunities open to individuals (eligibility 21)
 *   that read as being for students (scholarship, fellowship, student, education, training, research). Its terms ask
 *   for the notice `GRANTS_GOV_NOTICE` next to its listings.
 * - Devpost: its public hackathon list (open hackathons only), as projects with their submission deadline and prizes.
 * - Unstop: its public opportunity list (scholarships, hackathons, competitions for Indian students); paid ones are left out.
 * - EU Funding & Tenders: the portal's search API (public key SEDIA), open fellowship calls only (MSCA, ERA).
 * - Opportunity Desk, Scholars4Dev, Opportunities for Africans and Mladiinfo: their public WordPress RSS feeds (one post, one opportunity, its stated deadline).
 * - HackerEarth: its public challenge list (ongoing and upcoming hackathons).
 * - Scholarships Corner, Scholarship Union, Scholarship Region, OYA Opportunities, Opportunities Corners, Youth
 *   Opportunities Hub and Scholarships in India (2026-11-29): more WordPress RSS feeds, each with its own category and
 *   title filters (internships, jobs and conferences belong to other modules) and, where posts state no deadline, a
 *   maximum age (`Feed`).
 * - Contests and challenges with public lists (2026-11-29): CodeChef, Codeforces, LeetCode, CTFtime, EvalAI, Zindi,
 *   Hack Club and HackerRank, each closing on its stated day (start, or end for a running one) and linked to its own page.
 * - Devfolio: hackathons open for applications in India (the public search its site uses).
 * - Kaggle: its API's open competitions — needs KAGGLE_API_TOKEN, or the older KAGGLE_USERNAME + KAGGLE_KEY ("Needs setup" without).
 * - Simpler.Grants.gov: the newer Grants.gov search API (needs SIMPLER_GRANTS_API_KEY), opportunities open to individuals
 *   that read as being for students, with their summaries.
 * - clist.by: upcoming programming contests on about 200 platforms (needs CLIST_USERNAME + CLIST_API_KEY; terms pending).
 * Devpost, Unstop and EU Funding & Tenders are live with "terms pending" (CLAUDE.md, "Finding data sources"): the
 * owner confirms their terms later; `statusReason` says what to confirm.
 * - Partner uploads arrive through the WorksLake gateway's own source (`works_gateway_scholarships`,
 *   server/jobslake/gatewaySources.ts), activated by an admin.
 * Looked at, not added (2026-11-01): India's National Scholarship Portal, Buddy4Study, Fastweb and Scholarships.com
 * publish no open API or feed (see docs/EXTERNAL_DATA_SOURCES.md); Google Summer of Code's API has no current programme.
 */
import type { Job } from "@/domain/jobs/types";
import { PROTOCOL_VERSION } from "@/domain/jobslake/protocol";
import { finish, getJson, type SearchCriteria } from "@/server/jobs/providers";
import type { RawPosting } from "@/services/jobs/normalize";
import { fixtureJobsOn } from "@/server/jobslake/e2eFixture";
import { DEFAULT_LIMITS, type SourceRecord } from "@/server/jobslake/types";
import { siteUrl } from "@/lib/siteUrl";
import { kaggleAuthorization, platformKey } from "@/server/jobslake/platformKeys";

const EPOCH = "2026-11-01T00:00:00.000Z";
const FEED_CAPS = ["Search", "Freshness", "Apply URL"];

function source(p: Pick<SourceRecord, "id" | "name" | "provider" | "category" | "geography" | "description"> & Partial<SourceRecord>): SourceRecord {
  return { protocolVersion: PROTOCOL_VERSION, status: "active", roleFamilies: [], config: { kind: "builtin" }, limits: DEFAULT_LIMITS, builtin: true, createdAt: EPOCH, updatedAt: EPOCH, accessStrategy: "official_api", capabilities: FEED_CAPS, jobTypes: [], module: "scholarships", ...p };
}

export const WONDERSTAR_SCHOLARSHIPS = "schol_wonderstar";
export const GRANTS_GOV = "schol_grants_gov";
export const DEVPOST = "schol_devpost";
export const UNSTOP = "schol_unstop";
export const EU_FELLOWSHIPS = "schol_eu_msca";
export const KAGGLE = "schol_kaggle";
export const DEVFOLIO = "schol_devfolio";
export const OPPORTUNITY_DESK = "schol_opportunity_desk";
export const SCHOLARS4DEV = "schol_scholars4dev";
export const OPPORTUNITIES_FOR_AFRICANS = "schol_opportunities_for_africans";
export const MLADIINFO = "schol_mladiinfo";
export const HACKEREARTH = "schol_hackerearth";
export const SIMPLER_GRANTS = "schol_simpler_grants";
export const CLIST = "schol_clist";
export const SCHOLARSHIPS_CORNER = "schol_scholarships_corner";
export const SCHOLARSHIP_UNION = "schol_scholarship_union";
export const SCHOLARSHIP_REGION = "schol_scholarship_region";
export const OYA_OPPORTUNITIES = "schol_oya";
export const OPPORTUNITIES_CORNERS = "schol_opportunities_corners";
export const YOUTH_OPPORTUNITIES_HUB = "schol_youth_opportunities_hub";
export const SCHOLARSHIPS_IN_INDIA = "schol_scholarships_in_india";
export const CODECHEF = "schol_codechef";
export const CODEFORCES = "schol_codeforces";
export const LEETCODE = "schol_leetcode";
export const CTFTIME = "schol_ctftime";
export const EVALAI = "schol_evalai";
export const ZINDI = "schol_zindi";
export const HACK_CLUB = "schol_hack_club";
export const HACKERRANK = "schol_hackerrank";

/** Scholarship blogs' public WordPress RSS feeds: each post names one opportunity and states its deadline. */
/**
 * A feed's own filters (2026-11-29): `keep` / `skip` test the post's first (main) category, `skipTitle` its title —
 * internships, jobs and conferences belong to other modules. `maxAgeDays` drops a post that states no deadline once it
 * is that old, so an undated opportunity that has probably closed isn't kept.
 */
interface Feed { url: string; name: string; keep?: RegExp; skip?: RegExp; skipTitle?: RegExp; maxAgeDays?: number }
const OFF_TOPIC = /\b(internships?|jobs?|vacanc(y|ies)|recruitment|graduate (trainee|programme|program)|learnerships?|conferences?|summits?|forums?|online courses?)\b/i;
const FEEDS: Record<string, Feed> = {
  [OPPORTUNITY_DESK]: { url: "https://opportunitydesk.org/category/fellowships-and-scholarships/feed/", name: "Opportunity Desk" },
  [SCHOLARS4DEV]: { url: "https://www.scholars4dev.com/feed/", name: "Scholars4Dev" },
  [OPPORTUNITIES_FOR_AFRICANS]: { url: "https://www.opportunitiesforafricans.com/feed/", name: "Opportunities for Africans" },
  [MLADIINFO]: { url: "https://mladiinfo.eu/feed/", name: "Mladiinfo" },
  [SCHOLARSHIPS_CORNER]: { url: "https://scholarshipscorner.website/feed/", name: "Scholarships Corner", skip: /blog|guideline|conference|internship/i, skipTitle: OFF_TOPIC, maxAgeDays: 60 },
  [SCHOLARSHIP_UNION]: { url: "https://scholarshipunion.com/feed/", name: "Scholarship Union", skip: /online course/i, skipTitle: OFF_TOPIC, maxAgeDays: 60 },
  [SCHOLARSHIP_REGION]: { url: "https://www.scholarshipregion.com/feed/", name: "Scholarship Region", keep: /scholarship|fellowship/i, skipTitle: OFF_TOPIC, maxAgeDays: 45 },
  [OYA_OPPORTUNITIES]: { url: "https://oyaop.com/feed/", name: "OYA Opportunities", keep: /scholarship|fellowship|competition|award|exchange/i, skipTitle: OFF_TOPIC, maxAgeDays: 45 },
  [OPPORTUNITIES_CORNERS]: { url: "https://opportunitiescorners.com/feed/", name: "Opportunities Corners", skip: /conference|internship|training|job/i, skipTitle: OFF_TOPIC, maxAgeDays: 45 },
  [YOUTH_OPPORTUNITIES_HUB]: { url: "https://www.youthopportunitieshub.com/feed/", name: "Youth Opportunities Hub", keep: /scholarship|fellowship|bursar|competition|award|grant/i, skipTitle: OFF_TOPIC, maxAgeDays: 45 },
  [SCHOLARSHIPS_IN_INDIA]: { url: "https://www.scholarshipsinindia.com/feed/", name: "Scholarships in India", skipTitle: OFF_TOPIC, maxAgeDays: 60 },
};

/** Kaggle's token (or the older username + key), from the deployment or Admin → Keys (`kaggleAuthorization`). */
const kaggleAvailable = () => !!kaggleAuthorization();
const simplerGrantsAvailable = () => !!platformKey("SIMPLER_GRANTS_API_KEY");
const clistAvailable = () => !!(platformKey("CLIST_USERNAME") && platformKey("CLIST_API_KEY"));
const SIMPLER_GRANTS_SETUP = "SIMPLER_GRANTS_API_KEY (free, self-serve via Login.gov at simpler.grants.gov/developers; it stops working after 30 days unused), set in Admin → Keys";
const CLIST_SETUP = "CLIST_USERNAME and CLIST_API_KEY (free: log in at clist.by, then API → your key), set in Admin → Keys";

/** Required by Grants.gov's API terms next to its data. */
export const GRANTS_GOV_NOTICE = "This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services.";

export const SCHOLARSHIP_SOURCES: SourceRecord[] = [
  source({ id: WONDERSTAR_SCHOLARSHIPS, name: "WonderWorks organisations", provider: "WonderWorks", category: "portal", geography: ["global"], description: "Scholarships and projects organisations post on WonderWorks." }),
  source({ id: GRANTS_GOV, name: "Grants.gov (open to individuals)", provider: "Grants.gov", category: "portal", geography: ["global"], description: "US federal funding opportunities open to individuals, from Grants.gov's public search API." }),
  source({ id: DEVPOST, name: "Devpost hackathons", provider: "Devpost", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: Devpost's public hackathon JSON is unauthenticated but its terms don't state reuse; confirm with Devpost", description: "Open hackathons (student-friendly projects with prizes) from Devpost's public hackathon list." }),
  source({ id: UNSTOP, name: "Unstop scholarships and competitions", provider: "Unstop", category: "aggregator", geography: ["IN"], statusReason: "terms pending: Unstop's public opportunity API has no published reuse terms; confirm with Unstop", description: "Open scholarships, hackathons and competitions for Indian students from Unstop's public opportunity list; paid ones are left out." }),
  source({ id: EU_FELLOWSHIPS, name: "EU Funding & Tenders: MSCA fellowships", provider: "European Commission", category: "portal", geography: ["global", "EU"], statusReason: "terms pending: the Funding & Tenders search API (public key SEDIA) is open, reuse under the Commission's reuse policy (CC BY 4.0) to confirm for this endpoint", description: "Open Marie Skłodowska-Curie fellowships for researchers from the EU Funding & Tenders portal's search API." }),
  source({ id: OPPORTUNITY_DESK, name: "Opportunity Desk scholarships and fellowships", provider: "Opportunity Desk", category: "aggregator", geography: ["global"], statusReason: "terms pending: Opportunity Desk's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Scholarships and fellowships from Opportunity Desk's public RSS feed, each with the deadline its post states." }),
  source({ id: SCHOLARS4DEV, name: "Scholars4Dev scholarships", provider: "Scholars4Dev", category: "aggregator", geography: ["global"], statusReason: "terms pending: Scholars4Dev's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "International scholarships from Scholars4Dev's public RSS feed, each with the deadline its post states." }),
  source({ id: DEVFOLIO, name: "Devfolio hackathons", provider: "Devfolio", category: "aggregator", geography: ["IN"], statusReason: "terms pending: Devfolio's public hackathon search (the one its site uses) has no published reuse terms; confirm with Devfolio", description: "Hackathons open for applications in India from Devfolio, each with its registration deadline." }),
  source({ id: OPPORTUNITIES_FOR_AFRICANS, name: "Opportunities for Africans", provider: "Opportunities for Africans", category: "aggregator", geography: ["global"], statusReason: "terms pending: the site's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Scholarships, fellowships and programmes for young Africans from the site's public RSS feed, each with the deadline its post states." }),
  source({ id: MLADIINFO, name: "Mladiinfo scholarships and opportunities", provider: "Mladiinfo", category: "aggregator", geography: ["global", "EU"], statusReason: "terms pending: Mladiinfo's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Scholarships, competitions and youth opportunities from Mladiinfo's public RSS feed, each with the deadline its post states." }),
  source({ id: HACKEREARTH, name: "HackerEarth hackathons", provider: "HackerEarth", category: "aggregator", geography: ["global", "IN"], statusReason: "terms pending: HackerEarth's public challenge list (the one its browser extension reads) has no published reuse terms; confirm with HackerEarth", description: "Hackathons and challenges open or starting soon on HackerEarth, each closing when its submissions end." }),
  source({ id: KAGGLE, name: "Kaggle competitions", provider: "Kaggle", category: "aggregator", geography: ["global", "remote"], secretRef: "env:KAGGLE", description: "Open Kaggle competitions (data-science projects with prizes) from Kaggle's public API. Needs KAGGLE_API_TOKEN (free: kaggle.com → Settings → API → Generate New Token), or the older KAGGLE_USERNAME + KAGGLE_KEY, set in Admin → Keys." }),
  source({ id: SIMPLER_GRANTS, name: "Simpler.Grants.gov (open to individuals)", provider: "Simpler.Grants.gov", category: "portal", geography: ["global"], secretRef: "env:SIMPLER_GRANTS_API_KEY", description: `US federal funding opportunities open to individuals, with their summaries, from the Simpler.Grants.gov API. Needs ${SIMPLER_GRANTS_SETUP}.` }),
  source({ id: CLIST, name: "clist.by programming contests", provider: "clist.by", category: "aggregator", geography: ["global", "remote", "IN"], secretRef: "env:CLIST", statusReason: "terms pending: clist.by's API terms of service (clist.by/api/v4/terms/) for showing its contest list; confirm with clist.by", description: `Upcoming programming contests on about 200 platforms (Codeforces, CodeChef, LeetCode, AtCoder and more) from the clist.by API. Needs ${CLIST_SETUP}.` }),
  source({ id: SCHOLARSHIPS_CORNER, name: "Scholarships Corner", provider: "Scholarships Corner", category: "aggregator", geography: ["global"], statusReason: "terms pending: Scholarships Corner's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "International scholarships and fellowships from Scholarships Corner's public RSS feed, each with the deadline its post states." }),
  source({ id: SCHOLARSHIP_UNION, name: "Scholarship Union", provider: "Scholarship Union", category: "aggregator", geography: ["global"], statusReason: "terms pending: Scholarship Union's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Fully funded scholarships and fellowships worldwide from Scholarship Union's public RSS feed, each with the deadline its post states." }),
  source({ id: SCHOLARSHIP_REGION, name: "Scholarship Region", provider: "Scholarship Region", category: "aggregator", geography: ["global"], statusReason: "terms pending: Scholarship Region's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Master's and PhD scholarships and fellowships from Scholarship Region's public RSS feed." }),
  source({ id: OYA_OPPORTUNITIES, name: "OYA Opportunities", provider: "OYA Opportunities", category: "aggregator", geography: ["global"], statusReason: "terms pending: OYA Opportunities' public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Scholarships, fellowships, competitions and exchange programmes from OYA Opportunities' public RSS feed." }),
  source({ id: OPPORTUNITIES_CORNERS, name: "Opportunities Corners", provider: "Opportunities Corners", category: "aggregator", geography: ["global"], statusReason: "terms pending: Opportunities Corners' public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Fully funded scholarships, exchange programmes and summer schools from Opportunities Corners' public RSS feed." }),
  source({ id: YOUTH_OPPORTUNITIES_HUB, name: "Youth Opportunities Hub", provider: "Youth Opportunities Hub", category: "aggregator", geography: ["global", "ZA"], statusReason: "terms pending: Youth Opportunities Hub's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Bursaries, scholarships and fellowships (many in South Africa) from Youth Opportunities Hub's public RSS feed, each with the closing date its post states." }),
  source({ id: SCHOLARSHIPS_IN_INDIA, name: "Scholarships in India", provider: "ScholarshipsInIndia.com", category: "aggregator", geography: ["IN"], statusReason: "terms pending: ScholarshipsInIndia.com's public RSS feed; reuse of post summaries not stated, confirm with the site", description: "Scholarships for students in India (state, CSR and foundation schemes) from ScholarshipsInIndia.com's public RSS feed." }),
  source({ id: CODECHEF, name: "CodeChef contests", provider: "CodeChef", category: "aggregator", geography: ["IN", "global", "remote"], statusReason: "terms pending: CodeChef's public contest list (the one its site reads) has no published reuse terms; confirm with CodeChef", description: "Running and upcoming CodeChef programming contests, each closing when it starts or ends." }),
  source({ id: CODEFORCES, name: "Codeforces contests", provider: "Codeforces", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: Codeforces' public API (codeforces.com/apiHelp) is open without a key; reuse of its contest list to confirm with Codeforces", description: "Upcoming Codeforces programming contests from its public API, each closing when it starts." }),
  source({ id: LEETCODE, name: "LeetCode contests", provider: "LeetCode", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: LeetCode's public contest list (the one its site reads) has no published reuse terms; confirm with LeetCode", description: "LeetCode's upcoming weekly and biweekly contests, each closing when it starts." }),
  source({ id: CTFTIME, name: "CTFtime security competitions", provider: "CTFtime", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: CTFtime's public API (ctftime.org/api) is open without a key; reuse of its event list to confirm with CTFtime", description: "Upcoming capture-the-flag cybersecurity competitions open to everyone, students or schools, from CTFtime's public API." }),
  source({ id: EVALAI, name: "EvalAI challenges", provider: "EvalAI", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: EvalAI's public challenge list is open without a key; reuse to confirm with EvalAI (CloudCV)", description: "Running AI and machine-learning research challenges on EvalAI, each closing when submissions end." }),
  source({ id: ZINDI, name: "Zindi data science challenges", provider: "Zindi", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: Zindi's public competition list (the one its site reads) has no published reuse terms; confirm with Zindi", description: "Open Zindi data-science and AI challenges with prizes, each closing when it ends; restricted and invite-only ones are left out." }),
  source({ id: HACK_CLUB, name: "Hack Club hackathons", provider: "Hack Club", category: "aggregator", geography: ["global"], statusReason: "terms pending: Hack Club's public hackathon list (hackathons.hackclub.com/api) is open; reuse to confirm with Hack Club", description: "Upcoming hackathons for high-school and college students listed by Hack Club, each closing when it starts." }),
  source({ id: HACKERRANK, name: "HackerRank hackathons", provider: "HackerRank", category: "aggregator", geography: ["global", "remote"], statusReason: "terms pending: HackerRank's public contest list (the one its site reads) has no published reuse terms; confirm with HackerRank", description: "Upcoming and running HackerRank hackathons and contests, each closing when it ends." }),
];

export function scholarshipSourceAvailable(s: SourceRecord): boolean {
  if (fixtureJobsOn()) return true;
  if (s.id === KAGGLE) return kaggleAvailable();
  if (s.id === SIMPLER_GRANTS) return simplerGrantsAvailable();
  if (s.id === CLIST) return clistAvailable();
  return SCHOLARSHIP_SOURCES.some((x) => x.id === s.id);
}

interface GrantsHit {
  id: string;
  number: string;
  title: string;
  agency: string;
  openDate: string;
  closeDate: string;
  oppStatus: string;
}

/** "05/01/2028" → "2028-05-01"; anything else → undefined. */
export function usDate(s: string | undefined): string | undefined {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s ?? "");
  return m ? `${m[3]}-${m[1]}-${m[2]}` : undefined;
}

const FOR_STUDENTS = /\b(scholar\w*|fellow\w*|students?|education\w*|training|trainees?|research\w*|internships?|graduate|undergraduate|doctoral|youth)\b/i;

/** A Grants.gov hit as a posting: only what it states (agency, number, dates), linking to its official page. */
export function rawFromGrants(h: GrantsHit): RawPosting | null {
  if (!FOR_STUDENTS.test(h.title)) return null;
  const deadline = usDate(h.closeDate);
  return {
    externalId: h.id,
    title: h.title.replace(/\s+/g, " ").trim(),
    company: h.agency || NO_PROVIDER,
    location: "United States",
    remote: false,
    description: `Funding opportunity ${h.number} from ${h.agency}, ${h.oppStatus === "forecasted" ? "forecasted" : "open"} on Grants.gov. Eligibility, award and documents are in the official notice.`,
    tags: [],
    ...(usDate(h.openDate) ? { postedAt: `${usDate(h.openDate)}T00:00:00.000Z` } : {}),
    applyUrl: `https://www.grants.gov/search-results-detail/${encodeURIComponent(h.id)}`,
    employerSite: true,
    attributes: { kind: "scholarship", ...(deadline ? { deadline } : {}), currency: "USD", officialUrl: `https://www.grants.gov/search-results-detail/${encodeURIComponent(h.id)}`, notice: GRANTS_GOV_NOTICE },
  };
}

export async function fetchGrantsGov(c: SearchCriteria): Promise<Job[]> {
  const res = await fetch("https://api.grants.gov/v1/api/search2", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ keyword: c.query.slice(0, 100), oppStatuses: "posted|forecasted", eligibilities: "21", rows: 100 }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`api.grants.gov responded ${res.status}`);
  const body = (await res.json()) as { errorcode?: number; msg?: string; data?: { oppHits?: GrantsHit[] } };
  if (body.errorcode) throw new Error(body.msg || "Grants.gov refused the search");
  return finish(GRANTS_GOV, (body.data?.oppHits ?? []).flatMap((h) => rawFromGrants(h) ?? []), c);
}

/**
 * WorksLake's pipeline needs an organisation on every non-event listing ("Unknown company" is dropped), so a listing
 * whose source names no provider carries this placeholder through it; `search.ts::outside` turns it back into "" so the
 * source's name never shows as the provider.
 */
export const NO_PROVIDER = "Provider not stated";

const day = (iso: string | undefined | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined);
const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();

// ---- Devpost --------------------------------------------------------------------------------------------------

interface DevpostHackathon {
  id: number;
  title: string;
  url: string;
  organization_name?: string;
  submission_period_dates?: string;
  prize_amount?: string;
  themes?: { name: string }[];
  displayed_location?: { location?: string };
  open_state?: string;
}

/** "Oct 01 - Nov 12, 2026" or "Dec 15, 2026 - Jan 10, 2027" → the end date, "2026-11-12". */
export function devpostEnd(dates: string | undefined): string | undefined {
  const end = (dates ?? "").split(" - ").pop()?.trim();
  if (!end || !/\d{4}$/.test(end)) return undefined;
  const t = Date.parse(`${end} 00:00:00 UTC`);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined;
}

export function rawFromDevpost(h: DevpostHackathon): RawPosting | null {
  if (h.open_state && h.open_state !== "open") return null;
  const deadline = devpostEnd(h.submission_period_dates);
  const prize = plain(h.prize_amount ?? "");
  const online = /online/i.test(h.displayed_location?.location ?? "");
  const themes = (h.themes ?? []).map((t) => t.name).filter(Boolean);
  return {
    externalId: String(h.id),
    title: h.title,
    company: h.organization_name || NO_PROVIDER,
    location: online ? "Online" : (h.displayed_location?.location ?? ""),
    remote: online,
    description: [`Hackathon on Devpost${themes.length ? ` (${themes.join(", ")})` : ""}.`, prize && prize !== "$0" ? `Prizes: ${prize}.` : "", h.submission_period_dates ? `Submissions: ${h.submission_period_dates}.` : ""].filter(Boolean).join(" "),
    tags: themes,
    applyUrl: h.url,
    employerSite: true,
    attributes: { kind: "project", ...(deadline ? { deadline } : {}), officialUrl: h.url, fields: themes.join("; "), currency: "USD" },
  };
}

export async function fetchDevpost(c: SearchCriteria): Promise<Job[]> {
  const q = c.query.trim() ? `&search=${encodeURIComponent(c.query.trim().slice(0, 80))}` : "";
  const pages = await Promise.all([1, 2, 3, 4, 5].map((p, i) => getJson<{ hackathons: DevpostHackathon[] }>(`https://devpost.com/api/hackathons?status[]=open&page=${p}${q}`).catch((e) => (i === 0 ? Promise.reject(e) : { hackathons: [] }))));
  return finish(DEVPOST, pages.flatMap((p) => p.hackathons ?? []).flatMap((h) => rawFromDevpost(h) ?? []), c);
}

// ---- Unstop ---------------------------------------------------------------------------------------------------

interface UnstopOpportunity {
  id: number;
  title: string;
  type: string;
  seo_url: string;
  details?: string;
  region?: string;
  isPaid?: boolean;
  status?: string;
  regn_open?: number;
  end_date?: string;
  updated_at?: string;
  organisation?: { name?: string };
  filters?: { name: string; type: string }[];
  required_skills?: { skill_name?: string; skill?: string }[];
  regnRequirements?: { end_regn_dt?: string };
}

/** Unstop's "eligible" filters ("College Students", "School Students"…) as the levels they name. */
export function unstopLevels(filters: UnstopOpportunity["filters"]): string {
  const names = (filters ?? []).filter((f) => f.type === "eligible").map((f) => f.name.toLowerCase());
  const out = new Set<string>();
  for (const n of names) {
    if (/school/.test(n)) out.add("school");
    if (/undergrad|college|engineering students|graduate students/.test(n) && !/post/.test(n)) out.add("ug");
    if (/post ?grad|mba|master/.test(n)) out.add("pg");
    if (/ph\.?d|research/.test(n)) out.add("phd");
  }
  return ["school", "ug", "pg", "phd"].filter((l) => out.has(l)).join(";");
}

/** An open Unstop listing as a posting; a paid one (it charges to take part) or one closed for registration is left out. */
export function rawFromUnstop(o: UnstopOpportunity): RawPosting | null {
  if (o.isPaid || o.regn_open === 0 || (o.status && o.status !== "LIVE")) return null;
  const deadline = day(o.regnRequirements?.end_regn_dt) ?? day(o.end_date);
  const online = o.region === "online";
  const skills = (o.required_skills ?? []).map((s) => s.skill_name ?? s.skill ?? "").filter(Boolean).slice(0, 10);
  const levels = unstopLevels(o.filters);
  return {
    externalId: String(o.id),
    title: o.title,
    company: o.organisation?.name || NO_PROVIDER,
    location: online ? "Online" : "India",
    remote: online,
    description: o.details ?? "",
    tags: skills,
    ...(day(o.updated_at) ? { postedAt: `${day(o.updated_at)}T00:00:00.000Z` } : {}),
    applyUrl: o.seo_url,
    employerSite: false,
    attributes: { kind: o.type === "scholarships" ? "scholarship" : "project", ...(deadline ? { deadline } : {}), officialUrl: o.seo_url, ...(levels ? { levels } : {}), region: "India", currency: "INR" },
  };
}

export async function fetchUnstop(c: SearchCriteria): Promise<Job[]> {
  const kinds = ["scholarships", "hackathons", "competitions"];
  const q = c.query.trim() ? `&searchTerm=${encodeURIComponent(c.query.trim().slice(0, 80))}` : "";
  const lists = await Promise.all(kinds.map((k, i) => getJson<{ data: { data: UnstopOpportunity[] } }>(`https://unstop.com/api/public/opportunity/search-result?opportunity=${k}&page=1&per_page=60&oppstatus=open${q}`).catch((e) => (i === 0 ? Promise.reject(e) : { data: { data: [] } }))));
  return finish(UNSTOP, lists.flatMap((l) => l.data?.data ?? []).flatMap((o) => rawFromUnstop(o) ?? []), c);
}

// ---- EU Funding & Tenders: MSCA fellowships -------------------------------------------------------------------

interface SediaResult {
  url: string;
  metadata?: Record<string, string[] | undefined>;
}

/** An open MSCA fellowship call as a posting: individuals (researchers) apply; deadline from the call itself. */
export function rawFromSedia(r: SediaResult): RawPosting | null {
  const m = r.metadata ?? {};
  const title = m.title?.[0] ?? m.callTitle?.[0] ?? "";
  const id = m.identifier?.[0] ?? "";
  if (!id || !/fellowship/i.test(title)) return null;
  const deadline = day(m.deadlineDate?.[0]);
  const url = `https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/${encodeURIComponent(id)}`;
  return {
    externalId: id,
    title,
    company: "European Commission",
    location: "Europe",
    remote: false,
    description: `${title} (${id}), a call on the EU Funding & Tenders portal. Eligibility, award and documents are in the call's official page.`,
    tags: ["Research"],
    applyUrl: url,
    employerSite: true,
    attributes: { kind: "scholarship", ...(deadline ? { deadline } : {}), officialUrl: url, levels: /postdoc/i.test(title) ? "phd" : "pg;phd", currency: "EUR" },
  };
}

export async function fetchEuFellowships(c: SearchCriteria): Promise<Job[]> {
  const form = new FormData();
  form.append("query", new Blob([JSON.stringify({ bool: { must: [{ terms: { type: ["1", "2", "8"] } }, { terms: { status: ["31094501", "31094502"] } }] } })], { type: "application/json" }));
  form.append("languages", new Blob([JSON.stringify(["en"])], { type: "application/json" }));
  const res = await fetch("https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=SEDIA&text=MSCA%20fellowships&pageSize=50&pageNumber=1", { method: "POST", body: form, headers: { accept: "application/json", "user-agent": "WonderWorksBot/1.0 (+https://wonderjobs.app)" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`api.tech.ec.europa.eu responded ${res.status}`);
  const body = (await res.json()) as { results?: SediaResult[] };
  const seen = new Set<string>();
  const raws = (body.results ?? []).flatMap((r) => {
    const raw = rawFromSedia(r);
    if (!raw || seen.has(raw.externalId)) return [];
    seen.add(raw.externalId);
    return [raw];
  });
  return finish(EU_FELLOWSHIPS, raws, c);
}

// ---- Scholarship blogs' RSS feeds -----------------------------------------------------------------------------

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
const entity = (x: string) => x.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const tag = (item: string, name: string) => entity(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(item)?.[1] ?? "").trim();

/**
 * The deadline a post states: "Deadline: December 14, 2026" / "Deadline: 15 Jan 2027 (annual)", and (2026-11-29) "the
 * deadline is December 2, 2026", "last date to apply is January 8, 2027", "Closing date: 1st December 2026" → ISO day.
 * "Unspecified", a date without a year, or none → undefined.
 */
export function statedDeadline(text: string): string | undefined {
  const date = `((?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})[a-z]*\\.?,?\\s+\\d{4})|(?:(?:${MONTHS})[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}))`;
  const m = new RegExp(`(?:deadline|closing date|last date)[^.\\n]{0,50}?\\b${date}`, "i").exec(text);
  if (!m) return undefined;
  const t = Date.parse(`${m[1].replace(/,/g, "").replace(/(\d)(st|nd|rd|th)\b/i, "$1")} 00:00:00 UTC`);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined;
}

/** "X Scholarship at Sciences Po 2027 (Fully-funded)" → "Sciences Po"; otherwise `fallback` (never the feed's name). */
export function providerFromTitle(title: string, fallback: string): string {
  const m = /\b(?:at|by|from)\s+(?:the\s+)?(.+?)(?:\s+(?:spring|summer|fall|autumn|winter))?(?:\s+\d{4}(?:[–/-]\d{2,4})?)?(?:\s*\(.*\))?\s*$/i.exec(title);
  const name = m?.[1]?.trim();
  return name && name.length >= 3 && name.length <= 80 ? name : fallback;
}

/** One RSS item as a posting, or null for a round-up post ("Top 10 scholarships…") that names no single opportunity. */
export function rawFromFeedItem(item: string): RawPosting | null {
  const title = tag(item, "title");
  const link = tag(item, "link");
  if (!title || !/^https:\/\//.test(link) || /^(top\s+)?\d+\+?\s|^(fully[- ]funded\s+)?(international\s+)?scholarships\s+(for|in)\b|\blist of\b|\bround-?up\b/i.test(title)) return null;
  const html = tag(item, "content:encoded") || tag(item, "description");
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const deadline = statedDeadline(text);
  const pub = Date.parse(tag(item, "pubDate"));
  // The post's opening "Deadline: …" is kept as the deadline, not repeated as the first words of the description.
  const body = text.replace(/^\s*deadline[^:\n]{0,30}:\s*(?:[A-Za-z]+\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]+\.?,?\s+\d{4}|unspecified|ongoing|varies|rolling|open)\s*(?:\([^)]*\))?\s*/i, "");
  return {
    externalId: link,
    title,
    company: providerFromTitle(title, NO_PROVIDER),
    location: "",
    remote: false,
    description: body.slice(0, 3000),
    tags: [],
    ...(Number.isFinite(pub) ? { postedAt: new Date(pub).toISOString() } : {}),
    applyUrl: link,
    employerSite: false,
    attributes: { kind: /\bfellowship|\bscholar/i.test(title) || !isProjectLike(title) ? "scholarship" : "project", ...(deadline ? { deadline } : {}), officialUrl: link },
  };
}
const isProjectLike = (t: string) => /\b(hackathon|challenge|competition|project)\b/i.test(t);

/** A feed's own filters (`Feed`): its main category, its title, and how old an undated post may be. */
export function keepFeedItem(feed: Pick<Feed, "keep" | "skip" | "skipTitle" | "maxAgeDays">, item: string, raw: RawPosting, now = Date.now()): boolean {
  const first = tag(item, "category");
  if (feed.keep && !feed.keep.test(first)) return false;
  if (feed.skip?.test(first)) return false;
  if (feed.skipTitle?.test(raw.title)) return false;
  const deadline = (raw.attributes as Record<string, unknown> | undefined)?.deadline;
  if (feed.maxAgeDays && !deadline) {
    const posted = Date.parse(String(raw.postedAt ?? ""));
    if (!Number.isFinite(posted) || now - posted > feed.maxAgeDays * 86_400_000) return false;
  }
  return true;
}

export async function fetchFeed(id: string, c: SearchCriteria): Promise<Job[]> {
  const feed = FEEDS[id];
  const pages = await Promise.all([1, 2, 3].map(async (p, i) => {
    try {
      const res = await fetch(p === 1 ? feed.url : `${feed.url}?paged=${p}`, { headers: { accept: "application/rss+xml, application/xml", "user-agent": "WonderWorksBot/1.0 (+https://wonderjobs.app)" }, signal: AbortSignal.timeout(12_000) });
      if (!res.ok) throw new Error(`${new URL(feed.url).host} responded ${res.status}`);
      return await res.text();
    } catch (e) {
      if (i === 0) throw e;
      return "";
    }
  }));
  const items = pages.flatMap((x) => x.match(/<item>[\s\S]*?<\/item>/g) ?? []);
  const seen = new Set<string>();
  return finish(id, items.flatMap((it) => {
    const raw = rawFromFeedItem(it);
    if (!raw || seen.has(raw.externalId) || !keepFeedItem(feed, it, raw)) return [];
    seen.add(raw.externalId);
    return [raw];
  }), c);
}

// ---- Devfolio (India hackathons) -------------------------------------------------------------------------------

interface DevfolioHackathon {
  name: string;
  slug: string;
  tagline?: string;
  desc?: string;
  city?: string;
  country?: string;
  is_online?: boolean;
  private?: boolean;
  starts_at?: string;
  ends_at?: string;
  themes?: { name?: string }[] | null;
  hosted_by?: { name?: string } | string | null;
  hackathon_setting?: { reg_ends_at?: string | null; subdomain?: string | null; site?: string | null; women_only?: boolean } | null;
}

/** Who hosts it, when Devfolio says; never the hackathon's own name or Devfolio's. */
const hostOf = (h: DevfolioHackathon) => (typeof h.hosted_by === "string" ? h.hosted_by : (h.hosted_by?.name ?? "")).trim();

/** An open Devfolio hackathon as a project: its registration deadline, its own page; a private one is left out. */
export function rawFromDevfolio(h: DevfolioHackathon): RawPosting | null {
  if (h.private || !h.slug) return null;
  const sub = h.hackathon_setting?.subdomain || h.slug;
  const url = `https://${sub}.devfolio.co/`;
  const deadline = day(h.hackathon_setting?.reg_ends_at ?? undefined);
  const themes = (h.themes ?? []).map((t) => t?.name ?? "").filter(Boolean);
  const where = h.is_online ? "Online" : [h.city, h.country].filter(Boolean).join(", ");
  const when = [day(h.starts_at), day(h.ends_at)].filter(Boolean).join(" to ");
  return {
    externalId: h.slug,
    title: h.name,
    company: hostOf(h) || NO_PROVIDER,
    location: where,
    remote: !!h.is_online,
    description: [h.tagline ?? "", `Hackathon on Devfolio${where ? ` (${where})` : ""}${when ? `, ${when}` : ""}.`, h.hackathon_setting?.women_only ? "Women only." : "", (h.desc ?? "").replace(/[#*_`>]/g, "").slice(0, 1500)].filter(Boolean).join(" "),
    tags: themes,
    applyUrl: url,
    employerSite: true,
    attributes: { kind: "project", ...(deadline ? { deadline } : {}), officialUrl: url, ...(themes.length ? { fields: themes.join("; ") } : {}), region: h.country || "India", currency: "INR" },
  };
}

export async function fetchDevfolio(c: SearchCriteria): Promise<Job[]> {
  const res = await fetch("https://api.devfolio.co/api/search/hackathons", { method: "POST", headers: { "content-type": "application/json", accept: "application/json", "user-agent": "WonderWorksBot/1.0 (+https://wonderjobs.app)" }, body: JSON.stringify({ type: "application_open", from: 0, size: 50 }), signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`api.devfolio.co responded ${res.status}`);
  const body = (await res.json()) as { hits?: { hits?: { _source: DevfolioHackathon }[] } };
  return finish(DEVFOLIO, (body.hits?.hits ?? []).flatMap((h) => rawFromDevfolio(h._source) ?? []), c);
}

// ---- HackerEarth -----------------------------------------------------------------------------------------------

interface HackerEarthChallenge {
  title: string;
  url: string;
  description?: string;
  status?: string;
  college?: boolean;
  challenge_type?: string;
  end_date?: string;
  end_timestamp?: string;
}

/** A HackerEarth hackathon or challenge as a project: closes when submissions end; only ongoing or upcoming ones. */
export function rawFromHackerEarth(h: HackerEarthChallenge): RawPosting | null {
  if (!h.url || !/^https:\/\//.test(h.url) || (h.status && !/^(ONGOING|UPCOMING)$/.test(h.status))) return null;
  const t = Date.parse(`${(h.end_date ?? "").replace(/,/g, "")} 00:00:00 UTC`);
  const deadline = Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined;
  return {
    externalId: h.url,
    title: h.title,
    company: NO_PROVIDER,
    location: "Online",
    remote: true,
    description: [h.description ?? "", h.challenge_type ? `${h.challenge_type} on HackerEarth.` : "", h.college ? "For college students." : ""].filter(Boolean).join(" "),
    tags: [],
    applyUrl: h.url,
    employerSite: true,
    attributes: { kind: "project", ...(deadline ? { deadline } : {}), officialUrl: h.url, ...(h.college ? { levels: "ug;pg" } : {}), currency: "USD" },
  };
}

export async function fetchHackerEarth(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ response?: HackerEarthChallenge[] }>("https://www.hackerearth.com/chrome-extension/events/");
  return finish(HACKEREARTH, (body.response ?? []).flatMap((h) => rawFromHackerEarth(h) ?? []), c);
}

// ---- Kaggle (needs a key) --------------------------------------------------------------------------------------

interface KaggleCompetition {
  id: number;
  ref: string;
  title: string;
  description?: string;
  url?: string;
  deadline?: string;
  category?: string;
  reward?: string;
  organizationName?: string;
  tags?: { name?: string }[];
}

export function rawFromKaggle(k: KaggleCompetition): RawPosting | null {
  const url = k.url || `https://www.kaggle.com/competitions/${encodeURIComponent(k.ref)}`;
  const deadline = day(k.deadline);
  return {
    externalId: String(k.id),
    title: k.title,
    company: k.organizationName || NO_PROVIDER,
    location: "Online",
    remote: true,
    description: [k.description ?? "", k.reward ? `Reward: ${k.reward}.` : "", k.category ? `Category: ${k.category}.` : ""].filter(Boolean).join(" "),
    tags: (k.tags ?? []).map((t) => t.name ?? "").filter(Boolean),
    applyUrl: url,
    employerSite: true,
    attributes: { kind: "project", ...(deadline ? { deadline } : {}), officialUrl: url, fields: "Data science", currency: "USD" },
  };
}

export async function fetchKaggle(c: SearchCriteria): Promise<Job[]> {
  const q = c.query.trim() ? `&search=${encodeURIComponent(c.query.trim().slice(0, 80))}` : "";
  const list = await getJson<KaggleCompetition[]>(`https://www.kaggle.com/api/v1/competitions/list?page=1${q}`, { headers: { authorization: kaggleAuthorization()! } });
  return finish(KAGGLE, (Array.isArray(list) ? list : []).flatMap((k) => rawFromKaggle(k) ?? []), c);
}

// ---- Simpler.Grants.gov (needs a key) ---------------------------------------------------------------------------

interface SimplerGrant {
  opportunity_id: string;
  opportunity_number?: string | null;
  opportunity_title?: string | null;
  opportunity_status?: string;
  agency_name?: string | null;
  top_level_agency_name?: string | null;
  summary?: {
    summary_description?: string | null;
    applicant_eligibility_description?: string | null;
    close_date?: string | null;
    forecasted_close_date?: string | null;
    post_date?: string | null;
    award_ceiling?: number | null;
    is_forecast?: boolean;
  } | null;
}

/** HTML in a grant summary as plain text, for the listing's description. */
const grantText = (s: string | null | undefined) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** A Simpler.Grants.gov opportunity as a posting: what it states (agency, summary, eligibility, close date), linking to its page. */
export function rawFromSimplerGrant(g: SimplerGrant): RawPosting | null {
  const title = (g.opportunity_title ?? "").replace(/\s+/g, " ").trim();
  const summary = grantText(g.summary?.summary_description);
  if (!title || !FOR_STUDENTS.test(`${title} ${summary.slice(0, 400)}`)) return null;
  const forecast = g.opportunity_status === "forecasted" || g.summary?.is_forecast === true;
  const deadline = day(g.summary?.close_date ?? (forecast ? g.summary?.forecasted_close_date : undefined));
  const url = `https://simpler.grants.gov/opportunity/${encodeURIComponent(g.opportunity_id)}`;
  const agency = g.agency_name || g.top_level_agency_name || "";
  const eligibility = grantText(g.summary?.applicant_eligibility_description);
  const ceiling = g.summary?.award_ceiling;
  return {
    externalId: g.opportunity_id,
    title,
    company: agency || NO_PROVIDER,
    location: "United States",
    remote: false,
    description: [summary.slice(0, 1500), eligibility ? `Eligibility: ${eligibility.slice(0, 500)}` : "", ceiling ? `Award ceiling: US$${ceiling.toLocaleString("en-US")}.` : "", forecast ? "Forecasted: not open for applications yet." : "", g.opportunity_number ? `Opportunity ${g.opportunity_number}.` : ""].filter(Boolean).join("\n\n"),
    tags: [],
    ...(day(g.summary?.post_date) ? { postedAt: `${day(g.summary?.post_date)}T00:00:00.000Z` } : {}),
    applyUrl: url,
    employerSite: true,
    attributes: { kind: "scholarship", ...(deadline ? { deadline } : {}), currency: "USD", officialUrl: url },
  };
}

export async function fetchSimplerGrants(c: SearchCriteria): Promise<Job[]> {
  const res = await fetch("https://api.simpler.grants.gov/v1/opportunities/search", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "X-API-Key": platformKey("SIMPLER_GRANTS_API_KEY") ?? "" },
    body: JSON.stringify({
      ...(c.query.trim() ? { query: c.query.trim().slice(0, 100) } : {}),
      filters: { applicant_type: { one_of: ["individuals"] }, opportunity_status: { one_of: ["posted", "forecasted"] } },
      pagination: { page_offset: 1, page_size: 100, sort_order: [{ order_by: "close_date", sort_direction: "ascending" }] },
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`api.simpler.grants.gov responded ${res.status}`);
  const body = (await res.json()) as { data?: SimplerGrant[] };
  return finish(SIMPLER_GRANTS, (body.data ?? []).flatMap((g) => rawFromSimplerGrant(g) ?? []), c);
}

// ---- clist.by (needs a key) --------------------------------------------------------------------------------------

interface ClistContest {
  id: number;
  event: string;
  host?: string;
  resource?: string;
  start?: string;
  end?: string;
  duration?: number;
  href?: string;
}

/** A clist.by contest as an online project: its platform, start (registration closes then) and the contest's own page. */
export function rawFromClist(k: ClistContest, today = new Date().toISOString().slice(0, 10)): RawPosting | null {
  const deadline = day(k.start);
  let url: URL;
  try { url = new URL(k.href ?? ""); } catch { return null; }
  if (url.protocol !== "https:" || !k.event || !deadline || deadline < today) return null;
  const host = k.host || k.resource || url.hostname;
  const hours = k.duration ? Math.round(k.duration / 360) / 10 : 0;
  return {
    externalId: String(k.id),
    title: k.event.replace(/\s+/g, " ").trim(),
    company: host,
    location: "Online",
    remote: true,
    description: [`Programming contest on ${host}.`, k.start ? `Starts ${k.start.replace("T", " ").slice(0, 16)} UTC` + (hours ? `, runs ${hours} h.` : ".") : "", "Listed by clist.by."].filter(Boolean).join(" "),
    tags: ["Programming contest"],
    applyUrl: url.toString(),
    employerSite: true,
    attributes: { kind: "project", deadline, officialUrl: url.toString(), fields: "Competitive programming" },
  };
}

export async function fetchClist(c: SearchCriteria): Promise<Job[]> {
  const now = new Date().toISOString().slice(0, 19);
  const list = await getJson<{ objects?: ClistContest[] }>(`https://clist.by/api/v4/contest/?format=json&upcoming=true&start__gt=${now}&order_by=start&limit=100`, { headers: { authorization: `ApiKey ${platformKey("CLIST_USERNAME")}:${platformKey("CLIST_API_KEY")}` } });
  return finish(CLIST, (list.objects ?? []).flatMap((k) => rawFromClist(k) ?? []), c);
}

// ---- Programming contests and challenges with public lists (2026-11-29) -----------------------------------------

const todayIso = () => new Date().toISOString().slice(0, 10);
const fromEpoch = (sec: number | undefined) => (typeof sec === "number" && Number.isFinite(sec) ? new Date(sec * 1000).toISOString() : undefined);
const plainText = (x: string | undefined, max = 1200) => (x ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const httpsUrl = (u: string | undefined | null) => { try { const x = new URL(u ?? ""); return x.protocol === "https:" ? x.toString() : undefined; } catch { return undefined; } };

/** An online contest as a project: its platform, the day it closes, its own page. Null once that day has passed. */
function contest(p: { id: string; title: string; host: string; url: string; closes?: string; starts?: string; hours?: number; field: string; extra?: string; region?: string; today?: string }): RawPosting | null {
  const deadline = day(p.closes);
  if (!p.title || !deadline || deadline < (p.today ?? todayIso())) return null;
  return {
    externalId: p.id,
    title: p.title.replace(/\s+/g, " ").trim(),
    company: p.host,
    location: "Online",
    remote: true,
    description: [`${p.field} contest on ${p.host}.`, p.starts ? `Starts ${p.starts.replace("T", " ").slice(0, 16)} UTC${p.hours ? `, runs ${p.hours} h` : ""}.` : "", p.extra ?? ""].filter(Boolean).join(" "),
    tags: [p.field],
    applyUrl: p.url,
    employerSite: true,
    attributes: { kind: "project", deadline, officialUrl: p.url, fields: p.field, ...(p.region ? { region: p.region } : {}) },
  };
}

interface CodeChefContest { contest_code: string; contest_name: string; contest_start_date_iso?: string; contest_end_date_iso?: string; contest_duration?: string }

/** A CodeChef contest: an upcoming one closes when it starts, a running one when it ends. */
export function rawFromCodeChef(k: CodeChefContest, running: boolean, today?: string): RawPosting | null {
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(k.contest_code ?? "")) return null;
  const start = k.contest_start_date_iso ? new Date(k.contest_start_date_iso).toISOString() : undefined;
  const end = k.contest_end_date_iso ? new Date(k.contest_end_date_iso).toISOString() : undefined;
  const minutes = Number(k.contest_duration);
  return contest({ id: k.contest_code, title: k.contest_name, host: "CodeChef", url: `https://www.codechef.com/${k.contest_code}`, closes: running ? end : start, starts: start, hours: minutes > 0 ? Math.round(minutes / 6) / 10 : undefined, field: "Competitive programming", region: "India", today });
}

export async function fetchCodeChef(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ present_contests?: CodeChefContest[]; future_contests?: CodeChefContest[] }>("https://www.codechef.com/api/list/contests/all");
  const raws = [...(body.present_contests ?? []).map((k) => rawFromCodeChef(k, true)), ...(body.future_contests ?? []).map((k) => rawFromCodeChef(k, false))];
  return finish(CODECHEF, raws.flatMap((r) => r ?? []), c);
}

interface CodeforcesContest { id: number; name: string; phase: string; startTimeSeconds?: number; durationSeconds?: number }

/** A Codeforces contest that hasn't started yet; it closes when it starts. */
export function rawFromCodeforces(k: CodeforcesContest, today?: string): RawPosting | null {
  if (k.phase !== "BEFORE" || !Number.isInteger(k.id)) return null;
  const start = fromEpoch(k.startTimeSeconds);
  return contest({ id: String(k.id), title: k.name, host: "Codeforces", url: `https://codeforces.com/contests/${k.id}`, closes: start, starts: start, hours: k.durationSeconds ? Math.round(k.durationSeconds / 360) / 10 : undefined, field: "Competitive programming", today });
}

export async function fetchCodeforces(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ status: string; result?: CodeforcesContest[] }>("https://codeforces.com/api/contest.list?gym=false");
  if (body.status !== "OK") throw new Error("codeforces.com answered " + body.status);
  return finish(CODEFORCES, (body.result ?? []).flatMap((k) => rawFromCodeforces(k) ?? []), c);
}

interface LeetCodeContest { title: string; titleSlug: string; startTime?: number; duration?: number }

/** A LeetCode weekly or biweekly contest; it closes when it starts. */
export function rawFromLeetCode(k: LeetCodeContest, today?: string): RawPosting | null {
  if (!/^[a-z0-9-]{3,80}$/.test(k.titleSlug ?? "")) return null;
  const start = fromEpoch(k.startTime);
  return contest({ id: k.titleSlug, title: k.title, host: "LeetCode", url: `https://leetcode.com/contest/${k.titleSlug}/`, closes: start, starts: start, hours: k.duration ? Math.round(k.duration / 360) / 10 : undefined, field: "Competitive programming", today });
}

export async function fetchLeetCode(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ data?: { upcomingContests?: LeetCodeContest[] } }>("https://leetcode.com/graphql?query=%7BupcomingContests%7Btitle%20titleSlug%20startTime%20duration%7D%7D");
  return finish(LEETCODE, (body.data?.upcomingContests ?? []).flatMap((k) => rawFromLeetCode(k) ?? []), c);
}

interface CtfEvent { id: number; title: string; start?: string; finish?: string; ctftime_url?: string; url?: string; restrictions?: string; onsite?: boolean; location?: string; format?: string; description?: string; organizers?: { name?: string }[] }

/** An upcoming CTF open to everyone, students or schools (prequalified and invite-only finals are left out); closes when it starts. */
export function rawFromCtftime(e: CtfEvent, today?: string): RawPosting | null {
  const page = httpsUrl(e.ctftime_url);
  if (!page || !/^(Open|Academic|High-school)$/i.test(e.restrictions ?? "Open")) return null;
  const host = e.organizers?.[0]?.name?.trim() || NO_PROVIDER;
  const raw = contest({ id: String(e.id), title: e.title, host, url: page, closes: e.start, starts: e.start, field: "Cybersecurity", extra: [e.format ? `${e.format} format.` : "", /academic/i.test(e.restrictions ?? "") ? "For students." : /high-school/i.test(e.restrictions ?? "") ? "For school students." : "", plainText(e.description, 600), "Listed by CTFtime."].filter(Boolean).join(" "), today });
  if (!raw) return null;
  const levels = /academic/i.test(e.restrictions ?? "") ? "ug;pg" : /high-school/i.test(e.restrictions ?? "") ? "school" : undefined;
  return { ...raw, description: raw.description.replace(`Cybersecurity contest on ${host}.`, `Cybersecurity (capture-the-flag) competition${host === NO_PROVIDER ? "" : ` run by ${host}`}.`), ...(e.onsite && e.location ? { location: e.location, remote: false } : {}), attributes: { ...raw.attributes, ...(levels ? { levels } : {}) } };
}

export async function fetchCtftime(c: SearchCriteria): Promise<Job[]> {
  const now = Math.floor(Date.now() / 1000);
  const list = await getJson<CtfEvent[]>(`https://ctftime.org/api/v1/events/?limit=100&start=${now}&finish=${now + 60 * 86_400}`);
  return finish(CTFTIME, (Array.isArray(list) ? list : []).flatMap((e) => rawFromCtftime(e) ?? []), c);
}

interface EvalAiChallenge { id: number; title: string; short_description?: string; end_date?: string; start_date?: string; published?: boolean; approved_by_admin?: boolean; has_prize?: boolean; domain_name?: string | null; creator?: { team_name?: string } | null }

/** A running EvalAI challenge: closes when submissions end. */
export function rawFromEvalAi(k: EvalAiChallenge, today?: string): RawPosting | null {
  if (!Number.isInteger(k.id) || k.published === false) return null;
  const url = `https://eval.ai/web/challenges/challenge-page/${k.id}/overview`;
  const raw = contest({ id: String(k.id), title: k.title, host: k.creator?.team_name?.trim() || NO_PROVIDER, url, closes: k.end_date, field: k.domain_name ? `AI research (${k.domain_name})` : "AI research", extra: [plainText(k.short_description, 400), k.has_prize ? "Has prizes." : "", "Hosted on EvalAI."].filter(Boolean).join(" "), today });
  return raw && { ...raw, description: raw.description.replace(/^AI research(?: \([^)]*\))? contest on [^.]*\. /, "") };
}

export async function fetchEvalAi(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ results?: EvalAiChallenge[] }>("https://eval.ai/api/challenges/challenge/present/approved/public");
  return finish(EVALAI, (body.results ?? []).flatMap((k) => rawFromEvalAi(k) ?? []), c);
}

interface ZindiCompetition { id: string; title: string; end_time?: string; open?: boolean; sealed?: boolean; secret_code_required?: boolean; is_access_restricted?: boolean; reward?: string; organization?: string | null; kind?: string }

/** An open Zindi challenge anyone can join (restricted and invite-only ones are left out); closes when it ends. */
export function rawFromZindi(k: ZindiCompetition, today?: string): RawPosting | null {
  if (!k.open || k.secret_code_required || k.is_access_restricted || !/^[A-Za-z0-9_-]{3,140}$/.test(k.id ?? "")) return null;
  const raw = contest({ id: k.id, title: k.title, host: k.organization?.trim() || NO_PROVIDER, url: `https://zindi.africa/competitions/${k.id}`, closes: k.end_time, field: "Data science", extra: [k.reward ? `Prize: ${k.reward}.` : "", "Hosted on Zindi."].filter(Boolean).join(" "), today });
  return raw && { ...raw, description: raw.description.replace(/^Data science contest on [^.]*\. /, "Data science challenge. ") };
}

export async function fetchZindi(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ data?: ZindiCompetition[] }>("https://api.zindi.africa/v1/competitions?status=active&per_page=50");
  return finish(ZINDI, (body.data ?? []).flatMap((k) => rawFromZindi(k) ?? []), c);
}

interface HackClubEvent { id: string; name: string; website?: string; start?: string; end?: string; city?: string; state?: string; country?: string; virtual?: boolean; hybrid?: boolean }

/** An upcoming student hackathon from Hack Club's list, linked to its own site; closes when it starts. */
export function rawFromHackClub(e: HackClubEvent, today?: string): RawPosting | null {
  const url = httpsUrl(e.website);
  if (!url) return null;
  const place = [e.city, e.state, e.country].map((x) => x?.trim()).filter(Boolean).join(", ");
  const raw = contest({ id: e.id || url, title: e.name, host: NO_PROVIDER, url, closes: e.start, starts: e.start, field: "Hackathon", today });
  if (!raw) return null;
  const where = e.virtual ? "Online" : place || "In person";
  return { ...raw, location: e.virtual ? "Online" : place, remote: !!e.virtual, description: `Student hackathon${e.virtual ? " (online)" : e.hybrid ? ` in ${where} (also online)` : place ? ` in ${where}` : ""}. Starts ${(e.start ?? "").slice(0, 10)}. Listed by Hack Club.`, attributes: { ...raw.attributes, levels: "school;ug", ...(place ? { region: place } : {}) } };
}

export async function fetchHackClub(c: SearchCriteria): Promise<Job[]> {
  const list = await getJson<HackClubEvent[]>("https://hackathons.hackclub.com/api/events/upcoming");
  return finish(HACK_CLUB, (Array.isArray(list) ? list : []).flatMap((e) => rawFromHackClub(e) ?? []), c);
}

interface HackerRankContest { slug: string; name: string; epoch_starttime?: number; epoch_endtime?: number; description?: string }

/** A HackerRank hackathon or contest that hasn't ended; it closes when it ends. */
export function rawFromHackerRank(k: HackerRankContest, today?: string): RawPosting | null {
  if (!/^[a-z0-9-]{3,100}$/.test(k.slug ?? "")) return null;
  const start = fromEpoch(k.epoch_starttime);
  const desc = plainText(k.description, 400);
  return contest({ id: k.slug, title: k.name, host: "HackerRank", url: `https://www.hackerrank.com/contests/${k.slug}`, closes: fromEpoch(k.epoch_endtime), starts: start, field: "Programming", extra: /please provide a short description/i.test(desc) ? "" : desc, today });
}

export async function fetchHackerRank(c: SearchCriteria): Promise<Job[]> {
  const body = await getJson<{ models?: HackerRankContest[] }>("https://www.hackerrank.com/rest/contests/upcoming?offset=0&limit=50");
  return finish(HACKERRANK, (body.models ?? []).flatMap((k) => rawFromHackerRank(k) ?? []), c);
}

/** Fetch one Scholarships source. Under the E2E fixture only the WonderWorks source is real; outside sources answer nothing. */
export async function runScholarshipSource(s: SourceRecord, c: SearchCriteria, needsSetup: (m: string) => Error = (m) => new Error(m)): Promise<{ jobs: Job[]; warnings: string[] }> {
  if (fixtureJobsOn() && s.id !== WONDERSTAR_SCHOLARSHIPS) return { jobs: [], warnings: [] };
  switch (s.id) {
    case WONDERSTAR_SCHOLARSHIPS: {
      const { openScholarships } = await import("./applications");
      const raws: RawPosting[] = (await openScholarships()).map(({ posting, org }) => ({
        externalId: posting.id,
        title: posting.title,
        company: org.name,
        location: posting.location,
        remote: posting.workMode === "remote",
        description: posting.description,
        tags: [...(posting.terms.fields ?? []), ...posting.skills],
        postedAt: posting.updatedAt,
        // Applying happens in WonderWorks (Apply on the listing); this is where it lives.
        applyUrl: new URL(`/app/m/scholarships?posting=${posting.id}`, siteUrl().origin).toString(),
        employerSite: true,
        applyPath: "platform" as const,
      }));
      return { jobs: finish(WONDERSTAR_SCHOLARSHIPS, raws, c), warnings: [] };
    }
    case GRANTS_GOV:
      return { jobs: await fetchGrantsGov(c), warnings: [] };
    case DEVPOST:
      return { jobs: await fetchDevpost(c), warnings: [] };
    case UNSTOP:
      return { jobs: await fetchUnstop(c), warnings: [] };
    case EU_FELLOWSHIPS:
      return { jobs: await fetchEuFellowships(c), warnings: [] };
    case OPPORTUNITY_DESK:
    case SCHOLARS4DEV:
    case OPPORTUNITIES_FOR_AFRICANS:
    case MLADIINFO:
    case SCHOLARSHIPS_CORNER:
    case SCHOLARSHIP_UNION:
    case SCHOLARSHIP_REGION:
    case OYA_OPPORTUNITIES:
    case OPPORTUNITIES_CORNERS:
    case YOUTH_OPPORTUNITIES_HUB:
    case SCHOLARSHIPS_IN_INDIA:
      return { jobs: await fetchFeed(s.id, c), warnings: [] };
    case CODECHEF:
      return { jobs: await fetchCodeChef(c), warnings: [] };
    case CODEFORCES:
      return { jobs: await fetchCodeforces(c), warnings: [] };
    case LEETCODE:
      return { jobs: await fetchLeetCode(c), warnings: [] };
    case CTFTIME:
      return { jobs: await fetchCtftime(c), warnings: [] };
    case EVALAI:
      return { jobs: await fetchEvalAi(c), warnings: [] };
    case ZINDI:
      return { jobs: await fetchZindi(c), warnings: [] };
    case HACK_CLUB:
      return { jobs: await fetchHackClub(c), warnings: [] };
    case HACKERRANK:
      return { jobs: await fetchHackerRank(c), warnings: [] };
    case HACKEREARTH:
      return { jobs: await fetchHackerEarth(c), warnings: [] };
    case DEVFOLIO:
      return { jobs: await fetchDevfolio(c), warnings: [] };
    case KAGGLE:
      if (!kaggleAvailable()) throw needsSetup(`${s.name} needs KAGGLE_API_TOKEN (free: kaggle.com → Settings → API → Generate New Token), or the older KAGGLE_USERNAME + KAGGLE_KEY, set in Admin → Keys.`);
      return { jobs: await fetchKaggle(c), warnings: [] };
    case SIMPLER_GRANTS:
      if (!simplerGrantsAvailable()) throw needsSetup(`${s.name} needs ${SIMPLER_GRANTS_SETUP}.`);
      return { jobs: await fetchSimplerGrants(c), warnings: [] };
    case CLIST:
      if (!clistAvailable()) throw needsSetup(`${s.name} needs ${CLIST_SETUP}.`);
      return { jobs: await fetchClist(c), warnings: [] };
    default:
      throw new Error("No connector");
  }
}
