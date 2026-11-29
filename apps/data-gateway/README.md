# WorksLake External Data Gateway (MVP)

Standalone Node.js 22 service with no third-party runtime dependencies. All eight datasets are supported as API namespaces; no source is collected or activated by default. API / RSS / JSON-LD extraction is allowed only after a source-specific permission review. This is not an authentication, anti-bot or terms bypass.

## Local setup

1. Set GATEWAY_ADMIN_TOKEN and GATEWAY_CURSOR_SECRET to two different random secrets, each at least 32 characters. Never commit them. Set GATEWAY_DATA_FILE to a persisted private file path.
2. Run: npm run gateway:start. The gateway binds to 127.0.0.1:8790 by default.
3. With the admin bearer token, POST /v1/admin/keys, sending consumerId=workslake and scopes containing read:jobs, read:internships, read:teaching, read:services, read:therapists, read:cofounders, read:events and read:marketplace. Save the returned key once as WORKSLAKE_GATEWAY_API_KEY on the WonderWorks backend.
4. Register a source via POST /v1/admin/sources, providing an HTTPS URL, source kind (json_api, rss, structured), module IDs, reviewed permission and redistribution evidence, terms, structured mapping if applicable and retention.
5. Sources start disabled. Call POST /v1/admin/sources/:id/test, review the real result, then POST /v1/admin/sources/:id/activate. Set GATEWAY_COLLECTORS_ENABLED=1 to perform scheduled background pulls on an isolated worker process.
6. Publish behind a TLS reverse proxy (the proposed data.wonderapps.biz hostname does not yet exist as part of this PR). Set WORKSLAKE_GATEWAY_URL to the public HTTPS root, WORKSLAKE_GATEWAY_ENABLED=1 and WORKSLAKE_GATEWAY_API_KEY in WonderWorks. Eight draft WorksLake JSON API sources appear. Run the existing WorksLake source test and explicitly activate each source independently.

## API surface

- POST /v1/search: JSON body with module, query, locations, limit and signed cursor.
- GET /v1/workslake/:module/listings: compatibility endpoint; parameters q, location and limit; returns items suitable for WorksLake's unchanged JSON source mapper.
- GET /v1/modules, /v1/sources?module=jobs, /v1/listings/:id, /v1/usage, /v1/health.
- Admin: GET/POST /v1/admin/keys, POST /v1/admin/keys/:id/rotate, POST /v1/admin/keys/:id/revoke, POST /v1/admin/sources, POST /v1/admin/sources/:id/test, /activate, /pause and /refresh.

Every API key has module-specific read permissions and can be revoked or rotated. External consumer keys are disabled unless GATEWAY_ALLOW_EXTERNAL_CONSUMERS=1, and each source must explicitly permit downstream redistribution.

## Important constraints

- Existing WorksLake source code paths, UI, saved ids and search interfaces are retained. The gateway is an additional source in Draft only.
- Source-dated listings are passed to WorksLake Protocol v1; missing dates stay null in the gateway rather than being invented. Undated profiles are excluded from the WorksLake compatibility endpoint until its protocol changes.
- The gateway does not hold source permissions automatically and does not seed fake listings.
- Existing platform partner portal Do not use entries remain unchanged.
- Tests: npm run gateway:check (Node syntax and unit suites). Existing root npm test now runs gateway tests.

## Two ways to run it

- **Standalone:** `npm run gateway:start` (a Node service, JSON file store, one instance).
- **In the WonderWorks app** (how it is hosted): the same `src/handler.mjs` serves `/v1/...` from the app, state in Supabase (`wonderjobs.gateway_state`), collection by Vercel Cron daily. It answers 503 until `GATEWAY_ADMIN_TOKEN` and `GATEWAY_CURSOR_SECRET` are set in the project.

## The crawler (`kind: "crawl"`)

For a site that publishes listings as pages with schema.org data (JobPosting, Event, Product, Service) **and permits reuse**. Pages are found from a sitemap (`discover: "sitemap"`, nested sitemaps followed on the same host) or an index page's links (`discover: "links"`), only under `pathPrefix`. It never leaves the source's host, never fetches a path robots.txt disallows, waits between pages (robots' Crawl-delay or `crawlDelayMs`, whichever is longer, at least 1 s), reads at most `maxPagesPerRun` (≤ 50) pages per run and stops before 45 s. A big site is covered over several runs: each carries on from the last (`crawlCursor`), and its listings are added to, not replaced. Needs `robotsReviewed: true` and the same documented permission as any source; it starts paused.

**Long page sitemaps.** One listed oldest first (Buddy4Study's) sets `newestPages: N` to read only its last N pages, newest first; one listed newest first (WeMakeScholars', whose later pages have closed) sets `firstPages: N` to read only its first N, in the order listed. Up to 5,000; not both.

### Pages with no structured data (`pageMeta`)

A crawl source may add `pageMeta` for pages that carry neither schema.org listings nor Next.js data. One listing a page, from the page's own share tags and the labels the source names:

```json
"pageMeta": {
  "titleStrip": "\\s*\\|\\s*Site name.*$",
  "labels": { "location": "Location", "attr.sector": "Sector" },
  "links": { "attr.website": "Visit website" }
}
```

Title: `og:title`, else `<title>` (less `titleStrip`). Description: `og:description`, else the meta description. Address: the canonical link, else `og:url`, else the page read. `labels` maps a field (`organization`, `location`, `description`, `publishedAt`, `attr.<name>`) to the label printed on the page; its value is the text that follows the label. `links` maps an `attr.<name>` to a link's own words; its value is where the link goes (https only). Up to 12 of each. Only what is named is read, so never name a label for a person or a contact detail. `titleFrom: "h1"` (or `"h2"`) reads the listing's name from the page's first such heading, for pages with no share title. A label followed by text that ends in a colon (a sentence introducing a list) gives no value. Share text escaped twice and typographic entities (`&rsquo;`, `&ndash;`) are decoded (WJ-914). Not together with `nextDataPath`. See `sources/kerala-startup-mission-startups.json` and `test/page-meta.test.mjs`.

## Reviewed sources

`sources/*.json` hold source definitions that have been checked (permission evidence included). Register one with `GATEWAY_ADMIN_TOKEN=… node src/register.mjs sources/we-work-remotely-design.json`; it starts paused, and still needs `/test` and `/activate`. A `structured` source may list `extraUrls` (≤ 60, same host): several listing pages of one site (a city's events page each), read a `requestDelayMs` apart, each allowed by robots.txt (WJ-990). Three per-source options read a feed's own format: `titleCompanyPrefix` (company named as "Company: Title"), `organizationFrom` (the organisation is in another field: `{ "field": "creator" }` for Dublin Core's creator, or `title`/`description` with a `match` pattern whose first group is the name) and `allRemote` (a remote-only board). Source text is stored as plain text; markup, even escaped, is removed.

## Behaviour worth knowing

- **Rate limit:** each API key gets GATEWAY_RATE_LIMIT_PER_MINUTE calls a minute (default 120). Over it, the answer is 429 with `Retry-After`. Counted in memory, per process.
- **Writes:** a search does not rewrite the data file. Usage counts are kept in memory and written within five seconds, or when the service is stopped (SIGTERM/SIGINT). Key, source and collection changes are written at once.
- **Robots:** `*` and a trailing `$` in robots.txt rules are honoured; the most specific rule wins and Allow wins a tie. The query string counts.
- **API description:** `GET /v1/openapi.json` lists every route, its parameters, bodies, errors and security scheme; a test checks the keyed routes it names are served.
- **Numbered pages:** a JSON source whose own URL carries a page number (a shop's `/products.json?limit=250&page=1`) may set `pageParam: "page"` instead of listing `extraUrls`. A run reads `maxPagesPerRun` pages (up to 50) from where the last run stopped, goes on while a page has items, and starts again from the first after an empty page; each run adds to what earlier runs found (WJ-913). Set `retentionHours` long enough that every page is read again before its items expire.
- **Location lists:** a mapping may list several paths for `location` (`["city", "state", "country"]`). Only the last path is read as a country (a two-letter code there becomes its name); a code earlier in the list, such as a US state, stays as given. List the country last (WJ-912).
- **Picking from a list:** a mapping path part `addresses[address_purpose=LOCATION]` takes the first element of that array whose field has that value (`"addresses[address_purpose=LOCATION].city"`); no match leaves the field unset (WJ-915).
- **Leaving pages out of a crawl:** `pathExclude` (same pattern rules as `pathPattern`) skips the paths that match it whole, such as a board's category pages beside its listings (WJ-915).
- **Mapping:** a field a source does not map, or whose value is not text, a number or true/false, is left out. It is never filled with the record.

## Production limitations

This is an isolated **single-instance MVP**, not a publicly scalable service. Its JSON file store persists across process restarts on one mounted persistent disk only; multi-replica operation can corrupt state. Before production, migrate to PostgreSQL transactions, distributed job queue/locks and a shared rate limiter (today's is per process), run source licensing/privacy reviews, add monitoring and verify production deployment behind TLS. No external API consumers should be provisioned before those controls are in place.

### One outside consumer: WonderArk (2026-11-11, WJ-815)

One outside consumer, `wonderark`, is provisioned for the prospect data API (`/v1/prospects/`, `docs/PROSPECT_DATA_API.md`). What was hardened for it:

- Outside consumers are an administrator's setting (`POST /v1/admin/settings`, Sources → Import → Prospect data), off by default. The old `GATEWAY_ALLOW_EXTERNAL_CONSUMERS=1` still turns it on for a deployment that set it.
- Its key holds the five prospect scopes and no module scope; a key never holds both kinds. It gets 403 on every module route, and no module route can read the `businesses` or `channels` datasets.
- Every prospect request names its tenant (`X-Tenant-Id`), and each tenant has a monthly allowance of searches and paid units, with a platform-wide paid cap.
- It sees only sources whose reviewed definition sets `externalRedistributionAllowed: true`.

Live providers (WJ-822): `src/providers/` holds one adapter per official API (`google_places`, `apollo`, `data_gov_in`, `youtube`, `podcast_index`, `reddit`), asked only when a prospect search names it, each with 8 seconds. Contact providers (WJ-825): `hunter` and `apollo` answer `contacts` (people looked up live, never cached, stored or logged), and `apollo` answers `enrich` with `allowPaid`. This package holds no provider key: the host passes them in per request (`prospectHooks.providerKeys`), and a provider without its key answers `needs_setup`. Answers are never written to the listings table; they may be kept in memory for the provider's `providerCacheHours` setting (Google Places: 0).

Still true: the per-key rate limit is per process, so a shared limiter is needed before a second outside consumer (owner decision `prospects-gateway-hardening`).

