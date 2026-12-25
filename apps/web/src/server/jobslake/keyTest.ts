import { createHash } from "node:crypto";
import { providerMessage } from "./providerMessage";
import { loadPlatformKeys, platformKey, PLATFORM_KEYS } from "./platformKeys";

/**
 * Test (Admin → Keys): one small request to the provider with the saved key, so the admin knows the key works before a
 * source relies on it. Never a search on anyone's behalf, never stored; the answer names only the HTTP outcome and,
 * for a refusal, the provider's own short reason, never the key. Paired keys (Adzuna, USAJOBS, Flipkart, eBay) test together, whichever of the pair is pressed.
 */
export interface KeyTestResult {
  ok: boolean;
  message: string;
}

interface Probe {
  /** Every key the request needs. */
  needs: string[];
  request: (k: (name: string) => string) => { url: string; init?: RequestInit };
}

const PROBES: Record<string, Probe> = {
  adzuna: { needs: ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"], request: (k) => ({ url: `https://api.adzuna.com/v1/api/jobs/gb/search/1?app_id=${encodeURIComponent(k("ADZUNA_APP_ID"))}&app_key=${encodeURIComponent(k("ADZUNA_APP_KEY"))}&results_per_page=1` }) },
  usajobs: { needs: ["USAJOBS_API_KEY", "USAJOBS_EMAIL"], request: (k) => ({ url: "https://data.usajobs.gov/api/search?ResultsPerPage=1", init: { headers: { "Authorization-Key": k("USAJOBS_API_KEY"), "User-Agent": k("USAJOBS_EMAIL") } } }) },
  ticketmaster: { needs: ["TICKETMASTER_API_KEY"], request: (k) => ({ url: `https://app.ticketmaster.com/discovery/v2/events.json?size=1&apikey=${encodeURIComponent(k("TICKETMASTER_API_KEY"))}` }) },
  openagenda: { needs: ["OPENAGENDA_API_KEY"], request: (k) => ({ url: "https://api.openagenda.com/v2/agendas?size=1", init: { headers: { key: k("OPENAGENDA_API_KEY") } } }) },
  thesportsdb: { needs: ["THESPORTSDB_API_KEY"], request: (k) => ({ url: `https://www.thesportsdb.com/api/v1/json/${encodeURIComponent(k("THESPORTSDB_API_KEY"))}/all_leagues.php` }) },
  // Jooble answers 400 to an empty search even with a good key (owner, 2026-11-05), so the test names a common word;
  // it's a connection check, never anyone's search.
  jooble: { needs: ["JOOBLE_API_KEY"], request: (k) => ({ url: `https://jooble.org/api/${encodeURIComponent(k("JOOBLE_API_KEY"))}`, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keywords: "engineer", page: "1" }) } }) },
  // One small search, counted against the daily and monthly caps like any other (`testPlatformKey`): a connection check, never anyone's search.
  jsearch: { needs: ["JSEARCH_API_KEY"], request: (k) => ({ url: "https://jsearch.p.rapidapi.com/search-v2?query=engineer%20in%20london&num_pages=1&country=gb&date_posted=3days", init: { headers: { "X-RapidAPI-Key": k("JSEARCH_API_KEY"), "X-RapidAPI-Host": "jsearch.p.rapidapi.com" } } }) },
  kaggleToken: { needs: ["KAGGLE_API_TOKEN"], request: (k) => ({ url: "https://www.kaggle.com/api/v1/competitions/list?page=1", init: { headers: { authorization: `Bearer ${k("KAGGLE_API_TOKEN")}` } } }) },
  simplerGrants: { needs: ["SIMPLER_GRANTS_API_KEY"], request: (k) => ({ url: "https://api.simpler.grants.gov/v1/opportunities/search", init: { method: "POST", headers: { "content-type": "application/json", "X-API-Key": k("SIMPLER_GRANTS_API_KEY") }, body: JSON.stringify({ pagination: { page_offset: 1, page_size: 1, sort_order: [{ order_by: "post_date", sort_direction: "descending" }] } }) } }) },
  clist: { needs: ["CLIST_USERNAME", "CLIST_API_KEY"], request: (k) => ({ url: "https://clist.by/api/v4/contest/?limit=1&format=json", init: { headers: { authorization: `ApiKey ${k("CLIST_USERNAME")}:${k("CLIST_API_KEY")}` } } }) },
  themuse: { needs: ["THEMUSE_API_KEY"], request: (k) => ({ url: `https://www.themuse.com/api/public/jobs?page=0&api_key=${encodeURIComponent(k("THEMUSE_API_KEY"))}` }) },
  findApprenticeship: { needs: ["FIND_APPRENTICESHIP_API_KEY"], request: (k) => ({ url: "https://api.apprenticeships.education.gov.uk/vacancies/vacancy?PageSize=1&PageNumber=1", init: { headers: { "Ocp-Apim-Subscription-Key": k("FIND_APPRENTICESHIP_API_KEY"), "X-Version": "2" } } }) },
  reliefweb: { needs: ["RELIEFWEB_APPNAME"], request: (k) => ({ url: `https://api.reliefweb.int/v2/jobs?appname=${encodeURIComponent(k("RELIEFWEB_APPNAME"))}&limit=1` }) },
  // Flipkart's product directory answers only to a valid tracking ID and token.
  flipkart: { needs: ["FLIPKART_AFFILIATE_ID", "FLIPKART_AFFILIATE_TOKEN"], request: (k) => ({ url: `https://affiliate-api.flipkart.net/affiliate/api/${encodeURIComponent(k("FLIPKART_AFFILIATE_ID"))}.json`, init: { headers: { "Fk-Affiliate-Id": k("FLIPKART_AFFILIATE_ID"), "Fk-Affiliate-Token": k("FLIPKART_AFFILIATE_TOKEN") } } }) },
  // eBay: asking for an application token checks the keyset itself (a wrong one is refused with 401); no item is searched.
  ebay: { needs: ["EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"], request: (k) => ({ url: "https://api.ebay.com/identity/v1/oauth2/token", init: { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", authorization: `Basic ${Buffer.from(`${k("EBAY_CLIENT_ID")}:${k("EBAY_CLIENT_SECRET")}`).toString("base64")}` }, body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope" } }) },
  // Reddit: asking for an application token checks the app's client ID and secret (a wrong pair is refused with 401); no post is read.
  reddit: { needs: ["REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET"], request: (k) => ({ url: "https://www.reddit.com/api/v1/access_token", init: { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", authorization: `Basic ${Buffer.from(`${k("REDDIT_CLIENT_ID")}:${k("REDDIT_CLIENT_SECRET")}`).toString("base64")}`, "user-agent": "WonderWorks/1.0 (key test)" }, body: "grant_type=client_credentials" } }) },
  // Product Hunt: one product's id, to check the developer token; never a maker or a user.
  producthunt: { needs: ["PRODUCTHUNT_TOKEN"], request: (k) => ({ url: "https://api.producthunt.com/v2/api/graphql", init: { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${k("PRODUCTHUNT_TOKEN")}`, "user-agent": "WonderWorks/1.0 (key test)" }, body: JSON.stringify({ query: "query { posts(first: 1) { nodes { id } } }" }) } }) },
  // Prospect data's live providers (WJ-822). Google: one id-only place (its cheapest request). YouTube: one channel's id (1 quota unit).
  googleplaces: { needs: ["GOOGLE_PLACES_API_KEY"], request: (k) => ({ url: "https://places.googleapis.com/v1/places:searchText", init: { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": k("GOOGLE_PLACES_API_KEY"), "x-goog-fieldmask": "places.id" }, body: JSON.stringify({ textQuery: "post office", pageSize: 1 }) } }) },
  youtube: { needs: ["YOUTUBE_API_KEY"], request: (k) => ({ url: "https://www.googleapis.com/youtube/v3/channels?part=id&id=UC_x5XG1OV2P6uZZ5FSM9Ttw", init: { headers: { "x-goog-api-key": k("YOUTUBE_API_KEY") } } }) },
  // WJ-824/825. Apollo: its documented key check, no credit. data.gov.in: one register record. Hunter: the account (free).
  // WJ-847: Brave Search, for Facebook, Instagram and LinkedIn pages. One one-result search (1 of the plan's queries).
  bravesearch: { needs: ["BRAVE_SEARCH_API_KEY"], request: (k) => ({ url: "https://api.search.brave.com/res/v1/web/search?q=test&count=1", init: { headers: { accept: "application/json", "x-subscription-token": k("BRAVE_SEARCH_API_KEY") } } }) },
  apollo: { needs: ["APOLLO_API_KEY"], request: (k) => ({ url: "https://api.apollo.io/api/v1/auth/health", init: { headers: { "x-api-key": k("APOLLO_API_KEY"), "cache-control": "no-cache" } } }) },
  datagovin: { needs: ["DATA_GOV_IN_API_KEY"], request: (k) => ({ url: `https://api.data.gov.in/resource/4dbe5667-7b6b-41d7-82af-211562424d9a?api-key=${encodeURIComponent(k("DATA_GOV_IN_API_KEY"))}&format=json&limit=1` }) },
  hunter: { needs: ["HUNTER_API_KEY"], request: (k) => ({ url: "https://api.hunter.io/v2/account", init: { headers: { "x-api-key": k("HUNTER_API_KEY") } } }) },
  podcastindex: {
    needs: ["PODCAST_INDEX_KEY", "PODCAST_INDEX_SECRET"],
    request: (k) => {
      const date = String(Math.floor(Date.now() / 1000));
      return { url: "https://api.podcastindex.org/api/1.0/search/byterm?q=news&max=1", init: { headers: { "user-agent": "WorksLakeGateway/1.0", "x-auth-key": k("PODCAST_INDEX_KEY"), "x-auth-date": date, authorization: createHash("sha1").update(k("PODCAST_INDEX_KEY") + k("PODCAST_INDEX_SECRET") + date).digest("hex") } } };
    },
  },
};

/** The probe a key belongs to, if any. */
export function probeFor(name: string): Probe | undefined {
  return Object.values(PROBES).find((p) => p.needs.includes(name));
}

/** Every key that has a Test. */
export const TESTABLE = new Set(PLATFORM_KEYS.map((k) => k.name).filter((n) => !!probeFor(n) || n === "THEIRSTACK_API_KEYS"));

function outcome(status: number, said = ""): KeyTestResult {
  const why = said ? ` It said: “${said}”` : "";
  if (status >= 200 && status < 300) return { ok: true, message: "Works: the provider accepted the key." };
  if (status === 403 && /not subscribed/i.test(said)) return { ok: false, message: `The key's account isn't subscribed to this service (403). Subscribe it to the provider's free plan, then press Test again.${why}` };
  if (status === 401 || status === 403) return { ok: false, message: `Rejected (${status}): the provider didn't accept the key.${why}` };
  if (status === 429) return { ok: false, message: `Rate limited (429): the key may be fine; try again later.${why}` };
  if (status === 404 || status === 410) return { ok: false, message: `The address WonderWorks asks no longer exists at the provider (${status}), so no listings can arrive. The key isn't the problem: WonderWorks needs an update.${why}` };
  if (status === 402) return { ok: false, message: `The provider wants payment (402): the plan's free allowance may be used up.${why}` };
  if (status >= 500) return { ok: false, message: `The provider is having trouble (${status}). The key wasn't checked; try again later.${why}` };
  return { ok: false, message: `The provider didn't accept the test request (${status}), so the key wasn't checked.${why}` };
}

/**
 * TheirStack's keys, each tested on its own against its free location catalogue (no credits used): "2 of 3 keys work"
 * (owner, 2026-11-05: several keys on Admin → Keys).
 */
async function testTheirStackKeys(fetcher: typeof fetch): Promise<KeyTestResult> {
  const { theirStackKeys } = await import("@/server/jobs/theirstack");
  const keys = theirStackKeys();
  if (!keys.length) return { ok: false, message: "Add a TheirStack key first." };
  const results = await Promise.all(
    keys.map(async (key) => {
      try {
        const res = await fetcher("https://api.theirstack.com/v0/catalog/locations?name=London&limit=1", { headers: { authorization: `Bearer ${key}`, accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
        await res.body?.cancel().catch(() => undefined);
        return res.status;
      } catch {
        return 0;
      }
    }),
  );
  const ok = results.filter((st) => st >= 200 && st < 300).length;
  const rejected = results.filter((st) => st === 401 || st === 403).length;
  const parts = [`${ok} of ${keys.length} key${keys.length === 1 ? "" : "s"} work`];
  if (rejected) parts.push(`${rejected} rejected`);
  if (keys.length - ok - rejected) parts.push(`${keys.length - ok - rejected} didn't answer`);
  return { ok: ok > 0, message: `${parts.join(", ")}. Credits aren't checked here; a key out of credits is skipped during searches.` };
}

export async function testPlatformKey(name: string, fetcher: typeof fetch = fetch): Promise<KeyTestResult> {
  if (name === "THEIRSTACK_API_KEYS") {
    await loadPlatformKeys(Date.now(), true);
    return testTheirStackKeys(fetcher);
  }
  const probe = probeFor(name);
  if (!probe) return { ok: false, message: "No test for this key." };
  await loadPlatformKeys(Date.now(), true);
  const missing = probe.needs.filter((n) => !platformKey(n));
  if (missing.length) return { ok: false, message: `Set ${missing.join(" and ")} first.` };
  if (name === "JSEARCH_API_KEY") {
    // Its free plan is 200 requests a month, so a Test is counted like a search and refused past the cap.
    const { takeDaily } = await import("@/server/jobs/jsearch");
    try {
      await takeDaily(1);
    } catch (e) {
      return { ok: false, message: `Not tested: ${e instanceof Error ? e.message : "couldn't check the limit"}.` };
    }
  }
  const { url, init } = probe.request((n) => platformKey(n) ?? "");
  try {
    const res = await fetcher(url, { ...init, signal: AbortSignal.timeout(10_000), redirect: "follow" });
    if (res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return outcome(res.status);
    }
    // Why it refused, in its own words ("You are not subscribed to this API."), never with a key in it.
    const body = await res.text().catch(() => "");
    return outcome(res.status, probe.needs.reduce((said, n) => providerMessage(JSON.stringify({ message: said }), platformKey(n) ?? ""), providerMessage(body)));
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { ok: false, message: timeout ? "Unavailable: the provider didn't answer in 10 s." : "Unavailable: couldn't reach the provider." };
  }
}

/** Keys that work together, by provider (the same pairs Test uses): Adzuna's ID and key, USAJOBS' key and email, … */
export const KEY_FAMILIES: { id: string; needs: string[] }[] = Object.entries(PROBES).map(([id, p]) => ({ id, needs: p.needs }));
