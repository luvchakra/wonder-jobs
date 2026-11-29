# External data sources — what each module imports, and what's open

*As of 2026-10-31, `main` at `bef99e3`. Owner: the WonderWorks session. Update this file in the same PR as any change to a module's sources.*

Every module's listings come from two places: **WonderWorks' own** (what people and organisations post in the app) and **outside sources** that WorksLake reads for it. This file lists every outside source we use, every option we looked at, what state each is in, and what is still open. "Open" below means *free to read*; "paid" means a fee, a licence or a signed agreement.

**How to read the status column**

| Status | Meaning |
|---|---|
| **Live** | In the code, on by default, no credential needed. |
| **Needs key** | In the code, shows "Needs setup" until the server has the credential (env var). |
| **Off by default** | In the code but disabled until an admin turns it on. |
| **Do not use** | Registered, never read: needs a signed agreement first. |
| **Researched** | Not built. Notes say whether it is worth building. |
| **Rejected** | Not worth it, with the reason. |

"Responds" means the endpoint answered HTTP 200 from our build machine on 2026-10-31. It does **not** prove the data is good, complete or licensed for our use.

---

## 0. Why WonderWorks was not getting data — live diagnosis, 2026-10-31

Each module's real search was run against the live feeds (no mocks). What came back, and why:

| Module · query | Result | Why |
|---|---|---|
| Internships · "marketing" | 36 results (Himalayas 29, SmartRecruiters 5, Arbeitnow 1, Jobicy 1) | Free feeds work. **Adzuna, Jooble and USAJOBS: Needs setup** (no credential) — these are the India and US sources, so India coverage is thin. The Muse, Remote OK, Remotive: 0 for this query. |
| Internships · "software", Pune | 3 results (Himalayas) | Same: the India-strong sources are the ones without keys. |
| Teaching · "english teacher" | 15 results (Himalayas only) | **Adzuna and Jooble: Needs setup.** WonderWorks schools: 0 (no school has posted a match). |
| **Talent & Services · "designer"** | **0 results** | **A bug, now fixed (below).** Freelancer.com returned 39 pros; WorksLake dropped all 39 as "too old". |
| Therapists · "counselling" | 1 result | Only WonderWorks' own practitioners until an admin registers the OpenStreetMap practices (WJ-600). |
| Events · "music" | 1 result | Only WonderWorks' own events; no outside source yet. |

**The Talent & Services bug.** A directory profile has no posting date, so its "posted" date was the day the freelancer made their account (often years ago). WorksLake serves only postings from the last two weeks (`domain/jobs/age.ts`), so every pro was removed (`tooOld: 39` in the search metadata). Fixed in `server/services/sources.ts`: a pro is not a dated posting, so it carries no date and isn't judged for age. After the fix the same search returns 39. This source has never returned a result before.

**Tried and not kept.** Adding the free feeds Internships uses (career sites, SmartRecruiters, Remotive, Remote OK, Jobicy, Arbeitnow) to Teaching returned 0 teaching jobs for "english teacher" and "maths tutor": those boards are almost all tech roles. They would only add six calls to every Teaching search, so they were not added. More free feeds do not fix Teaching; the Adzuna and Jooble keys do.

**What is still blocking data, in order of effect**
1. **Missing credentials** for Adzuna (Jobs, Internships, Teaching), Jooble (Internships, Teaching) and USAJOBS (Internships). Free to get; the owner must create the accounts and set the env vars (§11). *In the environment this was run in, none of them were set; whether they are set on production is still unverified.*
2. **Few WonderWorks postings**: the app's own schools, pros, practitioners and events are the only supply for Therapists, Events, Co-founders and Buy, Sell & Rent.
3. **Narrow queries on small remote feeds.**

---

## 1. How imports work (the rules every source follows)

- **WorksLake keeps one dataset per module.** A source belongs to one module; another module's sources and listings never appear in its searches (`module` column, `server/<module>/sources.ts`). Jobs' built-ins are in `server/jobslake/registry.ts`.
- **A source is a definition plus a provider.** The definition (id, provider, category, geography, `secretRef`, capabilities) says what it is; the provider fetches and maps it to the module's listing shape. A new source needs: the definition, the provider, a test with a recorded sample, and a row here.
- **Real data only** (CLAUDE.md). A source without its credential says **Needs setup**; a failed fetch says **Unavailable**; nothing is seeded, sampled or filled in. Every search shows what was searched, where, and per-source counts.
- **No scraping.** A source with no open API stays **Do not use** until a partnership hands over an endpoint and credential, a test passes, and an admin confirms the signed agreement (`docs/PARTNER_INTEGRATIONS.md`). WorksLake never scrapes a portal.
- **Credentials** are server env vars (`secretRef: "env:…"`) or encrypted admin-entered secrets (`server/secrets.ts`); never sent to the browser, never logged.
- **Outside listings link out.** Apply opens the source's own page; WonderWorks never submits to an outside site on the person's behalf except through the helper, on the employer's own page, with their opt-in (CLAUDE.md, AI and agent governance).
- **Retention and caching.** WorksLake keeps postings it has seen in a warm pool and serves a search from a cache for up to 24 hours. Any licence we sign must allow that (see §10).

---

## 2. Summary

| Module | Outside sources in code | Free/open | Paid or agreement | Biggest open issue |
|---|---|---|---|---|
| **Jobs** | 20 outside (19 free, 1 paid; 4 need a free key) plus WonderWorks employers; 5 partner portals not in use | Yes (15) | TheirStack (paid); LinkedIn, Indeed, Naukri, foundit, TimesJobs (agreement) | Credentials on production unverified; partner portals not started |
| **Internships** | 11 outside | Yes (all 11; 3 need a free key) | none | Same credentials; quality of "internship" detection varies by source |
| **Teaching** | 3 | Yes | none | No live-vacancy feed for Indian schools; coverage thin |
| **Talent & Services** | 2 (+ OpenStreetMap built, an admin registers it) | Yes | none | Nothing else is open; supply must come from WonderWorks pros; Freelancer.com terms (§6 issue 4) |
| **Therapists** | 1 (+ OpenStreetMap practices built, an admin registers it) | — | none | No register or directory is open; practices only, nothing verified |
| **Co-founders** | 4 | Yes | Reddit and Product Hunt (keys) | People and teams by consent; outside posts and startups (Hacker News, Y Combinator live; Reddit, Product Hunt keyed) |
| **Events & Social** | 0 | Researched: Ticketmaster | — | No India-strong open feed |
| **Buy, Sell & Rent** | 0 | none found | eBay (partner contract) | No open data; scrapers carry terms risk |

---

## 3. Jobs

Dataset `jobs`. Source of truth: `server/jobslake/registry.ts`, `domain/jobs/sources.ts`.

### Current sources

| Source | Kind | Access | Status | Notes |
|---|---|---|---|---|
| WonderWorks employers | WonderWorks | own | **Live** | Companies' own postings; unverified companies say so |
| Greenhouse | ATS | official public API | **Live** · responds | Public boards of companies WorksLake knows |
| Lever | ATS | official public API | **Live** · responds | Same |
| Ashby | ATS | official public API | **Live** | Same |
| SmartRecruiters career sites | ATS | official public API | **Live** · responds | Swiggy, Freshworks, Bosch, Continental, Delivery Hero, LinkedIn, ServiceNow (last two added 2026-11-01, WJ-544), Equinox (~790 US club roles, added 2026-11-29, WJ-930) |
| Workday career sites | ATS | public jobs endpoint each career site's own page reads (`/wday/cxs/<tenant>/<site>/jobs`) | **Live** · responds | 2026-11-26 (WJ-872): insurers, reinsurers and brokers — Everest, RGA, MS Reinsurance, MS Amlin, AXIS, Arch, Markel, Hiscox, AIG, Travelers, The Hartford, Allstate, Corebridge, Berkshire Hathaway Homestate, Manulife, Prudential plc, Swiss Life International, Marsh McLennan, Brown & Brown, HUB International. 2026-11-29 (WJ-897), each checked live: Citi, Mastercard, State Street, BlackRock, Pfizer, GSK, Johnson & Johnson, Abbott, Medtronic, CVS Health, NVIDIA, Salesforce, Adobe, Intel, HP, Boeing, 3M, Target, Nike. 2026-11-29 (WJ-930), each checked live (total open jobs the endpoint reported): Barclays 629, Morgan Stanley 1,096, Deutsche Bank 1,150, Bank of America 1,974, Wells Fargo 1,282, Capital One 2,053, U.S. Bank 1,181, PNC 1,543, Truist 1,302, TD 1,622, Synchrony 23, FIS 535, Fiserv 430, S&P Global 361, LSEG 679, Equifax 174, PwC 3,709, Accenture 2,000+, Thomson Reuters 560, Elsevier 197, JLL 2,000+, AstraZeneca 1,365, Novartis 882, Sanofi 1,434, MSD 765, BMS 686, Amgen 1,855, Gilead 400, Baxter 596, Thermo Fisher 3,189, GE HealthCare 1,114, Philips 767, Stryker 1,461, Labcorp 1,643, DaVita 3,235, Sutter Health 1,309, McKesson 694, Cardinal Health 827, Cigna 489, Humana 320, Elevance 205, TJX 9,519, Lowe's 12,654, The Home Depot 959, Gap 225, Chipotle 189, Mondelēz 1,400, Caterpillar 951, GE Vernova 2,195, GE Aerospace 601, General Motors 584, Chevron 126, AT&T 1,134. Each checked live. **Terms pending: Workday tenant terms** (Workday publishes no API terms for this endpoint; confirm per employer or with Workday). Not found on Workday under standard site names: Swiss Re, Munich Re, Hannover Re (SuccessFactors), SCOR, Gen Re, Chubb, Zurich, Allianz, AXA XL, Aon, Gallagher, WTW, ICICI Lombard, HDFC ERGO. |
| JazzHR career sites | ATS | public feeds | **Live** | HackerEarth, Ebizon, ProcDNA and more |
| The Muse | aggregator | public API | **Live** · responds | Key env `THEMUSE_API_KEY` is read; check whether it is required or only raises limits |
| Jobicy | aggregator | public API | **Live** · responds | Salary where disclosed |
| Remote OK | aggregator | public API | **Live** · responds | Latest 100 per search |
| Himalayas | aggregator | public API | **Live** · responds | Newest postings scanned |
| Himalayas part-time | aggregator | public API | **Live** | Part Time mode |
| Freelancer.com gigs | aggregator | public API | **Live** · responds | Gig mode; client not named publicly |
| Working Nomads | aggregator | public JSON (`/api/exposed_jobs/`) | **Live — terms pending** | Added 2026-11-01 (WJ-544). ~35 newest remote jobs, no search. Confirm with Working Nomads that reuse of the feed's listings is allowed |
| We Work Remotely | aggregator | public RSS (`/remote-jobs.rss`) | **Live** | Added 2026-11-01 (WJ-544). Newest 100 remote jobs, no search. Its feed page allows any use with attribution ("Anyone can use the feed, all we ask is that you attribute the links back to We Work Remotely"); cards name it as the source. Read by the app directly, so the gateway's 2 MB limit doesn't apply here |
| Remotive | aggregator | public API | **Off by default** · responds | Public feed exposes only a handful of listings |
| Arbeitnow | aggregator | public API | **Off by default** · responds | Europe-focused |
| Adzuna India | aggregator | official API, free tier | **Needs key** | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` |
| Adzuna India part-time | aggregator | same keys | **Needs key** | Part Time mode |
| Cutshort (gateway crawl, `apps/data-gateway/sources/cutshort-jobs.json`) | Indian job board | sitemap + schema.org JobPosting | **Paused until Test & Activate — terms pending** | Added 2026-11-01 (WJ-546), geography IN. Live crawl returned real postings. Confirm Cutshort's terms allow reuse |
| apna (gateway crawl, `apps/data-gateway/sources/apna-jobs.json`) | Indian job board | sitemap + schema.org JobPosting | **Paused until Test & Activate — terms pending** | Added 2026-11-01 (WJ-546), geography IN. Entry-level and field jobs across Indian cities. Live crawl returned real postings. Confirm apna's terms allow reuse |
| Amazon Jobs — India, UAE, Saudi Arabia, UK, US (gateway, `apps/data-gateway/sources/amazon-jobs-*.json`) | employer | public search JSON of amazon.jobs (`/en/search.json?country=…`) | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-897). Local gateway test: India 1,000, UAE 82, Saudi Arabia 59, UK 733, US 1,000 dated listings (newest first, 100 a page). Operations, warehouse, delivery, support and corporate roles. Employer shown as Amazon; the legal entity is kept as an attribute. Confirm Amazon's site terms allow reuse |
| JPMorgan Chase, Oracle (gateway, `jpmorganchase-careers.json`, `oracle-careers.json`) | employer | Oracle Recruiting Cloud public job-search API (`/hcmRestApi/resources/latest/recruitingCEJobRequisitions`) | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-897). Local test: 1,000 dated listings each (newest 5 pages of 200; JPMC lists ~6,700, Oracle ~2,900). US, India, UK. JPMC's robots.txt answers 403: confirm with each employer |
| SmartRecruiters boards — Bosch India, Primark UK, Domino's US, AbbVie, Sutherland India (gateway, `bosch-india.json`, `primark-uk.json`, `dominos-us.json`, `abbvie-careers.json`, `sutherland-india.json`) | ATS | SmartRecruiters Posting API, no key | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-897). Local test: Bosch India 701, Primark UK 75, Domino's US 500 (drivers, store teams), AbbVie 500, Sutherland India 51 dated listings. Store, delivery, pharma and BPO roles. Confirm each employer's and SmartRecruiters' terms |
| Greenhouse boards — Deliveroo, Agoda, Tamara (gateway, `deliveroo-careers.json`, `agoda-careers.json`, `tamara-careers.json`) | ATS | Greenhouse Job Board API, no key | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-897). Local test: Deliveroo 197 (UK, Gulf), Agoda 328 (Asia incl. India), Tamara 37 (Riyadh, Dubai). The two big boards are read without descriptions (the gateway's 2 MB limit) |
| PlacementIndia (gateway crawl, `placementindia-jobs.json`) | Indian job board | sitemap (`sitemap/latest_job_details.xml`, ~10,000 jobs) + schema.org JobPosting | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-897). One local crawl run read 17 dated listings (2 s apart, 45 s a run; later runs carry on). Office, sales, data-entry, driver and field jobs in Indian cities. Confirm PlacementIndia's terms |
| NHS Jobs (built-in `nhsjobs`) | government portal | public XML search API (`/api/v1/search_xml?keyword=…&location=…`), no key | **Live — terms pending** | Added 2026-11-29 (WJ-897). England and Wales' NHS vacancies: nurses, doctors, pharmacists, carers, admin, with pay and closing date. Asked on search: the words and up to two places, 3 pages of 10 each. Live check: "nurse" 28, "pharmacist" in Manchester 9, "healthcare assistant" in London 13 after the title check. Confirm with the NHS Business Services Authority |
| WorkIndia, apna, Shine, Internshala (gateway crawls, `workindia-jobs.json`, `apna-trades-jobs.json`, `shine-jobs.json`, `internshala-jobs.json`) | Indian job boards | role pages → job pages with schema.org JobPosting | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-930), geography IN. The non-tech families: driver, delivery, warehouse, security, cook, housekeeping, nurse, pharmacist, hotel, retail, bank, insurance, legal, office, accounts and fresher jobs. Local runs of the gateway's crawler (2 s apart, 45 s budget): job pages found / dated listings read in one run: WorkIndia 141 / 10, apna 125 / 9, Shine 140 / 11, Internshala 243 / 7; every 6 hours, later runs carry on. Same pattern the Teaching session used for teaching jobs on these sites. Confirm each site's terms |
| Bayt.com Gulf (gateway crawl, `bayt-gulf-jobs.json`) | Gulf job board | country pages → job pages with schema.org JobPosting | **Paused until Test & Activate — terms pending** | Added 2026-11-29 (WJ-930), UAE, Saudi Arabia, Qatar, Kuwait, Oman, Bahrain. One local run found 331 job pages and read 11 dated listings (hotels, sales, engineering, admin); every 6 hours. robots.txt disallows the global /en/jobs/ search, not the country pages. Confirm Bayt's terms |
| Recruitee career sites | ATS | official public API (Offers, no key) | **Live** | Added 2026-11-05 (WJ-550) through WorksLake's shared connector `server/jobslake/recruitee.ts` (company list exported for other modules). bunq, Channable, Holded (24/12/6 offers, checked live) |
| Personio career sites | ATS | official public XML feed (no key) | **Live** | Added 2026-11-05 (WJ-550) through `server/jobslake/personio.ts`. 1KOMMA5° (325), ottonova, CLARK, tado°, hokify. Mostly DACH |
| NAV pam-stilling-feed (Norway) | government | official feed, private token by email | **Needs key — not built** | `NAV_PAM_STILLING_FEED_TOKEN` in Settings → API keys; owner decision `nav-feed-token`. Built against the real feed once the token exists (incremental, inactive ads removed) |
| CareerOneStop / NLx (US state job banks) | government | needs NLx Governance Board approval | **Researched** | Owner decision `nlx-approval` |
| JSearch (RapidAPI, OpenWeb Ninja) | aggregator (Google for Jobs: LinkedIn, Indeed, Naukri, foundit, TimesJobs, career sites) | API key (`JSEARCH_API_KEY`, small free tier needs a RapidAPI account; paid plans) | **Needs setup** · built | Owner said "yes add JSearch" (2026-11-05), replacing the earlier rejection. Built-in On-search Jobs source `jsearch` (WJ-553): asked once per worded search, one request per country named, under a daily cap `JSEARCH_DAILY_MAX` (default 150; past it "Daily limit reached"); keeps the board (`via LinkedIn`) and prefers the employer's direct apply link; licensed, never served to API keys. **Terms pending:** JSearch collects Google for Jobs listings; neither Google nor the boards have agreed; confirm JSearch/RapidAPI terms on storing and showing results. |
| Jooble | aggregator | official API, free key | **Needs key** | Added 2026-11-01 (WJ-545) through WorksLake's shared connector. `JOOBLE_API_KEY` |
| USAJOBS | portal | official API, free key | **Needs key** | Added 2026-11-01 (WJ-545), US federal jobs. `USAJOBS_API_KEY`, `USAJOBS_EMAIL` |
| TheirStack | aggregator | **licensed, paid per job** | **Needs key** | `THEIRSTACK`; asked only when free sources fall short |
| LinkedIn, Indeed, Naukri, foundit, TimesJobs | portals | partner API | **Do not use** | None has an open search API; see `docs/PARTNER_INTEGRATIONS.md` for who to contact and what to ask |

### Options not built

| Option | Open/paid | Verdict |
|---|---|---|
| Hacker News "Who is hiring" via Algolia API | Open | Researched. Free, no key; posts hold contact emails (personal data) and terms are unclear. Low value for India. |
| Bundesagentur für Arbeit Jobsuche API (German federal job board, open data via bund.dev) | Open, public client id | Researched 2026-11-01. Answered 403 from our servers (a block, not a terms question): not built. Retry from the deployment before deciding. |
| Findwork.dev | Free key | Researched 2026-11-01. Tech jobs API, answers 401 without a key. Worth adding as "Needs setup" (`FINDWORK_API_KEY`, signup findwork.dev) if tech coverage is thin. |
| Reed.co.uk | Free key | Researched 2026-11-01. UK jobs API, 401 without a key. Low value for India; worth it only for UK searches. |
| Careerjet partner API | Free affiliate id | Researched 2026-11-01. Global aggregator incl. India; needs an affiliate id and the user's IP/user agent per call. Candidate for a later pass. |
| India pass 2026-11-01 (WJ-546) | — | **National Career Service** (ncs.gov.in): no API, feed or sitemap; owner decision `ncs-data-access`. **data.gov.in**: no live-vacancy dataset. **Naukri, foundit, Shine, Instahyre**: 403 to our servers (a block); owner decision `india-boards-blocked`. **WorkIndia**: JobPosting pages; the gateway can now follow its sitemaps (WJ-512), but WorkIndia answers the gateway's own fetcher 403 even for robots.txt (bot protection; curl gets 200), so it's a technical barrier and not built. **iimjobs, hirist**: no sitemap at the usual path. Added Cutshort and apna (gateway) and boards for Toast, Hevo Data, Fam, SpotDraft, Bureau. |
| More company boards | Open | Ongoing. 2026-11-01 (WJ-544) added Razorpay, InMobi, HackerRank, Observe.AI (Greenhouse), Paytm, Zeta, Mindtickle (Lever), Sarvam AI, PostHog (Ashby); probed ~90 India-strong slugs, kept only boards that answered with the named company's jobs. Phonepe, Swiggy, Flipkart, Zomato, Dream11, Postman, BrowserStack and others aren't on these public APIs. 2026-11-26 (WJ-886), insurance: Coalition, Counterpart, Federato, Sixfold (Greenhouse); Lemonade, Kin Insurance, Openly, Bestow, Zego, Marshmallow, Alan, Flock, Akur8, Tractable (Ashby); Sure (Lever). Each was checked live and answered with the named company's jobs. Hippo, Next Insurance, Root, Acko, Digit, Policybazaar, Plum, the brokers (Marsh McLennan, Aon, WTW, Gallagher, Howden) and the reinsurers aren't on these public APIs; most large insurers and reinsurers post on Workday career sites: 20 of them are read through the Workday connector (WJ-872, row above). |
| Jobs pass 2026-11-29 (WJ-897) | — | **Blocked (403, a technical barrier, not built):** GulfTalent, CV-Library and TimesJobs sitemaps; Freshersworld answers the gateway's robots.txt fetch 403 (its active-jobs sitemap and JobPosting pages are otherwise fine). **No JobPosting data in the page (rendered in the browser):** hirist.tech, iimjobs. **Stale:** Shine's job sitemaps list pages that now 404. **Not reached from here:** Naukrigulf (timed out), the Guardian Jobs feed (refused by this environment's network), DWP Find a job (503), Microsoft careers API (no answer). **Bundesagentur für Arbeit** still 403. **Workday tenants not verified** (the endpoint answered 429, a rate limit, so they were left; retry later from the deployment): Barclays, HSBC, Novartis, AstraZeneca, Accenture, PwC, Philips, bp, Chevron, Morgan Stanley, Deutsche Bank, UBS, Goldman Sachs, American Express, FIS, Fiserv; Walmart, Dell, Comcast, Wells Fargo and Genpact answered 422 (site name not found). **Eightfold career APIs** (Qualcomm, PayPal, Amex, Morgan Stanley, Vodafone, Micron) answered with no jobs. **SmartRecruiters:** Sodexo and Accor list only outside India, the Gulf, the UK and the US. **ATS probe of ~100 Indian and Gulf companies:** most aren't on the public Greenhouse, Lever or Ashby APIs; Careem's board has 9 jobs (not added). |
| Jobs pass 2 2026-11-29 (WJ-930) | — | **Workday:** of the first pass's 429 tenants, Barclays, Morgan Stanley, Deutsche Bank, PwC, Accenture, Philips, AstraZeneca, Novartis, Chevron, FIS and Fiserv now answer and were added, and so does Wells Fargo (422 then) under `WellsFargoJobs`; HSBC, UBS, bp, American Express, Walmart, Dell, Comcast and Genpact answer 422 under every site name tried (the site name is unknown; their career pages front Workday with their own sites). Also 422: Kenvue, Eaton, CBRE, Aramark, Hilton, Marriott, Hyatt, Walgreens, Best Buy, Kroger, UPS, Takeda, Lilly, Bayer, Astellas, Boston Scientific, Zimmer Biomet, Quest, UHS, Tenet, HCA, Ascension, Kaiser, Providence, Baylor Scott & White, CommonSpirit, Kohl's, Starbucks, Sainsbury's, DP World, Majid Al Futtaim, Al-Futtaim, Chalhoub, Moody's, Experian. Kyndryl's site lists 1 job; FedEx's lists Latin America only (not added). **Blocked:** Dubizzle (Incapsula bot challenge), RetailChoice and NursingNetUK (403), Naukrigulf (timed out again), Caterer.com (no answer). **SmartRecruiters:** Visa, IKEA, Wipro, Noon, Talabat, Careem, Emaar, Aramex, Majid Al Futtaim, Chalhoub, Marriott, Hilton, IHG, Jumeirah, Rotana and others have no public SmartRecruiters board under their names. |
| USAJOBS (all federal jobs) | Open, key | Already used for Internships and Teaching through WorksLake's shared connector (`server/jobslake/usajobs.ts`); Added to Jobs 2026-11-01 (WJ-545); see Current sources. |
| Jooble | Free key | Already used for Internships and Teaching through WorksLake's shared connector (`server/jobslake/jooble.ts`); Added to Jobs 2026-11-01 (WJ-545); see Current sources. |
| Coresignal job/people data | Paid | Researched (vendor). Priced by volume; only if TheirStack is not enough. |

### Open issues
1. **Production credentials unverified.** Whether `ADZUNA_*`, `JOOBLE_API_KEY`, `USAJOBS_*`, `THEMUSE_API_KEY`, `THEIRSTACK` are set on the Vercel project could not be checked: the Vercel connector is denied on team `wonder-team4` until the owner authorises it. Until then, treat every **Needs key** row as *not confirmed live*.
2. **Partner portals not started.** Nothing has been sent to LinkedIn, Indeed, Naukri, foundit or TimesJobs; each needs a business conversation, not code.
3. **Free feeds can change without notice.** There is no monitoring of per-source health beyond the search's own "Unavailable" line.
4. **Duplicates across sources** are folded by WorksLake; quality is judged by eye, not measured.

---

## 4. Internships

Dataset `internships`. Source of truth: `server/internships/sources.ts`, `providers.ts`.

| Source | Access | Status | Notes |
|---|---|---|---|
| WonderWorks companies | own | **Live** | Postings in Internships → Company |
| Unstop internships | public JSON list | **Live** · responds · terms pending | India's largest open internship list, with stated stipends (74 for "marketing" on 2026-11-01). **terms pending:** no published reuse terms, and robots.txt disallows `/api/*`; confirm with Unstop |
| Workable job board | public JSON | **Live** · responds · terms pending | Workable career sites worldwide, strong in India (Bengaluru, Pune, Noida). **terms pending:** robots.txt doesn't disallow it, but Workable's terms don't state reuse; confirm with Workable |
| Idealist internships (gateway crawl) | sitemap + schema.org JobPosting | **Paused** until Test & Activate · terms pending | Nonprofit internships, US and worldwide (WJ-582): `sitemap-internships-en-1.xml`, about 160 pages, each JobPosting typed INTERN. A local run of the gateway's crawler read 21 valid listings in one 45 s run. **terms pending:** confirm Idealist's terms allow reuse |
| WayUp internships (gateway crawl) | sitemap + schema.org JobPosting | **Paused** until Test & Activate · terms pending | US student internships (WJ-582): about 4,500 internship pages in its listings sitemap ("Intern" in the path), every 4 hours. A local run read 21 valid listings in one run. **terms pending:** confirm WayUp's terms allow reuse; robots.txt disallows only /api/ and admin paths |
| Personio and Recruitee career sites | public job feeds (WorksLake's shared connectors) | **Live** · responds | Internships (WJ-584): Personio's own intern, working_student and trainee types; Recruitee's internship and traineeship codes. Live on 2026-11-05: Personio 56 roles (mostly 1Komma5°: internships, working-student roles and German apprenticeships), Recruitee 0 on its three boards |
| Find an apprenticeship (UK) | DfE Display Advert API v2 (free key) | **Needs setup** | Live apprenticeship vacancies in England (WJ-583), Open Government Licence v3; 150 requests per 5 minutes. `FIND_APPRENTICESHIP_API_KEY`, free: https://developer.apprenticeships.education.gov.uk/third-party-accounts/register. No keyword search: the newest 300 vacancies are asked and the student's words filter them. Employer contact details are never read |
| ReliefWeb internships | open API (approved app name) | **Needs setup** | Humanitarian and development internships worldwide (WJ-582), type Internship. `RELIEFWEB_APPNAME`, free on request: https://apidoc.reliefweb.int/parameters#appname |
| Apna internships (gateway crawl) | sitemap + schema.org JobPosting | **Paused** until Test & Activate · terms pending | India (WJ-581): Apna's job-listing sitemaps, internship pages only (`/job/*/*intern*`). **terms pending:** confirm Apna's terms allow reuse; robots.txt allows it |
| Company career sites (Greenhouse, Lever, Ashby) | public API | **Live** · responds | Internship-titled roles only. Internships also asks 15 intern-heavy boards (WJ-580): Paytm, InMobi, Sarvam AI, FamPay, Hevo Data (WJ-581), Waymo, Jump Trading, Lyft, Point72, IMC, Pinterest, Samsara, Verkada, Sigma Computing, Scale AI, Akuna Capital, Roblox |
| SmartRecruiters career sites | public API | **Live** · responds | |
| Remotive | public API | **Live** · responds | |
| Remote OK | public API | **Live** · responds | |
| The Muse | public API (level = Internship) | **Live** · responds | |
| Himalayas | public API | **Live** · responds | |
| Arbeitnow (Praktikum) | public API | **Live** · responds | Germany |
| Jobicy | public API | **Live** · responds | |
| Adzuna India | free key | **Needs key** | `ADZUNA_APP_ID/KEY` |
| Jooble | free key | **Needs key** | `JOOBLE_API_KEY` |
| USAJOBS student internships | free key | **Needs key** | `USAJOBS_API_KEY`, `USAJOBS_EMAIL`; US only |

| Internshala internships (gateway crawl) | sitemap + schema.org JobPosting | **Paused** until Test & Activate · terms pending | India (WJ-940): `internshala-internships.json`, its internship sitemap (about 7,300 pages; the crawler takes the newest 5,000). robots.txt disallows /internship/details/ and /internship/search/, not /internship/detail/. Local run 2026-11-29: 14 valid in one 45 s run; later runs carry on. **terms pending:** confirm Internshala's terms allow reuse (decision `internshala-partnership`) |
| Higherin (gateway crawl) | sitemap + JobPosting | **Paused** · terms pending | UK (WJ-940, formerly RateMyPlacement): about 2,050 placements, internships, apprenticeships and graduate schemes; 18 valid per run |
| InternSG (gateway crawl) | pages + JobPosting | **Paused** · terms pending | Singapore (WJ-940): 18 valid of its 20 listed internships |
| Platsbanken via JobTech (gateway) | open-data API, no key | **Paused** · terms pending (CC0 to confirm) | Sweden (WJ-940): trainee, internship, praktikant, examensarbete, praktikplats searches: 53 valid |
| Unstop internships (gateway) | public JSON list, paged | **Paused** until Test & Activate · terms pending | India (WJ-940): the whole open list stored on a schedule, alongside the live per-search provider. 663 valid in one run (12 pages). robots.txt now allows /api/public/*. **terms pending:** confirm Unstop's terms |
| Amazon Jobs internships (gateway) | careers site JSON | **Paused** · terms pending | Worldwide (WJ-940): `base_query=intern`, intern/apprentice/trainee titles only: 476 valid (5 pages) |
| MyCareersFuture internships (gateway) | government job-search API | **Paused** · terms pending | Singapore (WJ-940): `search=intern`, 5 pages a run: 464 valid |
| Built In internships (gateway crawl) | pages + JobPosting | **Paused** · terms pending | US and remote (WJ-940): 13 valid per run of 82 pages. Its ld+json script type is written `ld&#x2B;json`; the gateway now reads that (small generic change, `collect.mjs`, tested) |
| MyJobMag Nigeria, Kenya, South Africa (gateway crawl) | pages + JobPosting | **Paused** · terms pending | Africa (WJ-940): internship, graduate-trainee, attachment and learnership pages: 11, 10 and 11 valid per run from 82, 73 and 77 pages |
| Bosch, ServiceNow, Continental, Delivery Hero, Ubisoft (gateway) | SmartRecruiters Posting API | **Paused** · terms pending | Worldwide (WJ-940): `q=intern`, intern/working-student/Praktikum/apprentice/trainee/stage titles only: 290, 25, 29, 31 and 11 valid |
| UNDP internships (gateway) | Oracle Recruiting Cloud API (site CX_1) | **Paused** · terms pending | UN country offices worldwide (WJ-940): 19 valid |
| 23 more company boards | Greenhouse, Lever, Ashby | **Live** · responds | Added to `INTERN_BOARDS` (WJ-940), each with open intern roles on 2026-11-29: Palantir 45, Astranis 38, Formlabs 36, Lucid Motors 30, SpaceX 17 (apprentices), Tower Research 16 (incl. Gurgaon), Optiver 16, Schonfeld 15, Epic Games 13, Riot Games 13, Virtu 12, DRW 7, Snowflake 7, Squarepoint 5, Flow Traders 3, PDT Partners 3, Robinhood 3, Perplexity 3; and Celonis 11, DoorDash 9, Isar Aerospace 8, HelloFresh 4, Tanium 4 |
**Not added:** LinkedIn (blocks automated access: a technical barrier), the AICTE and NATS internship portals (no API or feed). **India pass (WJ-581), not readable:** AICTE internship portal, NATS, DRDO and data.gov.in didn't answer from WorksLake's servers (outside India); NITI Aayog 403; RBI bot check; PM Internship Scheme only after sign-in; ISRO a standing scheme, not dated openings; Naukri and Foundit 403; LetsIntern not genuine (spam pages); Shine and Freshersworld carry no JobPosting data. Owner decisions `india-gov-internships` and `internshala-partnership` are on the Setup to-do. **Looked at, not added (WJ-582):** Germany's Bundesagentur Jobsuche API (internships as Praktikum) refused us (403); Impactpool's sitemap lists organisations and articles, not internships. **Looked at, not added (WJ-580):** Sweden's JobTech "praktik" ads (open CC0 data, but few internships and Swedish-only titles), UK Find an apprenticeship API (free key; its v2 response format couldn't be checked without one, so a parser would be untested), SimplifyJobs' GitHub internship lists (no licence), Naukri (refuses automated requests: 403).

**Internships pass 2026-11-29 (WJ-940), tried and not added:** AICTE's new internship portal answers now but draws its listings in the browser from its /api/, which robots.txt disallows, and has no listing pages to read; Prosple (India, UK, Canada, Australia) 403; Gradcracker and Glints behind a bot check (403); Welcome to the Jungle refuses job pages (403), though its sitemaps answer; Kalibrr refuses job pages (403); Shine.com refuses the gateway's own client (403 on robots.txt, while curl gets 200: a technical barrier, not passed; Teaching's Shine source fails the same way from here); WorkIndia's internship pages list no postings; Cutshort's intern pages are mostly years old (stale); JPMorgan Chase via Oracle gave only 19 interns in 2,400 postings (Built In carries them); Bayt's internship page lists mostly non-intern roles; CERN's SmartRecruiters board holds staff posts, not its student programmes; Indian companies probed (about 50 on Greenhouse, Lever and Ashby) have no public boards; Experian (5 interns) too few. Leads from the first Internships session, also not added: StudentJob (generic JobPosting, not the vacancy), IIMJobs and Hirist (no JobPosting), Foundit, Brightnetwork, Milkround, ngobox, apprenticeshipindia.gov.in, climatebase, Youth4work (403), erasmusintern and UNjobs (bot check), Lawctopus and unjobs.org (robots Disallow: /), NoticeBard (stale), Opportunity Desk and Opportunities for Africans RSS (no employer per item, which Internships needs), Freshersworld (robots.txt refuses the gateway).

**Open issues**
1. **Detection.** "Is this an internship?" relies on the source's flag or the title; sources that don't flag it miss roles and some include false matches.
2. **Stipend and duration are often not stated** by outside postings; the app says "not stated" rather than guessing.
3. **India coverage**: Unstop and Workable now add key-less India internships; Adzuna and Jooble (key-gated) add more.
4. **AICTE/NATS** could be approached as partners if the owner wants them.

---

## 5. Teaching

Dataset `teaching`. Source of truth: `server/teaching/sources.ts`.

| Source | Access | Status | Notes |
|---|---|---|---|
| WonderWorks schools | own | **Live** | Schools, colleges and coaching centres post here |
| Adzuna India teaching jobs | free key | **Needs key** | |
| Jooble teaching jobs | free key | **Needs key** | |
| Himalayas teaching jobs | public API | **Live** | Remote and online tutoring |
| Adzuna teaching jobs — UK, US, Canada, Australia, NZ, South Africa, Singapore (`teach_adzuna_world`) | free key (same as India) | **Needs key** | Adzuna API terms; a salary is shown only when the ad states it (Adzuna's `salary_is_predicted` is never shown). A place in a search asks only its country. |
| USAJOBS teaching and education jobs (`teach_usajobs`) | free key + registered email | **Needs key** | US federal, public domain data (e.g. Bureau of Indian Education, DoD schools). Only titles that say teacher/teaching. |
| Arbetsförmedlingen JobTech, Sweden (`teach_jobtech`) | public API, no key | **Live** | CC0 (Platsbanken ads via JobSearch, occupation field Pedagogik). Contact emails and phone numbers are removed from ad text; each ad links to its own Platsbanken page. Asked only when a search names no place or a Swedish one. |

**Researched, not built**

| Option | Open/paid | Verdict |
|---|---|---|
| UDISE+ teacher counts (data.gov.in, AIKosh; Open Government Licence – India) | Open, downloads only | Context, not listings: teachers and vacancies by district. Newest sets found are 2019-20; one Rajya Sabha annexure cites 2024-25 state totals. |
| State teacher-recruitment boards | Open pages, no API | Would be per-state scraping; terms unverified. Not recommended without permission. |
| EdJoin, California school jobs (`apps/data-gateway/sources/edjoin-california-schools.json`) | Gateway crawl of public JobPosting pages | **Paused — terms pending** | Confirm EdJoin's terms allow reuse. robots.txt allows everything and lists its sitemap; pages carry JobPosting JSON-LD. Its server answers 406 to a request whose Accept header lacks `*/*`; the gateway's Accept fallback (shared-layer PR) fixes it. Tested 2026-11-05 with that header: 7 listings within 20 s. Register, /test, then the owner activates. |
| TeachAway, international and ESL teaching (`.../teachaway-international.json`) | Gateway crawl of public JobPosting pages | **Paused — terms pending** | Confirm TeachAway's terms allow reuse (a recruiter: written permission may be better). robots.txt allows `/teaching-jobs-abroad/`. |
| jobs.ac.uk (university lecturers and teaching posts) (`.../jobs-ac-uk.json`) | Gateway crawl of public JobPosting pages | **Paused until Test & Activate — terms pending** | Confirm jobs.ac.uk's terms allow reuse (written permission may be better). robots.txt disallows only `/job/feedback/` and `/enhanced/fp/`. Its sitemap redirects to another host (S3) and its browse pages redirect bots to the home page, so the source reads a search-results page's job links (`/search/?keywords=lecturer`, the latest 25 per run). Tested 2026-11-05: 6 listings within the 20 s test cap. |
| K12JobSpot, SchoolSpring, eTeach UK | Open robots.txt | Checked 2026-11-01: sitemaps list no job pages with JobPosting data, so no crawl source. |
| Academic Positions, SchoolJobs | robots.txt disallows | Not built (a site that refuses us is recorded and skipped). |
| Fifth pass (2026-11-29, WJ-1011): with the gateway's page reader (13.7a) and a new crawl option, `firstPages` (a sitemap listed newest first: read only its first N pages; a small generic gateway change), two large sites were added as paused crawls (rows above), and the module now reads a deadline as such pages print it ("18 Jan, 2027", "March 21, 2027"). **Not added:** internationalscholarships.com (about 2,000 pages, readable, but deadlines are mostly year-less, "April 1", or blank, and many pages date from 2016–2019, so open listings can't be told from closed ones); scholarshipdb.net (403 to our requests); Scholarships360's RSS feed (round-up posts only; its pages are crawled instead); shiksha.com and collegedunia.com (403); careers360 (no scholarship pages in its sitemaps); Indian government schemes for 2026-27 (NSP closed on 31 October; ICCR in May): nothing open to read. |
| Fourth pass (2026-11-29, WJ-1010): about 90 candidates fetched; the 15 rows above dated 2026-11-29 were added as module providers (`server/scholarships/sources.ts`) rather than gateway files, because each needs fixed values a gateway mapping can't state (the platform as provider, kind "project", the field) and the wider deadline reading the module's feeds use. They also widened `statedDeadline` ("the deadline is December 2, 2026", "Closing date: 1st December 2026"), so the older feeds now find more deadlines. **Refused us** (Cloudflare challenge or 403, not bypassed): ScholarshipSet, ScholarshipTab, fundsforNGOs, World Scholarship Forum, FindAPhD, ethglobal.com, IndiaBioscience, Codabench, EURAXESS (403 "Sorry"), Smart India Hackathon (403), MastersPortal/ScholarshipPortal (403); scholarshipunion.com's category feeds (its main feed works). **Unreachable from our servers:** armacad.info (521), allopportunitiesonline.com, ofyp.org, scholarshiphub.org, scholarshipshowcase.com, fellowshipsandscholarships.com, inspire-dst.gov.in (proxy 502), indiascienceandtechnology.gov.in and aicte-india.org (connection reset), LFX Mentorship's API (TLS handshake refused), motachashma.com (503). **No feed or no listings:** Youthop and HeySuccess (feeds 404), After School Africa (empty feed), Advance Africa, TWAS, jobs.ac.uk PhDs (feed 404), ProFellow (feed holds articles and round-ups only), Greatyop (feed holds 2019–2020 posts), CSC UK (news only), UKRI opportunity feed (research council calls for organisations, not students), Noticebard (posts from 2024–25), Study Abroad Nations (articles), grabscholarships.com (posts from 2024), MyGov RSS (contests mixed with news and jobs, no dates), IIT Bombay RSS (tenders and news), UGC RSS (404), myScheme API (401 without its site's key), DST calls (Next.js app, no listing data), Vidyasaarathi and the National Scholarship Portal (no feed or structured data on the listing page), DAAD database and CampusBourses (results load through their own app only), grants.at (no structured data), MLH (events page has no structured data and no JSON), DrivenData, HeroX, Outreachy, Code for GovTech, itch.io jams (no feed or JSON found), AIcrowd (`challenges.json` 500), DoraHacks (405), Topcoder v5 (404), Challenge.gov (no API), Google Summer of Code (no 2027 programme yet; re-check in February). **Not added:** Lawctopus (Indian law competitions; robots.txt disallows all agents but search engines, and only about 4 of 48 posts are competitions), WeMakeScholars and internationalscholarships.com (sitemaps of thousands of pages without schema.org listings; a crawl would need the shared layer's Next.js-style reader and terms review), AtCoder (HTML only).

Third pass (2026-11-03): **scholarship-positions.com** redirects automated requests to a Cloudflare page (not bypassed). **Youthop**, **ScholarshipsAds** (feeds 404), **Opportunities for Youth** (403), **After School Africa** (feed redirects to its home page): no feed. **LFX Mentorship**: its API still answers "being upgraded" (503). **Buddy4Study** through the gateway: its scholarship pages carry no schema.org listing types the gateway reads (JobPosting, Event, Product, Service, LocalBusiness), only Next.js page data, so a gateway crawl needs a new capability (asked of the shared layer).

India pass (2026-11-01): FreeJobAlert RSS, SarkariResult, Jagran Josh | Feeds and articles | Not built | FreeJobAlert's `/feed/` (100 recent government, university and institute notices) names no employer, only free text in the title, so a card would show the aggregator as the employer. The others have no feed or JobPosting data. |
| India pass: KVS, NVS, UGC, state boards, school and university career pages | Official sites | Not built | kvsangathan.nic.in and navodaya.gov.in did not answer from our servers (connection failed); recorded and moved on. No Indian school group or university careers page checked publishes JobPosting data (Teachmint's does, but its roles are its own staff). Partner uploads are the route: see Setup to-do. |
| School boards on Recruitee (`teach_recruitee`) and Personio (`teach_personio`) | Public ATS job boards, no key | **Live** | Each school's own published jobs (Recruitee `/api/offers/`, Personio `/xml`), via the shared connectors. Boards checked live 2026-11-05: Berlin Metropolitan School, Novakid, Brighterly (Recruitee); Bavarian International School, Berlin Brandenburg International School, Schiller International University (Personio). Only posts whose title says teaching are kept. Terms pending: confirm each ATS's public-feed terms allow reuse. More boards: add the school's `{slug}` to `server/teaching/boards.ts` after opening it. |
| Teaching: more sources, 2026-11-05 | Research | No new source | Adzuna's 7 English-speaking countries (the world source) and India (`teach_adzuna_in`) are already queried; USAJOBS already searches "teacher" (DoDEA teacher posts match; needs the key set). EURAXESS, NZ Education Gazette, HigherEdJobs and AcademicTransfer have no usable API. Recruitee and Personio school feeds wait for the Jobs session's builders. NAV (Norway) needs a private token: Setup to-do `teaching-nav-token`. |
| Germany BA Jobsuche | Unofficial, undocumented terms | Not built: no documented reuse rights. |
| France Travail "Offres d'emploi" | Key + signed licence, attribution | Deferred: needs the owner to accept the licence. |
| Careerjet | Key; terms to confirm | Deferred until the partner terms are read. |
| Canada Job Bank open data | Monthly CSV (OGL – Canada) | For the gateway (shared-layer session), not a live API. |
| NZ Education Gazette, Australian state boards, TES | No feed or API | Not built (would be scraping). |
| Greenhouse boards of school operators, Jobicy education | Open APIs | Tried: no teaching posts (Jobicy's are not teaching). |
| India | No open source | Best route is gateway partner uploads from schools and recruiters (shared-layer session). |
| Careers360-style vacancy estimates (~3.57 lakh vacant posts, 2025) | News analysis | Not a feed. |

**More sources, 2026-11-29 (WJ-950; owner, 2026-11-28: "go deeper, look for more sources")**

Each was fetched on 2026-11-29 with the gateway's own validate-and-fetch code against the live site; the count is what one run (or the few pages tried) returned. Gateway sources are in the catalogue, paused until Test and Activate. Every one is **terms pending** (what to confirm is in its permission evidence); none is stated as cleared.

| Source | File / id | Kind | Place | Tested |
|---|---|---|---|---|
| School networks' own job boards | `teach_school_boards` (`server/teaching/boards.ts::TEACHING_ATS_BOARDS`) | Public ATS boards, no key: SmartRecruiters (KIPP, Uncommon Schools), Greenhouse (Achievement First, Edmentum, Democracy Prep, Saga Education, Harlem Village Academies, IXL Learning), Lever (Rocketship, Mastery Schools, KIPP SoCal), Ashby (Stepful, Primer, Preply) | US, remote | **Live.** 14 boards, about 400 teaching-titled posts between them (KIPP has 562 posts in all; a search reads its first 100). Terms pending: each platform's public job-board terms. |
| Academic Jobs Online | `academic-jobs-online.json` | RSS | Global | 103 teaching and faculty posts of 278 |
| MathJobs.Org | `mathjobs.json` | RSS | Global | 140 of 269 |
| Times Higher Education Unijobs | `the-unijobs.json`, `the-unijobs-professor.json` | RSS (newest 20 per keyword) | Global | 20 + 20 |
| The Chronicle of Higher Education Jobs | `chronicle-jobs.json` | RSS | US, global | 19 |
| Inside Higher Ed Careers | `inside-higher-ed-careers.json` | RSS | US | 20 |
| MLA Job List | `mla-job-list.json` | RSS | US, global | 18 |
| HigherEdJobs, higher-education faculty | `higheredjobs-education-faculty.json` | RSS (one category; more categories at higheredjobs.com/rss) | US | 13 of 16 |
| MyCareersFuture, Singapore | `mycareersfuture-teaching.json` | Public JSON API, paged | Singapore | 179 of the first 200 (about 1,800 match "teacher") |
| FacultyPlus | `facultyplus-india.json` | Crawl of its newest posts | **India** | 4 of 12 pages (only current posts carry JobPosting data) |
| apna, teaching | `apna-teaching-jobs.json` | Crawl of teacher, tutor, lecturer job pages | **India** | 5 of 6 pages; 51 found |
| WorkIndia, teaching | `workindia-teaching-jobs.json` | Crawl | **India** | 2 of 6 pages; 69 found |
| Internshala, teaching jobs | `internshala-teaching-jobs.json` | Crawl | **India** | 4 of 10 pages; 91 found |
| Shine.com, teaching | `shine-teaching-jobs.json` | Crawl | **India** | 6 of 6 pages; 40 found |
| PlacementIndia, teaching | `placementindia-teaching-jobs.json` | Crawl | **India** | 6 of 6 pages; 68 found |
| Tes Jobs | `tes-jobs.json` | Crawl of its jobs sitemap | UK, international schools | 6 of 6 pages; about 7,300 vacancies listed (5,000 read per cycle) |
| Ajarn.com | `ajarn-thailand.json` | Crawl | Thailand | 6 of 6 pages; 100 found |
| NZ Education Gazette | `nz-education-gazette.json` | Crawl of its sitemap | New Zealand | 6 of 6 pages; 1,040 found |

A crawl reads up to 30 pages a run and adds to earlier runs, so the India sources fill over several days. A feed whose organisation is in another field now says so (`organizationFrom`, a small generic gateway option: Academic Jobs Online and MathJobs name it in `dc:creator`, HigherEdJobs in the description).

**Tried 2026-11-29, not added**

| Source | Result |
|---|---|
| Canada Job Bank search feed | Answered once (89 entries), then reset the connection on every later request; not built. |
| The Muse, NSTA / ACM / NAIS / ASCD career centres, Jora India, JobsInJapan, AcademicKeys, Schools Week, Azim Premji Foundation, Seriousteachers, GaijinPot | Refused the fetch (Cloudflare challenge, 403 or no answer); recorded and skipped. |
| EURAXESS | Its jobs feed answers 403. |
| Guardian Jobs | Closed (redirects to a notice). New Scientist Jobs: closed. |
| Remotive, Remote OK, Working Nomads, Arbeitnow | Open APIs, but 0–1 teaching posts each on the day. |
| AcademicTransfer (NL) | Pages carry JobPosting data, but robots.txt sets Crawl-delay 10 (4 pages a run) and none of those read was a teaching post. |
| Freshersworld, Education Posts (Ireland), TEFL.com, eslbase, Teacher Horizons, GoAbroad, WA and Queensland government jobs | No JobPosting data on listing pages, or no listing pages a crawl can reach. |
| H-Net, PhilJobs, HERC, Earthworks | No feed at the addresses tried. |
| Ed-tech and school boards with no teaching posts on the day | Khan Academy, Coursera, Udemy, GoStudent, Outschool, Cambly, Relay, Minerva, Guild, BASIS, Unacademy, Newton School (boards answer; none had a teaching-titled post). No public board found for Cuemath, Vedantu, BYJU'S, PhysicsWallah, upGrad, LEAD, Orchids, VIBGYOR or Teach For India on the six platforms. |
| KVS, NVS, state boards, Indian university recruitment pages | Not re-tried: the 2026-11-01 result stands (no feed or JobPosting data; KVS and NVS don't answer from our servers). |

**Second pass, 2026-11-29 (WJ-951): India, the Gulf, school groups**

Each was fetched on 2026-11-29 through the gateway's own validate-and-crawl code against the live site (one short run each; a crawl carries on from where the last run stopped, so the counts grow over runs). All are gateway sources in the catalogue, paused until Test and Activate, and all are **terms pending** (what to confirm is in each one's permission evidence).

| Source | File | Kind | Place | Tested |
|---|---|---|---|---|
| JobsInEducation.net | `jobsineducation-india.json` | Crawl of its newest-jobs sitemap, read from each page's Next.js data (school, city, posting and closing dates) | **India**: schools, colleges, coaching, ed-tech | 10 of 10 pages; its sitemap lists 10,000 jobs posted in November 2026 (5,000 read per cycle, 50 pages an hour). Some posts name the employer only as the site shows it ("Renowned College"). Contact details (masked on the page) are never read. |
| Nord Anglia Education careers | `nord-anglia-careers.json` | Crawl of its SuccessFactors sitemap, through the page reader (`pageMeta`: School, Location, Job Posting Date) | Gulf, India, Asia, Europe, Americas | 7 teaching posts of 12 pages; sitemap lists 300 vacancies (about 170 teaching, 42 in the Gulf, 13 in India) |
| GEMS Education careers | `gems-education-careers.json` | Crawl of the newest jobs its `/en/` page links (JobPosting) | **UAE** | 10 of 10 pages |
| Taaleem careers | `taaleem-careers.json` | Same platform as GEMS | **UAE** | 9 of 10 pages |
| Bayt.com teacher jobs | `bayt-teaching-gulf.json` | Crawl of the UAE, Saudi, Qatar and Kuwait teacher-jobs pages (30 posts each) | **Gulf** | 10 teaching posts of 19 pages read in one run (121 found) |

Two small generic gateway changes came with them: the page reader matches a label written with its colon ("School:") only to the page's own "School:" line, so a search filter of the same name earlier on the page is passed over; and a JSON-LD block that fails to parse because of raw line breaks or an escaped apostrophe in its strings (GEMS's and Taaleem's) is read again with those fixed (`collect.mjs::lenientJson`).

**Tried 2026-11-29 (second pass), not added**

| Source | Result |
|---|---|
| foundit.in (Monster India), Quikr Jobs, GulfTalent | Refused the fetch (403); skipped. |
| Naukrigulf, Laimoon, jobhai | Did not answer from our servers. |
| Naukri, TimesJobs, Talentmate | Listing and job pages are drawn by script, with no JobPosting or page data a crawl can read. |
| 21K School (on Keka) | Its Keka board's pages are drawn by script and its job links sit on another host; no feed found. |
| ISP (Jobvite), Cognita | No public job listing found at the addresses tried (Jobvite sends to a "job not found" page). |
| Indian and global tutoring and ed-tech boards on Greenhouse, Lever, Ashby, Workable and SmartRecruiters | PlanetSpark, Bhanzu, BrightChamps, Codeyoung, JetLearn, Cuemath, Vedantu, Toppr, Extramarks, Eruditus, Great Learning, Simplilearn, Scaler, Masai, Coding Ninjas, Leverage Edu, Teachmint, LEAD, Suraasa, Varsity Tutors, Chegg, Lingoda, italki, Wyzant, Kaplan, Kumon, Mathnasium, Teach For America, City Year, IDEA, BASIS, Amplify, Newsela and others: no board on those platforms, or no teaching-titled post on the day. Indian ed-techs mostly hire through Keka, Darwinbox or Zoho Recruit, whose boards have no documented public feed. |
| TeacherOn and similar tutor-request sites | Not built: posts are private individuals' requests for tutors. |

**Open issues**
1. **No official Indian school-vacancy feed.** Coverage comes from six Indian job sites' teaching pages (above, once activated), Adzuna/Jooble keys, and schools posting on WonderWorks.
2. **Private schools and tutors** mostly hire through channels with no API.
3. **Minors:** the platform doc marks Teaching as a sensitive module (minors). Any outside source must not carry student data.

---

## 6. Talent & Services

Dataset `services`. Source of truth: `server/services/sources.ts`.

| Source | Access | Status | Notes |
|---|---|---|---|
| WonderWorks pros | own | **Live** | Local, visit-based work and remote projects |
| Freelancer.com experts | public directory API | **Live** · responds | Remote freelancers; public profiles only. **Terms concern, see Open issues 4** |
| OpenStreetMap businesses | open data (ODbL) via the data gateway | **Built** (2026-11-01, WJ-591); an admin registers the four definitions, tests and activates them | Local trades: plumber, electrician, AC (`hvac`), carpenter, painter, electronics repair. Four gateway definitions (`apps/data-gateway/sources/osm-services-{north,west,south,east}.json`), 24 cities, one Overpass query per city (15 km around the centre, named businesses with a `craft` tag only), collected **weekly**, read in-process by `server/services/sources.ts` and never per user search. Shows name, trade, nearest city, own website if tagged, a link to the OSM page and "© OpenStreetMap contributors" on the card and the page; **no phone or email is copied**. Owner decision 2026-11-01 (relayed by the shared-layer session): "allow OpenStreetMap business listings for services and therapists". |

**Researched**

| Option | Open/paid | Verdict |
|---|---|---|
| Upwork | GraphQL API; talent search needs the "Freelancer Profile - Read And Write Access" permission and an approved API key (support.upwork.com "Request an API key"); the developer pages returned 403 to our fetch, so its terms were not read in full. A search result says its documentation limits storing data to 24 hours and that its terms need results attributed to Upwork | Rejected unless a partnership is agreed and its terms are read: WorksLake stores what it collects. |
| Foursquare Places | Free sandbox, then pay per call (the pricing page's two free figures disagree: 10,000 calls vs 500 at $0). Rating and tip fields are Premium | **Rejected for WorksLake**: its usage guidelines allow caching only of the place id; "Pay as You Go and Sandbox customers get no caching permitted"; Enterprise only 24 hours on the device. WorksLake keeps what it collects. |
| Google Places | Not read in this pass | Rejected on the same ground as Foursquare until its caching terms are read; its terms are known to restrict storing results. |
| Houzz professionals (houzz.in) | public directory pages via the data gateway (crawl) | **Built** (2026-11-01, WJ-592); terms pending: confirm Houzz allows automated reading; an admin registers the ten definitions, tests and activates them | Design, build & renovation: interior designers, architects, design-build firms, contractors, kitchen & bath, flooring, tile & stone, landscape. Ten definitions `apps/data-gateway/sources/houzz-*.json` (16 listing pages each, 15 profiles a page, 2 s delay, daily at most, businesses only, no phone or email), read in-process by `server/services/sources.ts`, never per search. Shows name, category, city, rating and reviews if the page states them, link to the Houzz profile and "Houzz (houzz.in)". **Refused from our server (403-class, 2026-11-05):** the 2026-11-04 scheduled import failed on every Houzz definition with "Cannot verify robots policy"; the site answers 200 from outside Vercel, so it blocks our production host. Not worked around (a block is not a terms question); owner decision `houzz-wedmegood-blocked`. |
| WedMeGood vendors (wedmegood.com) | public vendor profiles, found from its sitemaps, via the data gateway (crawl) | **Built** (2026-11-01, WJ-593; owner: "yes, add WedMeGood"); terms pending: WedMeGood terms of use on automated access; an admin registers the four definitions, tests and activates them | New trade "Wedding & events": photographers, makeup artists, decorators, caterers, mehendi artists, planners, DJs, choreographers, priests, bartenders, entertainers, pre-wedding shoots (wear, jewellery, cards, cakes, favours, accessories and venues are left out). Four definitions `apps/data-gateway/sources/wedmegood-vendors-{1..4}.json`, one per vendor-profile sitemap (~38,000 profiles in the first), 20 profiles a run, hourly at most, 2 s delay; robots.txt (Content-Signal search=yes, ai-train=no) allows `*` and disallows `/profile/*/reviews/*`, which is never read. Trade and city come from the page's BreadcrumbList (kept by the gateway as `breadcrumb`); name, rating and review count from its LocalBusiness block; no phone, email or street. Coverage grows over days: a run reads at most 20 pages, and the first 5,000 profiles of each sitemap are reachable. **Refused from our server (403, 2026-11-05):** the 2026-11-04 scheduled import failed on every WedMeGood definition with "Source responded 403"; the site answers 200 from outside Vercel, so it blocks our production host. Not worked around; owner decision `houzz-wedmegood-blocked`. |
| **Fresha salons & spas** (fresha.com) | public city pages via the data gateway (`structured`, 9–13 pages a definition) | **Built** (2026-11-29, WJ-970); terms pending: Fresha's terms on automated reading; paused until an admin tests and activates | Trade **Beauty & wellness** (new): hair and beauty salons, barbers, nail and waxing salons, brows and lashes, spas, massage. 19 definitions `fresha-{in-1..7,gb-1..4,us-1..3,au-1..3,ae-1..2}.json`, from its landing-page sitemap; India's 91 city pages (therapy centres and aesthetics clinics left out) give about 400 salons in 20 cities, the UK ~5,600, US ~4,900, Australia ~3,800, UAE ~1,900 (live dry run 2026-11-29). Name, town, rating; a map link given as "website" is never shown. robots.txt disallows /search*, not /lp/. |
| **ThreeBestRated India** (threebestrated.in) | sitemap crawl of its trade-in-city pages (each an ItemList of three LocalBusiness) | **Built** (2026-11-29, WJ-970; lead from the first Talent & Services session, re-verified); terms pending | 16 definitions `threebestrated-in-*.json`, one per trade (electricians, plumbing, carpentry, painting, pest control, AC, cleaning, packers and movers, interior designers, builders, wedding planners and photographers, caterers, event managers, beauty parlours, gyms), ~80 cities each, 15 pages a run (2 s apart), daily; dry run 40–45 businesses a run each; the sitemap lists 1,279 of these city pages, ~3,800 businesses in all. The trade comes from the breadcrumb ("Best Rated › Agra › Electricians"). robots.txt disallows /employeeaccess/, /status/, /submitreviews*, not these pages. |
| **WeddingBazaar** (weddingbazaar.com) | sitemap crawl of vendor profiles (ProfessionalService, BeautySalon, FoodEstablishment) | **Built** (2026-11-29, WJ-970; lead from the first session, re-verified); terms pending | 9 definitions `weddingbazaar-*.json`: photographers (~23,800 profiles listed), makeup artists (~25,800), planners (3,105), decorators (3,530), mehndi artists (3,282), choreographers, DJs, entertainers, pandits; dry run 14–17 vendors a run each; caterers left out (their profiles are FoodEstablishment, which the gateway doesn't read as a business); 20 profiles a run every 3 hours at most, adding to earlier runs (the crawler reaches the first 5,000 of each sitemap). The trade comes from the profile's address. Its CDN refuses plain curl but answered the gateway's own requests, robots.txt included. |
| **Hotfrog India** (hotfrog.in) | free business directory, links crawl from trade-and-city search pages to each business's page (LocalBusiness) | **Built** (2026-11-29, WJ-970); terms pending: Hotfrog's terms | 12 definitions `hotfrog-in-*.json`, one per trade (plumbers, electricians, carpenters, painters, pest control, packers and movers, cleaning, interior designers, AC, wedding photographers, planners, caterers), six cities each (rotated, 12 cities in all); a run reads 20 business pages (1.5 s apart), every 3 hours at most, and adds to earlier runs: 30–60 businesses a definition, ~600 in all. The trade comes from the definition's attribution ("Hotfrog India · Plumbers"). Businesses list themselves on Hotfrog. |
| **Yellow Pages US** (yellowpages.com) | trade-and-city pages via the data gateway (`structured`, 7 cities a definition, 2 s apart) | **Built** (2026-11-29, WJ-970); terms pending | 7 definitions `yellowpages-us-*.json`: plumbers, electricians, house cleaning, movers, painters, roofers, landscapers in New York, Los Angeles, Chicago, Houston, Phoenix, Dallas, Atlanta; 30 a page; dry run ~1,180 businesses from six trades (150–210 each); **painters timed out** twice on its first page (kept: the admin's Test shows whether it answers). Its pages are slow (3–4 s) and it answered **503** to a quick series of requests, so one trade a definition. robots.txt disallows /listings/ and review actions, not these pages. |
| **Yellow Pages Canada** (yellowpages.ca) | search pages via the data gateway (`structured`, 10 cities a definition) | **Built** (2026-11-29, WJ-970); terms pending | 6 definitions `yellowpages-ca-*.json`: plumbers, electricians, movers, house cleaning, painters, pest control; ~30 a page. |
| **Yellow Pages Australia** (yellowpages.com.au) | trade-and-city pages via the data gateway (`structured`, 14 pages a definition) | **Built** (2026-11-29, WJ-970); terms pending | 3 definitions: plumbers, electricians, cleaning, removalists, painters, pest control in 7 cities: ~1,170 businesses (dry run). Many listings state no town, so they answer searches without a place only. |
| Tried and refused, 2026-11-29 (WJ-970) | | Not built | **WeddingWire India, Hitched (UK), Matrimonio.com (IT), Bodas.net (ES)** (one platform, The Knot Worldwide): 36 vendors a page as schema.org data, but robots.txt answers 403 to the gateway; owner decision `weddingwire-group-blocked`. **Clutch, GoodFirms, DesignRush, Sortlist, Agency Spotter, Checkatrade, Yell, MyBuilder, HomeAdvisor, Angi, Trustpilot**: 403. **Cylex India, Gympik, Booksy, Porter**: robots.txt didn't load for the gateway. **Manta**: robots.txt disallows its category pages. **Brownbook, ShaadiDukaan, Weddingz, ServiceMarket**: 404 on the pages tried. **Thumbtack**: 7 pros a page, relative addresses. **hipages, Oneflare**: no town or no own page per business. **NoBroker packers, UrbanPro**: one record a page (UrbanPro's tutors are mostly individuals). **Lawrato**: individual advocates, and its JSON-LD doesn't parse. **Magicpin, Urban Company, Vagaro, Rated People, Grotal**: no structured listings. |
| India pass 2 (2026-11-01, WJ-594) | OpenStreetMap trades; Indian directories; government open data | OSM: **built** (more trades in the four existing definitions); others not built | OSM now also asks for tilers, roofers, glaziers, plasterers, stonemasons (Design, build & renovation), photographers and caterers (Wedding & events), up to 600 a city. Not built: **Asklaila** (robots allows `/listing/`, but gzipped sitemaps, 58 KB pages and **no structured data**); **Sulekha** (provider pages return 403: a barrier, not a terms question); **WeddingWire.in** (open robots, but its vendor sitemaps list category/city pages only, and its vendors overlap WedMeGood; possible later as a links crawl); **Justdial/IndiaMART/Quikr/UrbanPro** (as before); **TradeIndia/ExportersIndia** (manufacturers and exporters, not services); **data.gov.in Udyam** (only district counts; the unit list has no API until requested, see the owner decision `udyam-list-api`). More cities are the shared-layer city table (`wonderworks/find/cities.ts`), not this module. All services gateway definitions now carry `"geography": ["IN"]`. |
| Mappls (MapmyIndia) Nearby search | REST key (`access_token`, free "Start for free" console signup: https://auth.mappls.com/console/) | **Not built** (2026-11-05, WJ-599): terms conflict with how we store listings; owner decision `places-api-licence` | Best India POI coverage, but its API terms say the user "shall not create copies of MMI Products in the form of Cache to avoid paying fees", "shall not use MMI Products to build commercial applications and products without paying a fee", must show "Powered by Mappls", and may not show the content on a non-Mappls map. The documented Nearby response has `placeName`, `placeAddress`, `eLoc`, phone and email fields (not guaranteed) but **no coordinates, city, category or website**; free quota not published; small-trade coverage unconfirmed. |
| TomTom Places (Search API) | free key, 2,500 calls a day | **Not built**: its terms prohibit storing results (caching only under conditions, Maps API Terms §12, not confirmed) | WonderWorks stores listings in WorksLake, which that forbids. |
| HERE Discover | free plan | **Not built**: standard plans cap how long results may be kept (reported as 30 days; permanent storage needs an enterprise licence), unconfirmed | Needs a licence call. |
| Mapbox Search Box /category | 25,000 calls a month free | **Not built**: results can't be stored or redistributed except through the paid permanent API | Conflicts with storing listings. |
| UK Companies House | free key, OGL | **Not for Services**: UK companies, not India, and a company register isn't a trade directory | Fits a UK module, if one is ever added (companies only, never directors). |
| Yelp Fusion | trial, then paid | **Skipped** (shared-layer session) | |
| Geoapify Places (OSM-based) | Free 3,000 credits a day; its Places FAQ says results may be cached, stored and redistributed with attribution to OpenStreetMap (and to Geoapify on the free plan); the pricing page says the free plan may be used commercially, its terms say "with some limitations in production" | Possible: needs a free key and a call to confirm the production limit. Its trade categories (plumber, electrician) were **not** verified; the page lists `service` generally. Not built. |
| Overture Maps Places | Bulk GeoParquet on S3/Azure, no query API; per-source licences (CDLA Permissive 2.0, Apache 2.0, CC0); the Places theme names no single licence; India coverage unverified | Not built: needs a bulk-file pipeline, not an API. Worth a spike if OpenStreetMap proves thin. |
| Guru.com | Returned 403 to our fetch | Not checked. |
| PeoplePerHour | Site returned an empty page; no developer API found | Not checked. |
| Fiverr, Toptal | No public API found | Rejected. |
| Scraping services for freelancer sites (Apify and similar) | Paid per result | Rejected: terms-of-service risk, and our rule is no scraping. |

**Open issues**
4. **Freelancer.com's terms (read 2026-11-01).** Its API Terms (21 Dec 2017) say cached Data "should" be refreshed "at least every 24 hours", "for performance reasons only", and that "You may not copy or store any Data ... except to the extent permitted"; its User Agreement says "Our feedback ratings belong to us and may not be used for any purpose other than facilitating the provision of Seller Services via the Website". The directory endpoint itself is not in the documentation we could read. Today a search keeps these pros in WorksLake's warm pool and **shows their rating**. **Owner decision 2026-11-01: keep it live, terms to be confirmed by the owner later (terms pending: caching beyond 24 hours; showing ratings).**
5. **Personal data (§12.6).** Freelancer.com pros are individuals who did not opt in on WonderWorks. OpenStreetMap is businesses only, with no email (a practice's published phone is kept for Therapists).
6. **Overpass.** Its wiki (read 2026-11-01) says the main instance is overloaded, that regular use should stay under 100 queries and 10 MB a day (the weekly collection is well inside that), and that "commercial use should use self-hosted or paid Overpass servers". The definitions use `overpass-api.de`; the owner picks the endpoint before activating, and the gateway source starts paused.
7. **The gateway's consent gate** is passed by `publicBusinesses: true` (services and therapists, WJ-500, #480): no `consentVerified` is claimed for OpenStreetMap.
1. **Was returning nothing at all** — fixed 2026-10-31 (see §0). It now returns the Freelancer.com pros for a search. **Nothing else is open**, so supply for local services must come from pros listing on WonderWorks.
2. **Freelancer.com data is remote work only.** Client details need OAuth and are not used.
3. **Ratings:** the Freelancer.com feed carries its own rating where it gives one; WonderWorks' reviews are separate and are not mixed with it.

---

## 7. Therapists

Dataset `therapists`. WonderWorks practitioners (`server/therapists/sources.ts`) and, once an admin registers it, OpenStreetMap practices (below).

**Built (2026-11-01, WJ-600): OpenStreetMap practices and clinics**

| Item | Detail |
|---|---|
| Source | OpenStreetMap, open data (ODbL), through the data gateway. Four definitions, `apps/data-gateway/sources/osm-therapists-{north,west,south,east}.json`, the same 24 cities as Talent & Services, one Overpass query per city (15 km around the centre), collected **weekly**, read in-process by `server/therapists/sources.ts`, never per user search. They start paused; an admin adds them from Platform → Sources → Partners & gateway → Add from catalogue, then Test & activate. |
| What it asks for | Named features tagged `healthcare=psychotherapist\|counselling\|psychologist`, or `amenity=clinic\|doctors` with a `healthcare:speciality` of psychiatry, psychotherapy, psychology or clinical psychology. |
| Practices only | The gateway admits it as `publicBusinesses` (WJ-500), claiming no opt-in. A mapped name is kept only if it carries a word for a practice (clinic, centre, counselling, psychology, wellness, foundation…); a name that is only a person's ("Dr. Anita Sharma") is left out (`isPracticeName`). A clinic named after its doctor ("Neuro Clinic … Dr. Dinesh Chouksey") is kept: it is a business mapped as one (owner, 2026-11-02, WJ-603). |
| Shown | Name, kind of practice, the nearest city (derived from its position, never an address), its own https website if tagged, a link to its OpenStreetMap page, and "© OpenStreetMap contributors" with the licence link on the card and the page. "Listed on OpenStreetMap". |
| Contact | The practice's published `phone` (or `contact:phone`; the first number only) and its own https website, shown on its details page as Open their page, Call and View on OpenStreetMap (WJ-602). |
| Never shown or copied | Email, address, fee, languages, focus, licence, qualifications, rating, "verified" or any claim. It can't be booked in WonderWorks and has no public share page. |
| Needs the owner | Terms pending: the licence (ODbL) is clear; **confirm where the weekly collection runs**. The public `overpass-api.de` says regular use should stay under 100 queries and 10 MB a day (the weekly collection is well inside that) and that commercial use should use its own or a paid server. The definitions use `overpass-api.de`; pick the endpoint before pressing Test & activate. No key. |
| Owner decisions | 2026-11-01 (relayed by the shared-layer session): "allow OpenStreetMap business listings for services and therapists"; data-source terms are confirmed later (CLAUDE.md, "Finding data sources"). |

Still not built: any register or directory of individuals; licence checks; crisis resources (legal wording first).

**India pass (2026-11-01, WJ-601): researched, nothing new built**

| Candidate | Finding | Verdict |
|---|---|---|
| National Hospital Directory, All India Health Centres Directory, Hospital Directory 2015 (data.gov.in, on AIKOSH) | Open under GODL (Government Open Data Licence – India). General hospitals and health centres (names, address, geo-code, ownership, specialisations), **not mental-health specific**; the AIKOSH page for the National Hospital Directory says frequency **Static**, file dated **2017** (9.9 MB); the health-centres directory is a 2016 snapshot (page updated 2019). `data.gov.in` itself refused connections from our build network, so its API (a free key, per its developer pages) was not tried. | Not built: stale and general; listing a 2017 hospital as a counselling option would not be genuine. Owner decision recorded on Setup to-do. |
| District Mental Health Programme (DMHP) districts | MoHFW publishes "List of Approved DMHP Districts" as a PDF by state; no per-clinic directory, no contact data, figures differ by source (743, 767 or 780 districts). | Not a source of practices. |
| Tele-MANAS (14416) cells | A helpline network, not a directory of practices; 42 to 53 cells reported inconsistently; no official per-cell list. | It is a **crisis resource**: its wording and placement wait on legal review, not built. |
| Clinic and practice sites with schema.org JSON-LD | No Indian chain of clinics with open `MedicalClinic` or `LocalBusiness` markup and permissive robots.txt was identified; the well-known directories (Practo, Psychology Today, Amaha-style listings of individuals) are individuals or forbid it. | Nothing to crawl yet. If a specific practice chain is named, the gateway's crawler can take it (practices only). |
| More OpenStreetMap cities | The cities table is shared with Talent & Services; a business is given its nearest city, so adding cities changes both modules. | Not done in a module PR: the shared-layer session owns the table. |
| `geography` on gateway definitions | Now read by the gateway and Data → Import (WJ-510); the shared-layer session added `["IN"]` to the osm-therapists files. | Done. |

**Researched**

| Option | Open/paid | Verdict |
|---|---|---|
| India registries: RCI Central Rehabilitation Register (clinical psychologists), NMC Indian Medical Register (psychiatrists) | Public lookups, no open API or download found | Not importable. Counsellors are on no statutory register. A national database project (SocialCops with the Live Love Laugh Foundation) was described; whether it is public is unconfirmed. |
| US NPI Registry (NPPES) | Open, free API, 2,100-result cap | US only; not useful for India. |
| Commercial directories (TherapyRoute: about 1,200 India listings) | Private | Rejected: unverified, not licensed. |

**Open issues**
1. **No outside individuals.** OpenStreetMap practices only; importing individual practitioners needs licence verification, consent and the health-data compliance the platform doc requires.
2. **Searches are now kept** in the client's own account (WJ-445); consider a Clear option or expiry.

---

**Key-based sources for the UK and US (2026-11-05, WJ-605): keys and owner decisions only, nothing fetched yet**

| Source | Status | What is known | What is missing |
|---|---|---|---|
| CQC Syndication API (England) | Needs setup: `CQC_API_KEY` (free; api-portal.service.cqc.org.uk) | Registered care providers and locations, incl. independent mental-health and therapy services; OGL v3; a `partnerCode` request parameter is asked for. Practices only. | The portal's API documentation needs a sign-in, so the base URL, key header, filters and location fields are unverified; no fetcher is written from guesses. Terms pending: OGL attribution wording and any caching limit. |
| NHS Service Search API v3 (England) | Needs setup: `NHS_SERVICE_SEARCH_KEY` (cost not stated; onboarding, not self-service) | NHS organisations and services incl. talking therapies; v1/v2 retired 2026-02-02; v3 searches by latitude/longitude. | The documentation page refused WorksLake's tools (403): endpoint, header, service types and fields unverified. Terms pending. |
| FindTreatment.gov (SAMHSA, US) | Owner decision | Facilities, not individuals. | Its guide says access is for "approved users"; ask SAMHSA. |

All three are lines on Admin → Data → Setup to-do (`therapists-cqc`, `therapists-nhs-service-search`, `therapists-findtreatment`); the two keys are in `server/jobslake/platformKeys.ts`. A fetcher is added when the documented request and a sample response are in hand, never before.

**Directories and registers of practices (2026-11-29, WJ-980): eight sources, fifteen gateway files, each fetched live on 2026-11-29 with the gateway's own validation and collector**

All are `modules: ["therapists"]`, `publicBusinesses`, paused until Admin → Sources → Import tests and activates them. The module shows each as its own source (`modules/therapists/directories.ts`, `server/therapists/sources.ts::fetchDirectory`): a listing carries the source's name ("Listed on …"), only what the source states, and no rating, fee, licence or "verified" claim. No key is needed for any of them. "Records" is what one dry run returned (valid / found); crawls add to earlier runs, so their first run is a fraction of the site.

| Source (files) | Where | Kind | Records in one run | Per-record URL, date | Terms pending (owner confirms) |
|---|---|---|---|---|---|
| Practo clinics (`practo-clinics-{north,west,south,east}.json`) | India, 16 cities | Crawl: the city pages "psychiatry clinics" and "psychology clinics" link to clinic pages (schema.org MedicalClinic). 35 clinic pages found per file | 14 / 14 in a 45 s run (south); about 140 across the four files once covered | The clinic's Practo page; no date | Practo's terms on automated access. robots.txt allows `/<city>/clinics/` and `/<city>/clinic/`. Doctors' pages are never read |
| Recovery.com, India (`recovery-india.json`) | India | One page (`/india/`) stating 50 centres as schema.org MedicalBusiness | 50 / 50 | The centre's Recovery.com page; no date | Recovery.com's terms of use. robots.txt allows `/` |
| Recovery.com, all centres (`recovery-centres.json`) | Worldwide | Crawl of `centers-sitemap.xml`: 27,487 centre pages (rehab, outpatient, therapy practices) | 28 / 28 in a 45 s run; 50 pages a run, 300 on the long runner | The centre's Recovery.com page; no date | As above. Covering the whole sitemap takes weeks at this pace, by design |
| Mindtalk centres (`mindtalk-centres.json`) | Bengaluru | Crawl of its sitemap under `/centers/` (LocalBusiness + MedicalClinic) | 4 / 4 | The centre's own page | Mindtalk's terms |
| FindTreatment.gov, SAMHSA (`samhsa-mental-health-{1..4}.json`) | United States | JSON: the locator's own export, mental-health facilities, 200 a page, 67 pages (13,264 records) | 3,180 / 3,369 and 2,325 / 2,510 (files 1 and 4; 92–94% valid, the rest have no https website) | The facility's own website (the export has no per-facility page); no date | SAMHSA's developer guide says access is for "approved users"; the export answered without a key. Owner decision `therapists-findtreatment` |
| New York State OMH programmes (`ny-omh-programs.json`) | New York State | JSON (Socrata, data.ny.gov `6nvr-tbv8`), outpatient and support programmes only; emergency and crisis programmes left out | 4,182 / 4,182 | The programme's own record on data.ny.gov (JSON); the dataset's monthly date | The Open NY terms of use and credit wording |
| FINESS, centres médico-psychologiques (`finess-cmp-france.json`) | France | JSON (Opendatasoft mirror of FINESS, category 156) | 1,947 / 1,947 | The establishment's row on public.opendatasoft.com; the register's last-change date | Licence Ouverte credit wording |
| CMHA branches (`cmha-branches.json`) | Canada | JSON (cmha.ca's public WordPress API, `wpsl_stores`) | 83 / 83 | The branch's page on cmha.ca; its last-modified date | CMHA's terms of use. Name and link only: the API gives no town |
| headspace centres (`headspace-centres.json`) | Australia | Crawl: the centre index links to 177 pages, each a schema.org LocalBusiness | 13 / 13 in a 45 s run | The centre's own page | headspace's terms of use |

Two small generic changes to shared code went with it (said in the PR): the gateway's page reader (`collect.mjs::parseStructured`) reads schema.org MedicalBusiness, MedicalClinic, Hospital and Psychiatric as businesses (never Physician or Person), and `server/gateway/listings.ts::gatewayListings` takes `sourceNames`, so a module reads one source's listings at a time. Without that, OpenStreetMap's practices (read from the module's first 1,000 gateway rows) would have been crowded out by the registers.

**Overture places and Athena's centres (2026-11-29, WJ-981)**

| Source (files) | Where | Kind | Records in one run | Per-record URL, date | Terms pending (owner confirms) |
|---|---|---|---|---|---|
| Overture Maps, mental-health group (`overture-therapists-in.json`, from WJ-912) | India | Delivered by the shared layer's Overture collector (`scripts/overture-collect.py`, the 2nd and 16th of each month), not fetched by the gateway | **Not verified here**: the collector reads Overture's Parquet release with DuckDB; WJ-912 counted about 360 such places in the Mumbai area alone | The place's own row URL as the collector delivers it; no date | The Overture attribution wording. Shown with "Source: Overture Maps Foundation (CDLA Permissive 2.0)". Its crisis-intervention services are left out by the module (`excludeCategory`): crisis resources wait on legal review |
| Athena Behavioral Health (`athena-centres.json`) | Delhi NCR, Guwahati | Crawl of `sitemap-centers.xml`: 5 centre pages, schema.org MedicalClinic/Hospital (read since WJ-980's page-reader change) | 3 / 5 in one run (two pages reset by the build network's proxy; Gurgaon read on its own) | The centre's own page | Athena's website terms |

The module reads both as their own sources (`modules/therapists/directories.ts`: `thp_overture`, `thp_athena`). Not added in this pass, with the reason:

| Candidate | What happened |
|---|---|
| NPI Registry, second look | Confirmed WJ-980's finding on 600 records (CA, TX, NY): the first address is the mailing address in about 75% of records and names a different town in about 22%, and a gateway mapping can't choose an address by its purpose. A practice-name filter cut "220 FRONT STREET LLC"-style entities, but the towns would still be wrong. Not added. |
| Sunshine by LISSUN (29 child-development centres in India) | Centre pages have no schema.org business block, and every page shares one generic title and canonical link, so the page reader (`pageMeta`) would read them all as one listing. Not added. |
| Amaha centres | Its city pages carry MedicalClinic blocks, but every centre's `url` is the home page, so all centres read as one listing. Not added. |
| Practo "psychiatry clinics" pages | Checked again: the Bengaluru page lists general multi-speciality clinics (Apollo Clinic branches); WJ-980's files are unchanged. |
| Samaritans branches (205 pages, UK and Ireland) | A listening and crisis line: crisis resources wait on legal review. Not built. |
| Recovery.com, Practo, SAMHSA, New York, FINESS, CMHA, headspace, Mindtalk | Already added by WJ-980; this pass re-fetched SAMHSA (5,880 and 6,122 valid in two 13-page runs of 500), New York (6,337 programmes), FINESS (2,439 with CMPP centres), CMHA (83) and headspace (12 a run of 177 pages) and found them working. |
| US Socrata catalogue (mental-health clinics, counselling and behavioural-health facilities, updated since 2025-06) | Nothing new beyond New York's register: survey statistics, King County (http-only websites, no page per provider) and Medicaid provider lists that include individuals. |
| Overpass, India-wide | Still unreachable from the build network (timeouts and resets on all three servers). |

**Tried and not added (2026-11-29)**

| Candidate | What happened |
|---|---|
| US NPI Registry (organisations, NPI-2, taxonomy "Mental Health") | Works without a key (2,546 valid in one run), but the records are billing entities ("220 FRONT STREET LLC", one-person PLLCs), and the practice address is not at a fixed position in the record, so towns came out wrong. SAMHSA covers US facilities better. Not added. |
| NHS ODS organisation API (England) | Works without a key, but none of its 206 organisation roles identifies mental-health or talking-therapy services. Not a source of practices. |
| NHS Talking Therapies finder (nhs.uk) | The list of services is behind a "find your GP" search form, with no list page or feed. Still needs the keyed NHS Service Search API (`therapists-nhs-service-search`). |
| Mind (mind.org.uk), Relate (relate.org.uk) | 403 with a Cloudflare challenge. Not passed; recorded and left. |
| data.gov.in, api.data.gov.in, Tele-MANAS, Manodarpan, Karnataka e-Manas and KSMHA, MoSJE grants portal, NHP | Connection reset or no answer from the build network (nmba.dosje.gov.in answered 503/500, facility.abdm.gov.in 403). Could not be verified from here; unchanged from the 2026-11-01 finding. |
| Overpass, India-wide query | The three public Overpass servers timed out or reset from the build network, so a country-wide OpenStreetMap query could not be tested. The existing city files are unchanged. |
| Indian chains without centre data: Amaha, Athena, Lissun, Cadabams, Tulasi, Samarpan, Hope Trust, Alpha Healing, Veda | Sitemaps load. The centre pages opened (Amaha, Athena, Lissun, Cadabams) carry no schema.org business block (FAQ, article or organisation only); the others' sitemaps show treatment and blog pages but no page per centre, and were not opened further. Mpower's city pages do carry LocalBusiness, but named "Best Psychiatrist in Pune - Mpower", which is not a practice's name; left out. |
| ClinicSpots, Lybrate | Their psychiatry pages list doctors (schema.org Physician): individuals, not taken. |
| King County (WA) providers, Chicago CDPH mental-health resources, Norfolk (VA) | King County's websites are http only and it has no page per provider; Chicago's dataset was retired in 2023; Norfolk's is service hours, not places. |
| Healthpoint (NZ), Medicare Mental Health (AU), Jigsaw, Pieta and MyMind (IE) | Healthpoint's mental-health page has no structured data; medicarementalhealth.gov.au did not answer; Jigsaw's sitemap shows no centre pages; Pieta's and MyMind's sites have no open list API. One request each, not explored further. |
| Not tried at all | Canadian, Australian, Irish and EU government open-data portals (other than France), Finland's service register (one wrong request, 400), Singapore, Hong Kong, the UAE, South Africa. Worth a second pass. |
| Overture Maps Places (counselling, psychotherapy, psychologist categories, India) | Not tried here: it is collected by the shared layer's own workflow (`overture-collect.py`) for the prospect dataset, which a module session does not edit. Asked of the shared-layer session; likely the largest India source still open. |

## 8. Co-founders

Dataset `cofounders`. WonderWorks founders only (`server/cofounders/sources.ts`).

**Researched**

| Option | Open/paid | Verdict |
|---|---|---|
| Hacker News "Who wants to be hired / Who is hiring" (Algolia API) | Open | Rejected for listings: free-text posts with contact emails; people did not list for this purpose. |
| Coresignal startup/founder data | Paid | Rejected: people who never opted in. |
| Fundable (startup, investor and people dataset; API launched 2026) | Paid | Rejected for the same reason; fine for company context only. |
| Hugging Face YC founders preview | Free preview | Rejected: partial, not licensed for this. |
| FounderDating / CoFoundersLab | No public API | Not possible. |
| GitHub public API, Product Hunt API v2 | Open (terms unverified) | Not researched in depth; same consent problem. |
| Third pass (2026-11-03): **scholarship-positions.com** redirects automated requests to a Cloudflare page (not bypassed). **Youthop**, **ScholarshipsAds** (feeds 404), **Opportunities for Youth** (403), **After School Africa** (feed redirects to its home page): no feed. **LFX Mentorship**: its API still answers "being upgraded" (503). **Buddy4Study** through the gateway: its scholarship pages carry no schema.org listing types the gateway reads (JobPosting, Event, Product, Service, LocalBusiness), only Next.js page data, so a gateway crawl needs a new capability (asked of the shared layer).

India pass (2026-11-01): Startup India (startupindia.gov.in) | Government portal | Not built | Its sitemap is a 2018 list of static pages; its directory search page is rendered by JavaScript, and no documented API or open endpoint for it was found, and mentors and investors are individuals. Nothing to read lawfully or reliably. |
| India pass: Atal Innovation Mission (aim.gov.in), MeitY Startup Hub (msh.meity.gov.in) | Government programme sites | Not built | The two AIM pages checked describe the Atal Incubation Centre programme but list no centres or open calls; MeitY Startup Hub is a JavaScript app shell with no feed. data.gov.in did not answer from our servers (connection failed), as on the other India passes. |
| India pass: incubator and accelerator sites (NSRCEL, IIT Madras Research Park, SINE IIT Bombay, T-Hub, Startup TN, Startup Karnataka, Kerala Startup Mission, 100X.VC, Antler, Sequoia Surge, Google for Startups) | Organisation sites | Not built | Several did not answer from our servers or were refused by the egress proxy. Of the rest, only the home pages were checked (NSRCEL, Google for Startups and Inc42 carry one schema.org block each, and none showed programme or event data); none showed a feed. Their open calls would need one hand-written reader per site, with no dates to keep them fresh, so none was built. A deeper per-site check is possible if the owner wants one. |
| India pass: Inc42, YourStory | Startup media | Not built | Editorial articles, not listings; a founder "looking for a co-founder" post on them is a person who did not list for this purpose. |
| India pass: Devfolio hackathons, Unstop competitions | Open feeds | Already used | Scholarships & Projects reads both (WJ-526); they list events, not people, and carry no co-founder intent. |

**India pass, 2026-11-01 (WJ-610): no lawful bulk source of Indian founders or programmes exists.** Founder profiles on LinkedIn, Y Combinator, AngelList and the Indian founder-matching sites are individuals who did not list for WonderWorks; collecting them is a privacy-law problem, not a terms one, so none is read. Programmes are organisations and fine in principle, but none of the Indian ones above publishes structured, dated, open-call data. The one route that is both lawful and real is a **partner upload** (§13.7): an incubator, accelerator, college E-cell or founder community uploads people and teams who opted in. Nothing in this module is built to read an upload yet, on purpose: the first partner decides the shape (see the Setup to-do item `cofounders-india-partners`).

**Partner upload for Co-founders: what to send a partner**

Template (CSV or JSON, the gateway's single template, **Download the template** on the partner's row): `id, title, organization, url, town, region, country, description, posted_at, organization_url` plus `attr_role` (Tech or Business), `attr_skills` (comma-separated), `attr_commitment` (Full time, Part time or Weekends), `attr_kind` (person or team). One row is one person or team that chose to be listed by the partner. Do not send names, emails, phone numbers or ages: `title` is a headline the person wrote (for example “Backend engineer, ex-fintech”), `url` is the partner's own page for them, `organization` is the partner.

Copy to give a partner (plain words):

> WonderWorks Co-founders helps founders find people to build with. If your programme or community has founders who want to be found by a possible co-founder, you can send us a list of them. Each person must have agreed, in writing or on your sign-up form, to being listed by you on WonderWorks. Send only a headline and what they do (their role, skills and the time they can commit), and a page on your site where they can be reached. We show only that, never a name or contact details, and a person can ask you to remove them. You can send a new list any time and it replaces the last. We ask you to confirm that every person agreed before we turn the list on.

**Outside posts and startups (2026-11-07, WJ-612)**

Two new listing kinds, shown with the source and a link back, never mixed with people and teams: **posts** (a title, the start of the text with email addresses and phone numbers removed, the date and the author's public handle) and **New startups** (a company, never its founders; found only under its own Refine chip). A gateway change makes this possible without weakening the opt-in rule for people: a source may be `publicPosts` (Co-founders only, needs `scrubContacts`) or `publicCompanies` (Co-founders only).

| Source | Kind | Status | Count / result |
|---|---|---|---|
| Hacker News via Algolia (`hn-cofounder-posts.json`, four phrase searches, titles that ask for a co-founder) | posts | Built, paused until Test & Activate. Terms pending: confirm HN allows reusing a title and excerpt with a link back. | Live test 2026-11-07: 42 listings of 80 read (38 filtered out as not requests). Listed only when under 60 days old. |
| Y Combinator companies via the yc-oss mirror (`yc-startups.json`, eight recent batches) | startups | Built, paused until Test & Activate. Terms pending: confirm YC's terms and the mirror. | Live test 2026-11-07: 1,330 companies. No date (the directory gives a batch). |
| Reddit Data API (OAuth client credentials) | posts | Built as a direct source, **Needs setup**: REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET (free app at reddit.com/prefs/apps). Terms pending: its Data API terms limit commercial use. | Not run live (no key). Tested against recorded response shapes only. Asked at most every six hours. |
| Reddit public RSS (r/cofounder and searches) | posts | **Not read.** Answered the gateway with 403 and, from other clients, 429; never worked around. | 0 |
| Product Hunt API v2 | startups | Built as a direct source, **Needs setup**: PRODUCTHUNT_TOKEN (free developer token). Terms pending: its API terms limit commercial use. | Not run live (no token). Asks for the product's own fields only, never a maker. |
| Indie Hackers | posts | **Not read.** robots.txt allows the sitemap (about 11 MB each, over the gateway's 2 MB limit), but every page answers a Cloudflare "Just a moment" challenge, a bot block we do not get past. | 0 |
| BetaList, Microlaunch, Uneed | startups | **Not built.** Product launch sites, not startup directories; Uneed's tool pages carry SoftwareApplication JSON-LD, which the crawler does not read, and BetaList has no sitemap. | 0 |
| Accelerator portfolios: Techstars, Antler, 500 Global, Seedcamp, Berkeley SkyDeck, (SOSV: added 2026-11-29, see below) Entrepreneurs First, Founder Institute, StartX, NSRCEL (Plug and Play: stub page; IIMCIP: 404) | startups | **Not built.** Each answers with a portfolio list page, but none publishes companies as structured data (the JSON-LD on them is site-level), so the crawler reads nothing. Needs a list reader per site: owner decision `cofounders-accelerator-portfolios`. | 0 |

**More sources (2026-11-29, WJ-960)**

Owner, 2026-11-28: "go deeper, look for more sources". About 260 sites and endpoints were fetched with the gateway's own User-Agent; 18 gateway source files were added, each dry-run against its live source (the count is what that run returned). All are registered for Co-founders only and start paused. Every one is **terms pending** (what to confirm is in its file's `permissionEvidence`); none needs a key. Two new kinds of content, inside the two existing listing kinds: **founding-team roles** a startup posted on a job board are *posts* (title, company, excerpt, date; listed 60 days; no handle), and **portfolio lists** of investors and incubators are *New startups* (a company, its short text where the list gives one, the entry's date; never a founder).

| Source file | Kind | Place | Live test 2026-11-29 | Terms pending |
|---|---|---|---|---|
| `social-alpha-startups.json` (socialalpha.org open WordPress list, 4 pages) | startups | India | 243 of 352 (the rest name no https site) | Social Alpha's permission to list its portfolio |
| `hyderabad-angels-startups.json` | startups | India | 84 | Hyderabad Angels' permission |
| `kae-capital-startups.json` | startups | India | 47 | Kae Capital's permission |
| `sauce-vc-startups.json` | startups | India | 55 | Sauce.vc's permission |
| `eximius-startups.json` | startups | India | 32 | Eximius Ventures' permission |
| `deshpande-startups.json` (Hubballi incubator) | startups | India | 13 | Deshpande Startups' permission |
| `beenext-startups.json` (2 pages) | startups | India and South-East Asia | 142 | BEENEXT's permission |
| `yc-startups-india-2019-2026.json` (13 batch files of the yc-oss mirror, companies located in India) | startups | India | 186 | As `yc-startups.json`: YC's terms and the mirror |
| `yc-startups-india-2012-2018.json` (10 batch files) | startups | India | 33 | Same |
| `sosv-startups.json` (sosv.com open WordPress list, 8 pages) | startups | Global | 791 | SOSV's permission |
| `betalist-startups.json` (its Atom feed) | startups | Global | 25 (the newest; adds daily) | BetaList's feed terms |
| `launching-next-startups.json` (its RSS feed) | startups | Global | 15 (the newest) | Launching Next's feed terms |
| `producthunt-feed.json` (its public Atom feed, no key) | startups | Global | 50 (the newest) | Product Hunt's terms limit commercial use; the poster's name in the feed is never kept |
| `hn-launches.json` ("Launch HN" posts, HN's Algolia API) | startups | Global | 95 | HN's terms, as `hn-cofounder-posts.json` |
| `hn-founding-jobs.json` (YC startups' job posts on HN whose title asks for a founding team member, first engineer or co-founder) | posts | Global | 132 (of 180 read; about 15 are under 60 days old) | HN's terms |
| `himalayas-founding-roles.json` (its documented jobs API, search "founding engineer", "co-founder") | posts | Remote | 97 | Himalayas' API terms: link back, no passing on to other job boards |
| `remoteok-founding-roles.json` (its jobs API, newest 100) | posts | Remote | 1 (of 100; varies daily) | Remote OK's API terms: followed link back and a mention |
| `berlin-startup-jobs-founding-roles.json` (its RSS feed) | posts | Germany | 3 (of 12) | Berlin Startup Jobs' feed terms |

Gateway changes made for these (small, generic; `apps/data-gateway/src`): a registered source now keeps `publicPosts`, `publicCompanies` and `scrubContacts` (before, `validateSource` dropped them, so a stored post's text was scrubbed only when the module read it; `reconcileSource` gives them to sources registered earlier); a date given as Unix time is read; a company feed's `<author>` (a person) is never kept as the organisation; an Atom link's `&amp;` is decoded.

**Tried and not added (2026-11-29)**

| Tried | Result |
|---|---|
| Startup India (`api.startupindia.gov.in/sih/api/noauth/search/profiles`, and its search page in a browser) | Refused: 403 "Request blocked" from its CDN; the page timed out. Not worked around. |
| Kerala Startup Mission (`startups.startupmission.in`, a sitemap of 5,433 startup pages) | **Built 2026-11-29 (WJ-911), in the catalogue, paused**: `kerala-startup-mission-startups.json`, read by the gateway's page reader (`pageMeta`): each page's name, short description, district, sector, industry, founding year and website. The page's team, registry details and contact button are never read. 50 pages a run, so a full pass takes about four days of hourly runs. A live run of 6 pages returned 6 startups. Terms pending: Kerala Startup Mission confirms reuse with a link back. |
| StartupTN, MeitY Startup Hub, T-Hub, 100X.VC, Startup Karnataka, iStart Rajasthan, Startup Odisha, 10000 Startups, CIIE.CO | JavaScript shells with no data request seen, 404s, timeouts or no answer from our servers. |
| Techstars portfolio (Typesense), Venture Catalysts portfolio (Supabase) | Their lists load with a client key written into the page. Not read; owner decision `cofounders-embedded-keys`. |
| WordPress lists refused or closed: NSRCEL, Entrepreneur First, iCreate (401, REST closed), Villgro, Titan Capital, IvyCap, IIMCIP, Venture Catalysts (403), Bhau Institute (bot protection), EU-Startups, Seedtable, TiE (Cloudflare check) | Not worked around. |
| About 130 other incubators, angel networks and funds, mostly Indian, probed for an open list (Blume, 3one4, Stellaris, Elevation, Chiratae, Kalaari, India Quotient, SINE, IIT Madras, SIIC, FITT, Venture Center, Axilor, GUSEC, Antler, 500 Global, Seedcamp and others) | No open list of companies (404, standard pages only, or two stale entries). Axilor's list is 2024 job ads; GUSEC has 2 entries. |
| dev.to (`/api/articles?tag=cofounder`), Mastodon (#cofounder, #cofounders), GitHub issue search, Lemmy, Medium's tag feed | Answer, but hold almost no co-founder requests: dev.to 1 in the last year (none under 60 days), the rest articles and noise. |
| Discourse forums (Bubble, Hugging Face, OpenAI, Replit, Rails, freeCodeCamp, n8n, Cursor, Glide, Godot, fast.ai) | `search.json` answers and Bubble has 41 co-founder threads, but none on any forum is under 60 days old, so nothing would be listed. Unity refuses crawlers. |
| Bluesky public search, Indie Hackers, startup.jobs, Peerlist, e27, F6S, Wellfound | Refused (403, Cloudflare or a browser check). |
| We Work Remotely all-jobs feed, filtered to founding roles | Not added: the feed is over the gateway's size limit and a test keeps it out; it held 1 such role. |
| The Hub (thehub.io, Nordic startups; 4 co-founder roles) | Its API gives no posting date, so a post could not be shown as recent. |
| Remotive, Jobicy, Working Nomads, Arbeitnow, 4 Day Week, Tech in Asia jobs, Hasjob, Jobspresso, NoDesk, Larajobs, Authentic Jobs | Answer, but 0 to 3 founding roles each on the day; not worth a source. |
| Uneed, DevHunt, Microlaunch, Fazier, TinyLaunch, Hashnode tag feed | No feed (404 or a page). SideProjectors' feed is projects for sale, not startups. |
| Devpost, MLH, Startup Weekend, Devfolio team-finding | Not checked in this pass: they list events (Scholarships & Projects reads Devfolio), and no public "team looking for members" list was found. |

**Second pass (2026-11-29, WJ-961)**

The page reader (13.7a) and open portfolio job boards were the new ground. Every file below was dry-run against its live source with the gateway's own code and User-Agent; all are Co-founders only, start paused, need no key and are **terms pending** (what to confirm is in each file's `permissionEvidence`). Crawl counts are the pages the source lists; a run reads 20 to 30 of them, a delay apart, so the whole list fills in over a few days.

| Source file | Kind | Place | Live test 2026-11-29 |
|---|---|---|---|
| `cdl-startups.json`, `cdl-startups-2.json` (Creative Destruction Lab's company pages, page reader: name, description, stream, cohort, CDL site) | startups | Global (Toronto, Vancouver, Seattle, Paris, Berlin and other sites) | 1,001 + 930 pages listed; 6 of 6 read gave a startup |
| `hub71-startups.json` (Hub71, Abu Dhabi, page reader: name, description, sector, country founded in, stage, programme, website) | startups | UAE | 106 pages; 3 of 3 read gave a startup |
| `chennai-angels-startups.json` (open WordPress list) | startups | India | 83 (newest added 2026-10-30) |
| `yc-founding-roles.json` (ycombinator.com/jobs and its 27 role pages, job pages whose address says "founding"; schema.org JobPosting) | posts | Global, mostly US | 25 roles found; 6 of 6 read |
| `accel-founding-roles.json` (jobs.accel.com, Getro, the page's own data) | posts | Global | 27 roles in its five newest sitemaps (59 in all ten); 4 of 4 read |
| `general-catalyst-founding-roles.json` (jobs.generalcatalyst.com) | posts | Global | 61 in its five newest sitemaps (88 in all); 2 of 2 read |
| `techstars-founding-roles.json` (jobs.techstars.com) | posts | Global | 28; 2 of 2 read |
| `khosla-founding-roles.json` (jobs.khoslaventures.com) | posts | Global | 48; 2 of 2 read |
| `ihub-gujarat-startups.json` (i-Hub Gujarat's supported-startup pages, page reader with `titleFrom: "h2"`, WJ-962: the name only; the pages carry no share tags or labelled fields) | startups | India (Gujarat) | 261 pages; 11 of 12 read gave a startup (one page has no name) |

A founding role is listed for 60 days from its posting date, as for the first pass's roles, so only the recent part of each count shows at a time. Co-founders now reads up to 150 gateway pages of 100 (was 120).

**Tried and not added (second pass)**

| Tried | Result |
|---|---|
| State startup portals: Startup Gujarat, MP, Uttarakhand, AP Innovation Society (timeouts); Startup Bihar (503), Startup Haryana, PRIME Meghalaya (404); Startup Bengal (500); KSUM, Startup Goa (redirect to another host); Startup Assam, Punjab, Jharkhand, Himachal (no such host); MSINS, Startup UP, WE Hub Telangana (no startup list) | Nothing to read. |
| Indian incubators: IIIT-H CIE, KIIT TBI, IIT Roorkee TIDES, IITM Incubation Cell, C-CAMP, PSG STEP, Villgro, Startup Village, Maker Village, IIT Guwahati, Startup Oasis and about 50 more incubators, angel networks and funds (WordPress REST and sitemaps) | No open company list (only posts, events or a few entries; Zone Startups 8, GUSEC 2), or 403/404/503. |
| Startup Lithuania | Open WordPress lists, but they hold accelerator programmes last updated in 2023, and 2 startups. |
| StartupBlink | 200 well-known companies (Groupon, DuckDuckGo), not new startups. |
| Failory, Station F, Startup Luxembourg, Startup SG, Seedstars, Startup Estonia, Startup Chile, Katapult, DMZ | Sitemaps hold articles, events or lists, not a page per startup (Startup Chile's list has 1 entry). |
| Rockstart (247 portfolio pages) | Pages answer 202, a bot check; not worked around. |
| MaRS, Village Capital, Harvard i-lab, MassChallenge, Startupranking | 403 or 202 (refused). |
| Getro job boards of Blume, 3one4 Capital (India), Insight Partners | 0, 1 and 15 founding roles: not worth a source. Sequoia, BVP, Kleiner Perkins, GV, Felicis, Index, Nexus, Stellaris and others: no board at the usual address, or 403/404/503. |
| a16z's job board (Consider) | Its sitemap lists companies, not jobs. |

**Open issues**
1. **By design, people are listed only by their own choice**, and contact is shared only when both sides are interested. No outside source fits that.
2. **Verification** of claims (past companies, roles) is not available from any open source.

---

## 9. Events & Social

Dataset `events`. Sources: WonderWorks events (`server/events/sources.ts`), the gateway's events (`works_gateway_events`: confs.tech today), developers.events, Devpost hackathons, OpenStreetMap Calendar, Devfolio, HackerEarth (the last three through the gateway), and Ticketmaster (below). The same event from two sources is listed once (title and start day). An outside event shows only what its source states, never a seat, an RSVP or an organiser the source didn't give, and links to the event's own page (`server/events/outside.ts`).

**In the code**

| Source | Status | Notes |
|---|---|---|
| WonderWorks events | **Live** | Organisers' own events, with seats and RSVP. |
| confs.tech (via the gateway, `apps/data-gateway/sources/confs-tech.json`) | **Live** once the owner activates `works_gateway_events` | MIT. About 157 upcoming tech conferences worldwide, 8 in India. |
| **Ticketmaster Discovery API** (`evt_ticketmaster`, `server/events/ticketmaster.ts`) | **Needs key** | Env `TICKETMASTER_API_KEY`, free at developer.ticketmaster.com (5,000 calls a day, 5 a second). Concerts, sport, theatre and family events in the countries Ticketmaster sells in; India coverage is thin. Terms read 2026-11-01: one call per person's search (never crawled in the background); content kept only "for reasonable periods" and removed within 24 hours on the owner's request; each event links to its own Ticketmaster page. The owner should confirm WorksLake's search-cache period (up to 24 hours) is a "reasonable period" before turning it on. |
| **OpenAgenda** (`evt_openagenda`, `server/events/openAgenda.ts`; WJ-730) | **Needs key**, then live with terms pending | Env `OPENAGENDA_API_KEY` (a public key, `oa_pk_…`), free: create it in the OpenAgenda account's API settings (developers.openagenda.com/authentification/). The public agendas of French and European towns, museums and associations. The API lists events **per agenda** (v2 and v3 alike, no cross-agenda feed), so a search reads the official agendas that match the person's words or place (`GET /v2/agendas?official=1&search=…`, 5 of them) and then each one's upcoming events (`GET /v2/agendas/{uid}/events?relative[]=upcoming`), each answer kept for an hour; with neither words nor a place it asks for one (no default). The key goes in the `key` header only. **Licences are per event** (`rights.license`): only Licence Ouverte 2.0, CC BY, CC BY-SA, CC0, ODbL and ODC-BY events are shown, each with its licensor, licence and update date as the Licence Ouverte requires; an event with no stated licence, or a non-commercial or no-derivatives one, is left out. **Built from the published API documentation and tested on fixtures made from it; never run with a real key** (a keyless request answers 403 "could not find user or agenda matching key", so the route and key check are real). Terms to confirm: OpenAgenda's API terms for this use. |
| **TheSportsDB fixtures** (`evt_thesportsdb`, `server/events/theSportsDb.ts`; WJ-730) | **Live, terms pending**, free test key | `www.thesportsdb.com/api/v1/json/<key>/…` with its published free key `123` (or `THESPORTSDB_API_KEY`, a paid supporter key, set under Keys). Reads, once every six hours, 15 requests (under the free key's 30 a minute): each of the next 7 days' cricket (`eventsday.php?d=…&s=Cricket`) and Indian Super League (`l=4791`), and the next Indian Premier League match (`eventsnextleague.php?id=4460`). Real answer on 2026-11-05: New Zealand v India (ODI, Wellington, 7 Nov) and the day's ISL fixtures, each linking to its `thesportsdb.com/event/<id>` page. **Thin on the free key**: each call returns about three results and `eventsnextleague` only one, so the paid key is the real fix. The day is TheSportsDB's (UTC unless it gives a local date). Finished, postponed and abandoned fixtures are left out. Terms to confirm: the free key is a shared test key for development (Setup to-do: "TheSportsDB: a paid key for production?"). |
| **OpenStreetMap Calendar** (via the gateway, `apps/data-gateway/sources/osm-calendar.json`, listed in the admin catalogue) | **Defined, not added**: the owner adds it from the catalogue after confirming the terms | Public JSON API at `osmcal.org/api/v2/events/`, no key (the site documents it for sites that show its events; robots.txt allows it). 116 upcoming mapping events worldwide on 2026-11-01 (6 in India); a cancelled event is left out. **Terms to confirm:** no data licence is stated. |
| **KonfHub** (via the gateway's crawler, `apps/data-gateway/sources/konfhub-events.json`, in the admin catalogue) | **Defined, not added**: terms pending; the owner confirms, then adds it from the catalogue, Tests and Activates | India-heavy tech and community events. robots.txt (read 2026-11-01) allows every path but /cgi-bin/ and lists its sitemap on files.konfhub.com (1,974 event pages, one path segment deep). Each event page carries schema.org Event JSON-LD: the crawler keeps its start and end dates, whether it's online, and cancelled or postponed (WJ-502). Up to 40 pages an hour, a second apart; past events are dropped. |
| **Linux Foundation Events** (via the gateway's crawler, `apps/data-gateway/sources/linux-foundation-events.json`, in the admin catalogue) | **Defined, not added**: terms pending, as above | KubeCon, Open Source Summit and the other LF events worldwide. robots.txt (read 2026-11-01) allows crawling and signals search=yes, ai-input=yes, ai-train=no. Its sitemap lists 8,814 pages; the crawler reads only the 254 event roots (`pathPattern: "/*/"`), up to 40 every 6 hours. |
| **developers.events** (`evt_developers_events`, `server/events/developersEvents.ts`) | **Paused: licence limits use**, no key | The maintainers' public `all-events.json` (README: "all the data … available publicly in JSON"; robots.txt allows it). Read directly, once every 12 hours (3.6 MB, mostly past events, dropped before it is kept; over the gateway's 2 MB limit). 797 upcoming developer conferences on 2026-11-01, 23 in India, 41 online, with each event's own page and call for papers. Only entries it marks open or virtualized are shown; cancelled, postponed and delayed ones are not. **Correction (2026-11-01):** earlier notes here and in #481 said it states no licence; its README ("License") says "The content & the data are licensed under the CC-BY-NC license", i.e. non-commercial. That is a stated limit, not just unconfirmed terms, so it stays paused for the owner to decide: confirm WonderWorks' use counts as allowed, or ask the maintainers (scraly/developers-conferences-agenda) for permission, then Activate in the admin. |
| **Devpost hackathons** (`evt_devpost`, `server/events/devpost.ts`) | **Live, terms pending**, no key | `devpost.com/api/hackathons?status[]=open` (the public JSON its own site loads; robots.txt allows it). 44 open hackathons on 2026-11-01, mostly online, nine to a page, so five requests, read once every 12 hours. Devpost states dates as one line of text ("Oct 01 - Nov 12, 2026"); `devpostRange` reads it into a first and last day and leaves an entry out when it can't (no day is guessed). Shows Devpost's own organiser, themes and prize total; each event links to the hackathon's own page. Terms to confirm: the list is public JSON but Devpost's terms don't state reuse (ask Devpost). Scholarships lists the same hackathons as projects in its own dataset. |
| **Devfolio hackathons** (via the gateway, `apps/data-gateway/sources/devfolio-hackathons.json`, in the admin catalogue) | **Defined, not added**: terms pending; the owner adds it from the catalogue, Tests and Activates | India's largest hackathon platform: 10 open hackathons on 2026-11-01 (eight in India, one online, one with no place given), with city, dates and their own `<name>.devfolio.co` page. `api.devfolio.co/api/hackathons?filter=application_open` (the JSON devfolio.co loads, no sign-in; robots.txt disallows nothing; `page=1` is required, `limit=100`). Times are UTC with the event's zone named (`timezone`, e.g. Asia/Calcutta), so Events shows the day in that zone (18:30 UTC on 27 Nov is 28 Nov in India). Real payload through the gateway's validator and mapper: 10 of 10 kept. Terms to confirm: Devfolio's terms for reuse of the list. |
| **HackerEarth challenges** (via the gateway, `apps/data-gateway/sources/hackerearth-events.json`, in the admin catalogue) | **Defined, not added**: terms pending, as above | The upcoming and ongoing hackathons in HackerEarth's public events feed (`hackerearth.com/chrome-extension/events/`; robots.txt allows it), with start and end times in India time. Two on 2026-11-01; small but India-strong. Real payload through the mapper: 2 of 2 kept. Terms to confirm: HackerEarth's terms for reuse of the list. |
| **District** (via the gateway's crawler, `apps/data-gateway/sources/district-events.json`, in the admin catalogue; WJ-574) | **Defined, not added**: terms pending; the owner adds it from the catalogue, Tests and Activates | India's ticketed events from Zomato's District: workshops, treks, meetups, kids' activities, concerts, in cities across India (Bengaluru, Delhi, Mumbai, Pune, Lucknow, Chennai, Hyderabad, Noida). robots.txt (read 2026-11-01) allows every path except profile, order, checkout, query-string, test and webview ones, and lists `cdn.district.in/sitemap/sitemap-events.xml` (5,373 event pages on 2026-11-01, most dated 2026). Each `/events/<name>` page publishes schema.org Event JSON-LD with start and end (UTC) and the venue's full address; the source's `timezone: "Asia/Kolkata"` makes Events show the day in India. A page can hold several sessions; the first is kept. A real crawl of 6 pages kept 4 events (2 repeats); up to 40 pages an hour, so one pass over the 5,000-page cap takes about five days. The organiser's logo comes from district.in. **Terms to confirm:** District's terms for reuse of its event pages. |
| **Hasgeek** (via the gateway's crawler, `apps/data-gateway/sources/hasgeek-events.json`, in the admin catalogue) | **Defined, not added**: terms pending, as above | India's developer communities: Rootconf, The Fifth Elephant, Anthill Inside, Bengaluru Systems Meetup and others. robots.txt (read 2026-11-01) disallows only /account and /login. The crawler reads the events the home page links to (about 25 pages: the current events and calls for proposals; **2026-11-05:** the five community pages were dropped from the start because they mostly list past events, which used a short run before it reached a current one: a 20-second Test now finds 5 events instead of 1, a full pass 13 instead of 7); each event page (`/<community>/<event>`) publishes schema.org Event JSON-LD with dates in India time and, for in-person events, the venue and city (Rootconf 2026 Annual Conference, 13 to 14 Nov, TERI Bengaluru). A real crawl of 12 pages kept 3 current events (5 were over). **Correction (2026-11-05):** this source found no events through the gateway's real fetcher because Hasgeek negotiates content: a request that lists `application/json` first gets a JSON version of each event page with no JSON-LD. The crawler now asks for pages as HTML (`PAGE_ACCEPT`, WJ-579); with that a 20-second run reads about 9 pages and finds the current events. (My first check used my own fetch instead of the gateway's, so it never exercised this.) Hasgeek's daily sitemaps can't be used: the crawler sorts a sitemap index and reads only the first five children, which are the oldest (2011). **Noise to expect:** Hasgeek also publishes call-for-papers and sponsor-deck pages as events, stated as online (for example "Sponsor The Fifth Elephant 2026 Winter Edition"); they are shown as the source states them. **Terms to confirm:** Hasgeek's terms for reuse of its event pages. |
| **Helsinki Linked Events** (via the gateway, `apps/data-gateway/sources/helsinki-linkedevents.json`, in the admin catalogue; WJ-573) | **Defined, not added**: terms pending; the owner adds it from the catalogue, Tests and Activates | The City of Helsinki's open events data (`api.hel.fi/linkedevents/v1/event/`, no key), licensed CC BY 4.0 per the city's developer portal and the open-data catalogues (read second-hand on 2026-11-01; images carry stricter licences and are not used). Only events with an English name, no series, no longer than 14 days (3,709 on 2026-11-01: library workshops, meetups, concerts, short exhibitions), with the venue and city, and the city's own page (`tapahtumat.hel.fi/en/events/<id>`). Times are UTC moments; the source's `timezone: "Europe/Helsinki"` (WJ-508) makes Events show the day in Helsinki. A schema.org status of EventCancelled or EventPostponed is left out. Up to 20 pages of 100 a day, a second apart, additive across runs. Real payload through the gateway's validator and mapper: 91 of 100 kept (the rest already over). **Caveat:** it is ~3,700 Finnish events in a global dataset, so an unfiltered word like "music" will list many of them; add it when that is acceptable, or once Find narrows by the person's place. **Terms to confirm:** the licence page itself, and api.hel.fi's robots.txt (unreadable from the build environment). |

| **AllEvents India metros** (via the gateway, `apps/data-gateway/sources/allevents-india.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | India's everyday events (concerts, comedy, workshops, meetups, festivals, kids') from allevents.in city pages: Bengaluru, Delhi, Mumbai, Hyderabad, Chennai, Pune, Kolkata (two pages each), Ahmedabad, Jaipur, Goa, Gurgaon, Noida, Chandigarh, Lucknow. robots.txt (read 2026-11-29) allows `/<city>/all`; each page carries ~45 schema.org Events (ItemList). A `structured` source with `extraUrls` (new, WJ-990), a second apart. **Live dry run 2026-11-29: 831 upcoming events** from 21 pages (2 slugs didn't load). Terms to confirm: AllEvents' reuse terms. |
| **AllEvents India cities** (via the gateway, `apps/data-gateway/sources/allevents-india-cities.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | The same for 24 more Indian cities (Kochi, Indore, Coimbatore, Nagpur, Surat, Vadodara, Bhubaneswar, Visakhapatnam, Mysuru, Thiruvananthapuram, Bhopal, Patna, Guwahati, Dehradun, Mangaluru, Nashik, Ludhiana, Varanasi, Amritsar, Ranchi, Raipur, Madurai, Vijayawada, Udaipur). **Dry run: 762 upcoming events.** Split from the metros so each run fits the 40-second budget. |
| **AllEvents world cities** (via the gateway, `apps/data-gateway/sources/allevents-world.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | 23 cities outside India where members live or travel (New York, London, Singapore, Dubai, Toronto, Sydney, Kathmandu, Dhaka, Colombo, …). **Dry run: 272 upcoming** (123 repeats across cities dropped). |
| **dev.events** (via the gateway, `apps/data-gateway/sources/dev-events.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Developer conferences from dev.events' region pages (India and six Indian cities, online, online AI, each continent), ~32 schema.org Events a page. robots.txt allows all but two Meta crawlers. Not developers.events (a different site, CC BY-NC). **Dry run: 313 upcoming** (122 repeats dropped). Terms to confirm: no data licence stated. |
| **Unstop hackathons** (via the gateway, `apps/data-gateway/sources/unstop-hackathons.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | India's largest college hackathon platform. `unstop.com/api/public/opportunity/search-result?opportunity=hackathons&oppstatus=open`, paged by `data.next_page_url`. robots.txt (read 2026-11-29) has `Allow: /api/public/*` (more specific than its `Disallow: /api/*`, so allowed; the Internships note `unstop-robots` predates this). **Unstop states registration dates and an end date, no event start**, so startDate is registration opening and `registrationEnd` is kept. **Dry run: 180 open hackathons.** Terms to confirm: Unstop's reuse terms. |
| **Unstop workshops & webinars** (via the gateway, `apps/data-gateway/sources/unstop-workshops.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Same API, `opportunity=workshops`: free and paid workshops and webinars by Indian colleges and companies. **Dry run: 110.** |
| **Unstop conferences** (via the gateway, `apps/data-gateway/sources/unstop-conferences.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Same API, `opportunity=conferences`, mostly academic conferences at Indian colleges. **Dry run: 12.** |
| **CodeChef contests** (via the gateway, `apps/data-gateway/sources/codechef-contests.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | India-run online programming contests from CodeChef's own public contest list (`/api/list/contests/all`, `future_contests`), start and end in India time, each linking to `codechef.com/<code>`. `allRemote: true` now marks an events source's records online (WJ-990). **Dry run: 5** (the next week or two of contests). Terms to confirm: CodeChef's reuse terms. |
| **Bangalore International Centre** (via the gateway, `apps/data-gateway/sources/bic-events.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | BIC's programme (talks, music, theatre, film, festivals) from its site's The Events Calendar REST API (`/wp-json/tribe/events/v1/events`, paged by `next_rest_url`). **Dry run: 14 upcoming.** Small but a real Bengaluru venue; other Indian venues tried (below) don't run this API. Terms to confirm: BIC's terms. |
| **CTFtime** (via the gateway, `apps/data-gateway/sources/ctftime-events.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Capture-the-flag security contests worldwide from CTFtime's documented public API (`/api/v1/events/`), with organiser, start and finish; online ones have no place. **Dry run: 20 upcoming.** Terms to confirm: no data licence stated. |
| **CFPtime** (via the gateway, `apps/data-gateway/sources/cfptime-conferences.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Tech and security conferences with an open call for papers (`api.cfptime.org/api/upcoming/`), with start date, place and own site; the call for papers and its deadline are kept. **Dry run: 29.** Terms to confirm: no data licence stated. |
| **Hack Club hackathons** (via the gateway, `apps/data-gateway/sources/hackclub-hackathons.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Student and high-school hackathons worldwide (`hackathons.hackclub.com/api/events/upcoming/`, open source), with dates, place and whether virtual. **Dry run: 14.** Terms to confirm: no licence stated for the listings. |
| **Que faire à Paris** (via the gateway, `apps/data-gateway/sources/paris-que-faire.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | The City of Paris's events open data (ODbL per the dataset's metadata), 20 pages of 100 starting within the last month, ordered by start. **Dry run: 2,000.** Same crowding caveat as Helsinki: French titles in a global dataset. Terms to confirm: ODbL attribution. **Robots:** the Opendatasoft portal's robots.txt disallows `/api/` for crawlers although the API is its documented open-data access; owner decision `opendatasoft-robots`. |
| **OpenAgenda (France)** (via the gateway, `apps/data-gateway/sources/openagenda-france.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | OpenAgenda's public agendas as Opendatasoft's open dataset (Licence Ouverte v1.0 per its metadata), no key, only scheduled events (status Programmé) starting from today: 20 pages of 100. Complements the keyed OpenAgenda provider. **Dry run: 1,999.** Crowding caveat as above. **Robots:** the Opendatasoft portal's robots.txt disallows `/api/` for crawlers although the API is its documented open-data access; owner decision `opendatasoft-robots`. |
| **Brisbane City Council events** (via the gateway, `apps/data-gateway/sources/brisbane-events.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Brisbane's events open data (CC BY 4.0 per its metadata): library talks, tours, markets, festivals. **Dry run: 1,987.** Crowding caveat as above. **Robots:** the Opendatasoft portal's robots.txt disallows `/api/` for crawlers although the API is its documented open-data access; owner decision `opendatasoft-robots`. |
| **Open Data Euskadi culture events** (via the gateway, `apps/data-gateway/sources/euskadi-events.json`, in the admin catalogue; WJ-990) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | The Basque Government's culture-events API (`api.euskadi.eus/culture/events/v1.0/events/upcoming`), 15 pages of 100, each linking to its venue's own page (events whose page is plain http are left out). **Dry run: 1,416.** Licence read second-hand (CC BY 4.0); terms to confirm. |
| **India Running** (via the gateway's crawler, `apps/data-gateway/sources/indiarunning-events.json`, in the admin catalogue; WJ-991) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | Runs, marathons, cycling and triathlons across India. robots.txt (read 2026-11-29) allows everything and lists a sitemap naming 134 race pages under `/events/`; each carries a schema.org Event (dates, venue, city). The sitemap names pages on the bare host and the site serves them on `www.`: the crawler now treats the two as one site (WJ-991, shared layer). **Dry run: 134 of 134 upcoming** (a long run; a short run reads ~40, later runs add the rest). Terms to confirm: India Running's reuse terms. |
| **TradeIndia trade fairs: India by month** (via the gateway's crawler, `apps/data-gateway/sources/tradeindia-tradeshows-india.json`, in the admin catalogue; WJ-991) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | India's trade fairs and exhibitions (866 listed). A links crawl over TradeIndia's India listing, upcoming and month pages (Dec 2026–Sep 2027, ~30 fairs each, ~330 fair pages); each fair page carries a schema.org Event (start, end, venue, city, organiser). robots.txt (read 2026-11-29) disallows only comments, banners, baskets and account pages. **Dry run: 103 upcoming in one long run** (the site answers in ~2 s a page; runs merge). Terms to confirm: TradeIndia's reuse terms. |
| **TradeIndia trade fairs: exhibition cities** (via the gateway's crawler, `apps/data-gateway/sources/tradeindia-tradeshows-cities.json`, in the admin catalogue; WJ-991) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | The same for 11 city pages (New Delhi, Mumbai, Bengaluru, Chennai, Greater Noida, Pune, Hyderabad, Kolkata, Coimbatore, Gandhinagar, Ahmedabad; ~360 fair pages). **Dry run: 93 upcoming in one long run.** |
| **dev.events India meetups** (via the gateway, `apps/data-gateway/sources/dev-events-meetups-india.json`, in the admin catalogue; WJ-991) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | dev.events' meetup section (`/meetups/AS/IN`, by topic and 14 cities), which the conference source doesn't read: AWS, GDG, PyData, CNCF and other community meetups, as schema.org Events. **Dry run: 46 upcoming** (286 repeats across pages dropped). Terms to confirm: no data licence stated. |
| **AllEvents India by category** (via the gateway, `apps/data-gateway/sources/allevents-india-categories-{a,b,c,d}.json`, in the admin catalogue; WJ-991) | **Defined, not added**: terms pending; added, tested and activated from the catalogue | AllEvents' category pages (workshops, sports, business, arts, food & drinks, theatre, trips, comedy; 15 events each), many not on a city's `/all` pages (Bengaluru: 90 → 161). Four files of three cities each, sized for the 40-second run: Bengaluru/Delhi/Mumbai, Hyderabad/Chennai/Pune, Kolkata/Ahmedabad/Jaipur, Gurgaon/Noida/Kochi. robots.txt allows these paths. **Dry run: 323, 178, 265 and 160 upcoming** (some also on the `/all` sources; Events lists an event once). Terms to confirm: as for AllEvents above. |
**Researched, not built** (owner, 2026-11-01: any genuine public feed or page is fine unless its robots.txt or terms forbid automated access; never harvest private people's profiles)

| Option | Open/paid | Verdict |
|---|---|---|
| GDG and CNCF community events (Bevy: `gdg.community.dev/api/event/`) | Public JSON, no key; 903 live events | **robots.txt disallows `/api/`** (and asks for a 2-second crawl delay), and the gateway honours robots.txt. Not built until the owner decides whether to read it anyway or asks Google/Bevy (CNCF's site redirects to a different host). |
| Commudle (India community events) | robots.txt allows crawling | Its event pages carry no schema.org Event data and its sitemaps sit on another host. Nothing to read. |
| Luma (luma.com) | robots.txt: no rule for ordinary crawlers; sitemap lists ~17,000 event pages with Event JSON-LD | Global, not India: none of 16 sampled pages were in India; one polite pass would take about two weeks. Left as an owner call (Setup to-do: "Luma"). |
| MLH hackathons (mlh.com), FOSS United (fossunited.org), Meraevents, Explara | Allowed or open | MLH, FOSS United and Meraevents event pages carry no schema.org Event data; FOSS United's robots.txt also disallows `/api/`; Explara's sitemap holds marketing pages, not events. Nothing to read. |
| Paris "Que faire à Paris" (Opendatasoft), football-data.org (free key, 10 requests a minute), ATDW (Australia) | Open / free key / ask for access | Named by the shared-layer session as possible; not built in WJ-730 (the Paris host is unreachable from the build environment, football-data.org needs a key and a mapping, ATDW needs ATDW's agreement, an owner decision). |
| PredictHQ, Songkick, Bandsintown, Humanitix | Trial / closed / by artist only / your own events only | Skipped: PredictHQ is a trial only, Songkick's API is closed, Bandsintown answers only for a named artist, Humanitix lists only the account's own events. |
| NCPA Mumbai (4,340 event pages), Incredible India festival pages (590) | robots.txt allows | Pages carry no Event data (NCPA) or no dates (Incredible India's festival guides are evergreen). Nothing to read. |
| UTSAV (utsav.gov.in, Ministry of Tourism calendar of festivals and fairs) | Public | Its TLS certificate chain didn't verify from the build environment, so nothing could be read; no workaround attempted. Worth testing from the gateway admin (Vercel). |
| BookMyShow, 10times, conferenceindex.org | — | Refuse automated access from the build environment (403 or a Cloudflare challenge). Recorded, not worked around. |
| Paytm Insider, Townscript | — | Insider is a client-rendered app with no sitemap or robots.txt; Townscript has been discontinued. |
| Townscript | — | Discontinued ("Townscript and Townhall services have been discontinued"). |
| Meetup event pages | robots.txt lists its events sitemap | Event pages carry Event JSON-LD, but the site is millions of pages and its terms forbid scraping; not a fit for a polite hourly crawl. Not built. |
| Paris "Que faire à Paris" (ODbL), Brisbane City Council "What's On" (CC BY 4.0), Melbourne events, Ghent events (all open data on Opendatasoft hosts) | Open licences, no key | Not reachable from the build environment on 2026-11-01 (connections reset), so their payloads could not be read and a mapping can't be written blind. Worth testing from the gateway's admin (it runs from Vercel) once someone can read a real record. |
| NYC Parks events (Socrata) | Open | Stale: the newest event is from 2019. Rejected. |
| Wikidata events | CC0 | Thin (about 6 upcoming conferences). Not worth a source. |
| Skiddle (UK), Eventfinda (NZ), SeatGeek (US) | Free keys, terms not read | Regional; no India value. Not built. |
| Eventbrite, Meetup | No public search (Eventbrite) / Pro only (Meetup) | Not used. |
| Vihaya, AllEvents, Insider and similar | Their own products | Not data sources; scraping them is not allowed. |

| Eventbrite discovery pages (/d/india--bengaluru/all-events/, /d/online/…) | robots.txt allows; 20–40 Event JSON-LD a page | **Refuses the gateway's client**: CloudFront answers Node's request 405 while curl gets 200 (bot protection, 2026-11-29). A technical barrier: not worked around. Worth one Test from Vercel. |
| Meetup find pages (/find/?location=in--Bengaluru) | Event JSON-LD, ~11 a page | **robots.txt disallows `/*?location=*`** (and `?source=`); `/cities/in/<city>/` answers 503. Not built. |
| Smithsonian events (trumba.com JSON) | Public feed | Over the gateway's 2 MB limit once decoded (`TOO_LARGE`). Would need a date-limited feed. |
| Madrid cultural agenda (datos.madrid.es) | Open data | 1,437 events, but every event link is plain http (madrid.es); the gateway keeps only https pages. |
| Doorkeeper (Japan), Taiwan Ministry of Culture, Localist campus calendars (MIT, Stanford), Indico (CERN, indico.global) | Open JSON | Work, but Japanese/Chinese-only titles, campus-only audiences, or mostly internal meetings. Not built. |
| Serendipity Arts, IHC, MAP, NCPA, Prithvi, Kala Ghoda, India Art Fair, Kalakshetra, IIC, Nasscom (The Events Calendar API) | — | No public events API on their sites (404 or no route); Ranga Shankara's host blocks automation (Imunify360). Only BIC was found. |
| conferencealerts.co.in, allconferencealert.net | — | Cloudflare challenge (403). Not worked around. |
| Toronto events, Fáilte Ireland, Turku/Espoo Linked Events, eventyay, MusicBrainz, Microsoft Reactor, GeeksforGeeks, Coding Ninjas, TechGig, Skillboxes, HighApe, Knowafest, Luma's API | — | Access denied, gone, unreachable, no upcoming events, needs parameters it won't take, or client-rendered with no data. Luma stays an owner decision (`luma-events`). |
| TradeIndia, India Running, AllEvents categories, dev.events meetups (WJ-991) | — | Built (above). |
| GDG chapters (gdg.community.dev, 67 Indian chapters, WJ-991) | robots.txt allows chapter and event pages (only `/api/`, `/gql/` and account paths disallowed; crawl-delay 2) | Event pages carry Event JSON-LD, but chapter pages link mostly past events: a long run over 34 chapters read 69 event pages for 5 upcoming. Its monthly event sitemaps (`sitemap-events-2026-12.xml`, 484 events worldwide) would work, but a source names one sitemap and these roll over monthly; would need a gateway option to read the current month's child sitemaps (shared layer). Not built. |
| Meraevents (WJ-991) | robots allows | Event pages **now** carry schema.org Event, but its event sitemaps hold 23,000 pages in alphabetical order, mostly past, and after a few requests the site answered with a Cloudflare challenge. A technical barrier: not worked around. |
| Dazzlerr (dazzlerr.com/events, WJ-991) | robots allows | Comedy and music shows in India, but every listing page carries the same JSON-LD block (10 events, most already past); 30 pages gave 14 upcoming. Not built. |
| Codeforces contest API, Taikai, hackathon.com, Python.org events, Kerala Tourism, UTSAV (WJ-991) | — | Codeforces: 4 upcoming, dates as Unix seconds (Events reads only ISO dates). Taikai: Apollo-normalised data, robots behind a Cloudflare redirect. hackathon.com and Kerala Tourism: client-rendered, no data in the page. Python.org: no structured dates. UTSAV: empty or unreachable answers again from the build environment. |
| Indian venues, institutes and campuses on The Events Calendar API (WJ-991: NMACC, G5A, JLF, CSMVS, DakshinaChitra, Kochi Biennale, Experimenter, Jagriti, ICTS, NCBS, T-Hub, 91springboard, NSRCEL, Krea, Azim Premji Univ., FLAME, IIMB, Quorum, IME, Kalakshetra, Prakriti, Sahapedia, Science Gallery, TIFR and others) | — | No public events API (no route, not WordPress, or refused). Goethe-Institut, Ashoka, TiE, YourStory, FilmFreeway, biztradeshows and ITPO answer 403; BIEC's robots.txt disallows all. |
| The page reader (`pageMeta`) for venue sites without structured data (WJ-991) | — | Not usable for events yet: it reads labelled text ("12 Dec 2026"), while Events needs an ISO start date (`outside.ts::dayOf`), so such an event would be dropped. A date-normalising label option would be a shared-layer change. |
**Open issues**
1. **India coverage** now comes from confs.tech, developers.events (23), Devfolio (hackathons) and HackerEarth, plus KonfHub once the owner adds it; there is still no open feed of everyday community meetups (Meetup, Commudle and Townscript are closed, empty or discontinued).
2. **Imported events carry no capacity or price we control**: RSVP is only for events posted on WonderWorks; outside ones link out.
3. **Minors:** the platform doc marks Events as sensitive for minors; age rules must come from the source.

## 9a. Scholarships & Projects (2026-11-01)

A dataset of its own (`module = 'scholarships'`), always searched worldwide. Built-in connectors in `server/scholarships/sources.ts`; every listing past its deadline, without an https official link, or asking a fee to apply is dropped (`server/scholarships/search.ts::outside`).

| Source | Status | What it gives |
| --- | --- | --- |
| **WonderWorks organisations** (`schol_wonderstar`) | Live | Scholarships and projects organisations post in a Hiring workspace, applied to on WonderWorks. |
| **Grants.gov** (`schol_grants_gov`) | Live, no key | `search2` (public, no key), eligibility "Individuals" only, titles that read as for students. Terms allow display with the notice "This product uses the Grants.gov API but is not endorsed or certified by HHS", shown on its listings. Few hits (3 on 2026-11-01). |
| **Unstop** (`schol_unstop`) | **Live, terms pending**, no key | `unstop.com/api/public/opportunity/search-result` (public JSON) for scholarships, hackathons and competitions open to students in India; 86 open on 2026-11-01. Listings it marks `isPaid` or closed for registration are left out. Terms to confirm: no published reuse terms for the API (ask Unstop). |
| **Devpost** (`schol_devpost`) | **Live, terms pending**, no key | `devpost.com/api/hackathons?status[]=open` (public JSON), open hackathons as projects with their submission deadline and prizes; 44 open on 2026-11-01. Terms to confirm: the hackathon list is public JSON but its terms don't state reuse (ask Devpost). |
| **EU Funding & Tenders: fellowships** (`schol_eu_msca`) | **Live, terms pending**, no key | The portal's search API (`api.tech.ec.europa.eu/search-api`, public key `SEDIA`), open fellowship calls only (MSCA Postdoctoral Fellowships, ERA Fellowships), each linked to its call page. Terms to confirm: Commission reuse policy (CC BY 4.0) for this endpoint. |
| **Opportunity Desk** (`schol_opportunity_desk`) | **Live, terms pending**, no key | The site's public WordPress RSS feed for scholarships and fellowships (pages 1–3): one post per opportunity, with the deadline its post states ("Deadline: December 14, 2026"); round-up posts are left out. 25 on 2026-11-01. Links go to the post, which links to the provider. Terms to confirm: reuse of post summaries (ask the site). |
| **Scholars4Dev** (`schol_scholars4dev`) | **Live, terms pending**, no key | The same for Scholars4Dev's feed (international scholarships). 20 on 2026-11-01. Terms to confirm: reuse of post summaries. |
| **Devfolio** (`schol_devfolio`) | **Live, terms pending**, no key, `geography: ["IN"]` | The public hackathon search Devfolio's own site uses (`api.devfolio.co/api/search/hackathons`, type `application_open`): hackathons open for applications in India, each closing when registration ends, linked to its own Devfolio page; private ones are left out. 10 on 2026-11-01. Terms to confirm: no published reuse terms (ask Devfolio). |
| **Opportunities for Africans** (`schol_opportunities_for_africans`) | **Live, terms pending**, no key | The site's public WordPress RSS feed (pages 1–3), one post per opportunity with its stated deadline. 28 open on 2026-11-03. Terms to confirm: reuse of post summaries. |
| **Mladiinfo** (`schol_mladiinfo`) | **Live, terms pending**, no key | The site's public RSS feed (pages 1–3): scholarships, competitions and youth opportunities; many posts have already closed and are left out. 10 open on 2026-11-03. Terms to confirm: reuse of post summaries. |
| **HackerEarth** (`schol_hackerearth`) | **Live, terms pending**, no key | The public challenge list HackerEarth's browser extension reads (`/chrome-extension/events/`): ongoing and upcoming hackathons, closing when submissions end. 2 on 2026-11-03. Terms to confirm: no published reuse terms (ask HackerEarth). |
| **Kaggle competitions** (`schol_kaggle`) | **Needs setup** | Kaggle's API (`/api/v1/competitions/list`). Owner: set `KAGGLE_API_TOKEN` in Admin → Keys (free: kaggle.com → Settings → API → Generate New Token; starts `KGAT_`, sent as Bearer), or the older `KAGGLE_USERNAME` + `KAGGLE_KEY`. |
| **Simpler.Grants.gov** (`schol_simpler_grants`) | **Needs setup** | The newer Grants.gov API (`POST https://api.simpler.grants.gov/v1/opportunities/search`, header `X-API-Key`): posted and forecasted opportunities open to individuals (`applicant_type: individuals`) that read as being for students, with their summary, eligibility, award ceiling and close date; each links to its simpler.grants.gov page. 60 requests a minute, 10,000 a day. Owner: set `SIMPLER_GRANTS_API_KEY` in Admin → Keys (free, self-serve via Login.gov at https://simpler.grants.gov/developers; it is disabled after 30 days unused). US federal data, public domain. Overlaps Grants.gov (same opportunities; this one adds summaries). |
| **clist.by programming contests** (`schol_clist`) | **Needs setup, terms pending** | clist.by API v4 (`/api/v4/contest/?upcoming=true`, header `Authorization: ApiKey <username>:<key>`): upcoming programming contests on about 200 platforms (Codeforces, CodeChef, LeetCode, AtCoder…), as online projects closing when they start, linking to the contest's own page. 10 requests a minute (one per search). Owner: set `CLIST_USERNAME` and `CLIST_API_KEY` in Admin → Keys (free: log in at clist.by, then API). Terms pending: clist.by's API terms of service for showing its contest list. |
| **Buddy4Study** (gateway crawl, `data-gateway/sources/buddy4study-scholarships.json`) | **Paused until Test + Activate, terms pending**, no key, `geography: ["IN"]` | Crawl of `sitemap1.xml`, which lists about 1,380 `/scholarship/` pages oldest first, mostly expired: `newestPages: 300` reads only the newest 300, newest first (a gateway option added for this, WJ-532). Each page's Next.js data (`nextDataPath` `props.pageProps.scholarship.scholarship`) gives the title, the provider (`scholarshipProviders.0.providerName`; the page's own `providerName` field is the literal "None"), eligibility summary, deadline, award and the provider's own apply/official link (`attr.officialUrl`). Past deadlines are dropped at collection (`dropPastAfter: deadline`). A run reads about 17 pages, 2 s apart, every 6 hours, so the 300 are covered in about 4–5 days, inside the 7-day retention. Checked 2026-11-05: a 20 s test read 8 pages and found 6 valid listings (1 past). Robots.txt allows it. Terms to confirm: reuse of Buddy4Study's listings (owner decision "buddy4study-crawl"). Pages with no provider show "Provider not stated" (#620). Since WJ-535 it feeds two modules: its own type field (`oppurtunityType`, mapped as `attr.type`) sends "Internship" listings to Internships and everything else to Scholarships (`moduleFilter`, WJ-718); Internships keeps only titles that read as internships. |
| **Scholarships Corner** (`schol_scholarships_corner`) | **Live, terms pending**, no key | International scholarships and fellowships with stated deadlines; blog, guide, conference and internship posts left out (`scholarshipscorner.website/feed/`, pages 1–3). 16 open (13 with a deadline) on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **Scholarship Union** (`schol_scholarship_union`) | **Live, terms pending**, no key | Fully funded scholarships worldwide; almost every post states its deadline; online-course and internship posts left out (`scholarshipunion.com/feed/`, pages 1–3). 27 open (25 with a deadline) on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **Scholarship Region** (`schol_scholarship_region`) | **Live, terms pending**, no key | Master's and PhD scholarships (main category Scholarships or Fellowships only); posts state no deadline, so an undated post older than 45 days is dropped (`www.scholarshipregion.com/feed/`, pages 1–3). 7 open on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **OYA Opportunities** (`schol_oya`) | **Live, terms pending**, no key | Scholarships, fellowships, competitions, awards and exchanges (main category); no stated deadlines, 45-day age limit (`oyaop.com/feed/`, pages 1–3). 24 open on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **Opportunities Corners** (`schol_opportunities_corners`) | **Live, terms pending**, no key | Fully funded scholarships, exchanges and summer schools; conference, internship and training posts left out; 45-day age limit (`opportunitiescorners.com/feed/`, pages 1–3). 6 open on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **Youth Opportunities Hub** (`schol_youth_opportunities_hub`) | **Live, terms pending**, no key | Bursaries, scholarships and fellowships, many in South Africa, with the closing date the post states; jobs and internships left out (`www.youthopportunitieshub.com/feed/`, pages 1–3). 13 open (9 with a deadline) on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **Scholarships in India** (`schol_scholarships_in_india`) | **Live, terms pending**, no key | Indian scholarships (state minority-welfare schemes, CSR and foundation awards: Jindal, Altius, FFE, Deutsche Bank, Mahindra); posts state no deadline, 60-day age limit; `geography: ["IN"]` (`www.scholarshipsinindia.com/feed/`, pages 1–3). 15 open on 2026-11-29. Terms to confirm: reuse of post summaries (ask the site). |
| **CodeChef contests** (`schol_codechef`) | **Live, terms pending**, no key | The public contest list CodeChef's site reads: running contests (closing when they end) and upcoming ones (closing when they start), region India (`www.codechef.com/api/list/contests/all`). 5 on 2026-11-29. Terms to confirm: no published reuse terms (ask CodeChef). |
| **Codeforces contests** (`schol_codeforces`) | **Live, terms pending**, no key | Codeforces' documented public API: contests not yet started, closing at their start (`codeforces.com/api/contest.list`). 4 on 2026-11-29. Terms to confirm: reuse of the contest list (codeforces.com/apiHelp states no licence). |
| **LeetCode contests** (`schol_leetcode`) | **Live, terms pending**, no key | The public GraphQL query LeetCode's site makes: its next weekly and biweekly contests (`leetcode.com/graphql `upcomingContests``). 2 on 2026-11-29. Terms to confirm: no published reuse terms (ask LeetCode). |
| **CTFtime security competitions** (`schol_ctftime`) | **Live, terms pending**, no key | CTFtime's public API: capture-the-flag competitions starting in the next 60 days, only Open, Academic or High-school ones (prequalified and invite-only finals left out) (`ctftime.org/api/v1/events/`). 14 on 2026-11-29. Terms to confirm: CTFtime's API page asks for no key; reuse of its event list to confirm. |
| **EvalAI challenges** (`schol_evalai`) | **Live, terms pending**, no key | Running, approved, public AI research challenges, closing when submissions end; host team named (`eval.ai/api/challenges/challenge/present/approved/public`). 18 on 2026-11-29. Terms to confirm: no published reuse terms for the list (ask CloudCV / EvalAI). |
| **Zindi data science challenges** (`schol_zindi`) | **Live, terms pending**, no key | The public list Zindi's site reads: open challenges with prizes (9 of 528 on 2026-11-29); restricted or code-only ones left out (`api.zindi.africa/v1/competitions?status=active`). 9 on 2026-11-29. Terms to confirm: no published reuse terms (ask Zindi). |
| **Hack Club hackathons** (`schol_hack_club`) | **Live, terms pending**, no key | Hack Club's public list of upcoming high-school and college hackathons, each linked to its own site, closing when it starts, with its city (`hackathons.hackclub.com/api/events/upcoming`). 13 on 2026-11-29. Terms to confirm: reuse of the list (open API, no stated licence; ask Hack Club). |
| **HackerRank hackathons** (`schol_hackerrank`) | **Live, terms pending**, no key | The public list HackerRank's site reads; only contests that haven't ended (it also returns old ones) (`www.hackerrank.com/rest/contests/upcoming`). 2 on 2026-11-29. Terms to confirm: no published reuse terms (ask HackerRank). |
| **WeMakeScholars** (gateway crawl, `data-gateway/sources/wemakescholars-scholarships.json`, WJ-1011) | **Paused until Test + Activate, terms pending**, no key | Its scholarship sitemap (`sitemap_scholarship.xml.gz`, 24,079 pages, newest first) through the page reader (13.7a): title, description, provider ("Source"), deadline and funding ("Scholarship amount"), linked to the scholarship's page. `firstPages: 5000` reads only the first 5,000; samples to page 7,750 all had deadlines from 20 Dec 2026 on, while pages past about 9,000 had closed. A page without a dated deadline, or past it, is left out. A live run on 2026-11-29 read 15 pages: 15 open scholarships with provider and deadline. Hourly runs of 50 pages cover the 5,000 in about four days. Terms to confirm: reuse of its scholarship pages (owner decision `wemakescholars-crawl`). |
| **Scholarships360** (gateway crawl, `data-gateway/sources/scholarships360-scholarships.json`, WJ-1011) | **Paused until Test + Activate, terms pending**, no key, `geography: ["US"]` | US scholarships from its sitemap index (the newest children: about 1,550 pages updated July–November 2026) through the page reader: title, description, deadline ("Application Deadline"), open date and grade level. A page not open for applications prints only an "Expected Deadline" and is left out (`moduleFilter` needs a dated deadline). Its award labels repeat on the page's side cards, so the award isn't read. A live run on 2026-11-29 read 12 pages: 5 open, 7 not open. Terms to confirm: reuse of its scholarship pages (owner decision `scholarships360-crawl`). |
| **Partner uploads** (`works_gateway_scholarships`) | Draft until activated | A college, foundation or CSR team's list, uploaded through the gateway (§13.7). |

Third pass (2026-11-03): **scholarship-positions.com** redirects automated requests to a Cloudflare page (not bypassed). **Youthop**, **ScholarshipsAds** (feeds 404), **Opportunities for Youth** (403), **After School Africa** (feed redirects to its home page): no feed. **LFX Mentorship**: its API still answers "being upgraded" (503). **Buddy4Study** through the gateway: its scholarship pages carry no schema.org listing types the gateway reads (JobPosting, Event, Product, Service, LocalBusiness), only Next.js page data, so a gateway crawl needs a new capability (asked of the shared layer).

India pass (2026-11-01): **Buddy4Study** has no open API or feed; robots.txt allows its sitemap (about 1,370 `/scholarship/` pages, many expired) and each page carries the scholarship's deadline, eligibility and award as structured data, so it is a candidate for a paused gateway sitemap crawl, left to the owner (Setup to-do: "Buddy4Study: crawl its scholarship pages?"); its site's private API was not reverse-engineered. **National Scholarship Portal**: no API, feed or data.gov.in dataset of open schemes, and its site did not complete a TLS handshake from our servers; link only (Setup to-do). **data.gov.in**: its API reset our connection; no scholarship-listing dataset found. **Hack2skill**: no public JSON (its URL serves the app page). **Unstop** (already live) covers Indian scholarships and competitions.

Looked at on the second pass (2026-11-01), not added: **LFX Mentorship** (its API answered "being upgraded", 503; re-check), **MLH** events (Cloudflare redirect on the events page; not bypassed), **NSF** program announcements RSS (programmes for institutions, not students), **DAAD** (results load through its page only), Indian state scholarship portals (no feed or API found; listings link to them).

Looked at, not added: India's **National Scholarship Portal** (no API or feed; listings link to it), **Buddy4Study**, **Fastweb** and **Scholarships.com** (no open API or feed), **Google Summer of Code** (its API returned no current programme on 2026-11-01; re-check when the 2027 programme opens), **Outreachy** (no public JSON), **DAAD** scholarship database (search only through its page; a gateway crawl candidate), **EURAXESS** (job offers, mostly positions; a gateway candidate for fellowships).

---

## 10. Buy, Sell & Rent

Dataset `marketplace`. WonderWorks listings (`server/marketplace/sources.ts`), plus, once the gateway runs, businesses' own catalogues (below). Outside items are link-outs: Find shows the shop's name, its stated price in rupees, the source and a link back; nothing is messaged, offered on or paid for on WonderWorks, and no private seller is ever read.

**Researched**

| Option | Open/paid | Verdict |
|---|---|---|
| eBay Browse API | Free self-serve keyset (shared-layer report, 2026-11-05: 5,000 calls a day; an earlier note here said production needs approval, and eBay's developer pages refuse our server's fetch with 403, so this is unconfirmed: the key's Test and the first live search settle it) | Built 2026-11-05 as `mkt_ebay` (`server/marketplace/ebay.ts`): fixed-price items only, price in its own currency, "eBay seller", links to eBay; "Needs setup" until `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` are set on Admin → Keys. Terms pending: the eBay API licence (caching, display) and EPN attribution. |
| Flipkart Affiliate API | Free self-serve (affiliate.flipkart.com): tracking ID + API token | Built 2026-11-05 as `mkt_flipkart` (`server/marketplace/flipkart.ts`): keyword search (10 items a call; marked "deprecated soon" in Flipkart's docs), in-stock INR items only, "Flipkart seller", links to Flipkart; "Needs setup" until `FLIPKART_AFFILIATE_ID` and `FLIPKART_AFFILIATE_TOKEN` are set. Terms pending (af_tou.html): no use "in a similar or competitive platform", no use of Flipkart's name without written consent, 20 calls a second. |
| Best Buy Products API, Etsy v3 | Free key (Best Buy; temporary caching only); Etsy needs Commercial Access review | Not built (shared-layer suggestion, 2026-11-05: possible later). Etsy's review is an owner decision. |
| Craigslist (scraper services) | Paid per result, unofficial | Rejected: no official API, terms risk. |
| OLX, Mercari, Gumtree | No public API found | Not possible. |
| Open datasets of used goods or rentals | None found | — |

**India pass (2026-11-01).** Three Shopify shops publish their public product feed (`/products.json`: title, price, link, category, availability; INR per each shop's `meta.json`) and none disallows it in robots.txt. Each is a paused gateway source (`apps/data-gateway/sources/*-products.json`, `modules: ["marketplace"]`, `geography: ["IN"]`, `publicBusinesses: true`, "terms pending", 1.5 s between pages, up to 1,000 items a run, 4-day retention). Verified by mapping 120 live products (40 each) to valid listings.

| Source | Items | Notes |
|---|---|---|
| Chumbak (`chumbak-products`) | about 2,100 | Design-led home decor, gifts, bags. |
| Okhai (`okhai-products`) | about 9,500 | Social enterprise: handcrafted textiles, jewellery and home goods by rural artisans; each item's vendor is the artisan group. |
| TJORI (`tjori-products`) | about 2,500 | Handcrafted fashion, jewellery and home accessories. |

Looked at, not added: **Nicobar** (rate-limits our servers, 429), **India Circus**, **Jaypore**, **Fabindia** (no public product feed), **Craftsvilla**, **Dastkari Haat**, **Rangreez** (did not answer), **KVIC** (robots.txt disallows everything), **Tribes India** (no robots or feed), **eauctionsindia.com** (bank auctions, mostly property: out of scope), **MSTC**, **IBAPI**, **data.gov.in** (no answer from our servers). Pre-loved: no open Indian dealer feed found; OLX, Quikr and Facebook Marketplace are never read. Terms are pending for all three shops; images stay off until the security policy allows the shops' image host (owner decision on Setup to-do).

**More shops (2026-11-29, WJ-1000; owner, 2026-11-28: "go deeper, look for more sources").** 83 more shops' own product feeds, found by asking about 300 craft, handloom, emporium, pre-loved, refurbished, rental and fair-trade sites for `/products.json`. Each is a paused gateway source of the same shape as the first three (`modules: ["marketplace"]`, `publicBusinesses: true`, "terms pending", 1.5 s between pages, twice a day at most, 4-day retention, at most about 1,000 items a run, so the biggest catalogues are read in part). Each was run through the gateway's own collector against the live shop: 59,016 records read in all, 45,642 of them showable (a price of at least 1 and in stock; the rest drop out in Find). Three things differ from the first three shops:

- **The seller is the shop**, named in its file (`"employer": "=Khadi India (KVIC)"`): these feeds' vendor field is a brand, a maker's stock name or a code, and sometimes a person's name, which is never read.
- **A shop that prices in dollars or pounds says so** (`"attr.currency": "=USD"`), and Find shows its price as stated.
- **A shop that sells only pre-owned goods marks every item Used** (`"attr.condition": "=Used"`; Open box for mobex.in). Where a shop also sells new goods, a filter keeps only the items whose title or type says pre-owned, refurbished or open box.

These use the gateway's literal mapping value (`=text`, added by the Jobs session in WJ-897); no gateway code changes here. No shop file states a title, a link, a price or availability: those are always the record's own (a test checks).

*Indian craft, handloom and home shops (66; rupees).*

| Source | In its catalogue | Live test, 2026-11-29 | Notes |
|---|---|---|---|
| iTokri (`itokri-products`) | 25,000+ | 1,000 read, 929 showable | Handmade textiles, crafts and art from artisan groups across India (Gwalior). |
| Rangsutra (`rangsutra-products`) | 574 | 574 read, 509 showable | An artisan-owned company: hand-embroidered and handwoven clothing and home textiles from rural Rajasthan and elsewhere. |
| Suta (`suta-products`) | 6,436 | 1,000 read, 576 showable | Handwoven and handcrafted sarees and clothing made with weaver clusters. |
| ellementry (`ellementry-products`) | 1,237 | 1,000 read, 459 showable | Handcrafted tableware, kitchen and home goods (Jaipur). |
| Nestasia (`nestasia-products`) | 14,908 | 1,000 read, 877 showable | Home decor, tableware and gifts. robots.txt bars 32 named crawlers, not ours. |
| The Decor Kart (`the-decor-kart-products`) | 2,351 | 1,000 read, 993 showable | Home decor, frames, tableware and gifts. |
| Freedom Tree (`freedom-tree-products`) | 2,122 | 1,000 read, 967 showable | Design-led furniture, textiles and home decor (Mumbai). |
| Peepul Tree (`peepul-tree-products`) | 275 | 275 read, 227 showable | Handmade Indian crafts and home textiles sold with their makers' stories. |
| Brown Living (`brown-living-products`) | 4,936 | 1,000 read, 543 showable | A marketplace of sustainable, plastic-free everyday goods from Indian makers. |
| Sirohi (`sirohi-products`) | 483 | 483 read, 403 showable | A social enterprise: baskets, bags and furniture handwoven by women artisans from upcycled and natural fibres. |
| Zishta (`zishta-products`) | 403 | 403 read, 362 showable | Traditional cookware and home goods made by artisan clusters (brass, clay, iron, soapstone). robots.txt bars 2 named crawlers, not ours. |
| Chidiyaa (`chidiyaa-products`) | 1,113 | 1,000 read, 672 showable | Hand-block-printed and handwoven sarees and clothing. |
| The Indian Ethnic Co. (`the-indian-ethnic-co-products`) | 1,140 | 1,000 read, 708 showable | Handcrafted clothing in traditional Indian textiles. |
| P-TAL (`ptal-products`) | 119 | 119 read, 94 showable | Brass, copper and kansa utensils hand-beaten by the Thathera artisans of Punjab. |
| WeaverStory (`weaverstory-products`) | 13,643 | 1,000 read, 771 showable | Handwoven sarees and textiles from Banaras, Kanchipuram and other weaving clusters. |
| The India Craft House (`india-craft-house-products`) | 3,848 | 1,000 read, 782 showable | Traditional Indian handicrafts from artisan groups and craft enterprises. |
| Kashmir Box (`kashmir-box-products`) | 1,000 | 1,000 read, 865 showable | Kashmiri crafts: pashmina, embroidery, papier-mache, foods. |
| Kadam Haat (`kadam-haat-products`) | 269 | 269 read, 234 showable | A social enterprise: baskets and bags woven from natural fibres by rural artisans. |
| Craft Maestros (`craft-maestros-products`) | 1,241 | 1,000 read, 371 showable | Indian master artisans' handicrafts. |
| EkiBeki (`ekibeki-products`) | 367 | 367 read, 299 showable | A social enterprise reviving Indian crafts: bidri, lacquerware, dhokra and others. |
| The Bombay Store (`the-bombay-store-products`) | 1,736 | 1,000 read, 650 showable | Indian gifts, crafts and home decor (Mumbai, since 1906). |
| Zwende (`zwende-products`) | 25,000+ | 1,000 read, 721 showable | A marketplace of independent Indian artists and craft studios. robots.txt bars 1 named crawlers, not ours. |
| Phool (`phool-products`) | 147 | 147 read, 107 showable | Incense and wellness goods handmade from recycled temple flowers (Kanpur). |
| Dharavi Market (`dharavi-market-products`) | 230 | 230 read, 222 showable | Leather goods and crafts made by Dharavi's artisans (Mumbai). |
| IKKIS (`ikkis-products`) | 180 | 180 read, 148 showable | Contemporary takes on everyday Indian objects, made by craftspeople. |
| Auroville Online Store (`auroville-products`) | 2,220 | 1,000 read, 943 showable | Goods made by Auroville's units: handmade paper, incense, clothing, foods. |
| Indiehaat (`indiehaat-products`) | 5,173 | 1,000 read, 995 showable | Handloom and hand-printed sarees, fabrics and clothing. |
| Parisera (`parisera-products`) | 2,354 | 1,000 read, 902 showable | Handwoven sarees and textiles from weavers and heritage shops. |
| Khadi India (KVIC) (`khadi-india-products`) | 787 | 787 read, 651 showable | The Khadi and Village Industries Commission's own online shop: khadi cloth, clothing and village-industry goods. |
| Nicobar (`nicobar-products`) | 16,228 | 1,000 read, 836 showable | Design-led clothing and home goods (Delhi). |
| Fabindia (`fabindia-products`) | 25,000+ | 1,000 read, 808 showable | Clothing, furnishings and home goods made with craft clusters across India. |
| Orange Tree Home (`orange-tree-products`) | 765 | 765 read, 757 showable | Handcrafted furniture and lighting (Jodhpur). |
| VarEesha (`vareesha-products`) | 1,322 | 1,000 read, 454 showable | Handcrafted home decor and tableware from Indian design studios. |
| Artisera (`artisera-products`) | 4,397 | 1,000 read, 533 showable | Indian fine art and collectibles. |
| Shilpsutra (`shilpsutra-products`) | 359 | 359 read, 291 showable | Handcrafted clothing and accessories. |
| Iraaya (`iraaya-products`) | 162 | 162 read, 159 showable | Handwoven sarees. |
| Indethnic (`indethnic-products`) | 106 | 250 read, 209 showable | Handloom sarees and clothing. |
| Claymango (`claymango-products`) | 1,317 | 1,000 read, 783 showable | Handmade home goods from Indian craft studios. |
| Upcycleluxe (`upcycleluxe-products`) | 4,156 | 1,000 read, 897 showable | A marketplace of upcycled and sustainable goods from Indian makers. |
| EcoKaari (`ecokaari-products`) | 754 | 754 read, 745 showable | A social enterprise: bags and accessories handwoven from waste plastic on charkha and handloom (Pune). |
| Dwij (`dwij-products`) | 213 | 214 read, 194 showable | Bags and accessories upcycled from post-consumer jeans (Mumbai). |
| Bandhej (`bandhej-products`) | 475 | 475 read, 474 showable | Handcrafted clothing and textiles (Ahmedabad). |
| Avani Earthcraft (`avani-earthcraft-products`) | 143 | 143 read, 95 showable | A Kumaon cooperative: naturally dyed, handspun and handwoven textiles. |
| Peoli (`peoli-products`) | 176 | 176 read, 71 showable | Hand-knitted and handwoven woollens made by women artisans in Almora. |
| Baro Market (`baro-market-products`) | 415 | 415 read, 385 showable | A marketplace of Indian artists and craft makers. |
| Nalli (`nalli-products`) | 25,000+ | 1,000 read, 989 showable | Silk and handloom sarees (Chennai, since 1928). |
| IKIRU (`ikiru-products`) | 7,248 | 1,000 read, 893 showable | Furniture and home goods from Indian design studios. |
| Oorjaa (`oorjaa-products`) | 332 | 339 read, 339 showable | Handmade lighting from banana fibre, cork and other sustainable materials (Bengaluru). |
| Kankatala (`kankatala-products`) | 12,725 | 1,000 read, 835 showable | Handloom sarees from weaving clusters across India (Visakhapatnam). |
| Pinklay (`pinklay-products`) | 1,562 | 1,000 read, 873 showable | Hand-block-printed clothing and home furnishings. |
| Home Artisan (`home-artisan-products`) | 1,146 | 1,000 read, 545 showable | Home decor, tableware and furnishings. |
| ExclusiveLane (`exclusivelane-products`) | 1,444 | 1,000 read, 552 showable | Handcrafted home decor and tableware from Indian artisans. |
| Aapno Rajasthan (`aapno-rajasthan-products`) | 4,338 | 1,000 read, 348 showable | Rajasthani handicrafts and home decor (Jaipur). |
| eCraftIndia (`ecraftindia-products`) | 14,592 | 1,000 read, 427 showable | Indian handicrafts and decor (Jaipur). |
| Nappa Dori (`nappa-dori-products`) | 540 | 540 read, 348 showable | Handcrafted leather goods (Delhi). |
| Indic Inspirations (`indic-inspirations-products`) | 1,042 | 1,000 read, 711 showable | Indian craft and heritage gifts. |
| Terracotta by Sachii (`terracotta-by-sachii-products`) | 299 | 299 read, 214 showable | Longpi black pottery and other handmade tableware from North-East India. |
| Upasana (`upasana-products`) | 251 | 251 read, 243 showable | Auroville design studio: handwoven and organic-cotton clothing from its social projects. |
| Doodlage (`doodlage-products`) | 272 | 272 read, 150 showable | Clothing upcycled from factory waste fabric (Delhi). |
| 11.11 / eleven eleven (`eleven-eleven-products`) | 896 | 896 read, 896 showable | Handspun, handwoven and naturally dyed clothing. robots.txt bars 1 named crawlers, not ours. |
| The Madras Trunk (`the-madras-trunk-products`) | 1,098 | 1,000 read, 960 showable | Handloom sarees and clothing (Chennai). |
| Ekaya Banaras (`ekaya-products`) | 1,669 | 1,000 read, 873 showable | Handwoven Banarasi sarees and textiles. robots.txt bars 1 named crawlers, not ours. |
| Kanakavalli (`kanakavalli-products`) | 1,752 | 1,000 read, 990 showable | Handwoven Kanjivaram saris (Chennai). |
| House of Ekam (`house-of-ekam-products`) | 1,003 | 500 read, 379 showable | Hand-block-printed curtains and home furnishings. |
| SootiSyahi (`sootisyahi-products`) | 924 | 924 read, 877 showable | Hand-block-printed home furnishings and clothing (Jaipur). |
| Cottons Jaipur (`cottons-jaipur-products`) | 683 | 683 read, 435 showable | Hand-block-printed cotton clothing (Jaipur). |

*Indian pre-owned and refurbished shops (7; rupees; every item marked Used or Open box).*

| Source | In its catalogue | Live test, 2026-11-29 | Notes |
|---|---|---|---|
| Ziniosa (`ziniosa-products`) | 1,410 | 1,000 read, 902 showable | Pre-owned, authenticated luxury bags, shoes and accessories. |
| Confidential Couture (`confidential-couture-products`) | 4,496 | 1,000 read, 427 showable | Pre-owned, authenticated luxury bags, watches and accessories. |
| Maple Store (`maple-store-products`) | 7,722 | 679 read, 465 showable (321 others left out by its filter) | Pre-owned Apple devices. |
| Newjaisa (`newjaisa-products`) | 971 | 956 read, 82 showable (15 others left out by its filter) | Refurbished laptops and desktops. |
| Grest (`grest-products`) | 79 | 40 read, 10 showable (39 others left out by its filter) | Refurbished Apple devices. |
| Control Z (`controlz-products`) | 81 | 73 read, 34 showable (8 others left out by its filter) | Renewed iPhones, iPads and Apple Watches. |
| mobex.in (`mobex-products`) | 1,873 | 327 read, 120 showable (673 others left out by its filter) | Open-box home appliances. |

*Shops that price in dollars or pounds (10): fair trade, and second-hand clothing and gear.*

| Source | In its catalogue | Live test, 2026-11-29 | Notes |
|---|---|---|---|
| Ten Thousand Villages (`ten-thousand-villages-products`) | 749 | 749 read, 692 showable | Fair-trade handicrafts from artisan groups in Asia, Africa and Latin America (US non-profit). |
| Global Goods Partners (`global-goods-partners-products`) | 406 | 406 read, 384 showable | Fair-trade handmade goods from women-led artisan groups (US non-profit). |
| Matr Boomie (`matr-boomie-products`) | 553 | 553 read, 510 showable | Fair-trade gifts and decor handmade by artisan communities in India (US). |
| Fair Trade Winds (`fair-trade-winds-products`) | 1,054 | 1,000 read, 962 showable | Fair-trade goods from artisan and producer groups. |
| Sustainable Threads (`sustainable-threads-products`) | 222 | 222 read, 214 showable | Fair-trade hand-block-printed and handwoven textiles made by Indian artisan groups (US). |
| SOKO (`soko-products`) | 80 | 80 read, 29 showable | Jewellery handmade by artisans in Kenya. |
| Artisans Crest (`artisans-crest-products`) | 680 | 680 read, 679 showable | Indian sculpture and heritage crafts by master artisans, priced in US dollars. |
| Geartrade (`geartrade-products`) | 25,000+ | 1,000 read, 680 showable | Used outdoor gear and clothing sold on consignment (US). robots.txt bars 1 named crawlers, not ours. |
| Thrifted.com (`thrifted-products`) | 25,000+ | 1,000 read, 977 showable | Second-hand and vintage clothing (UK). |
| Rokit (`rokit-products`) | 25,000+ | 1,000 read, 927 showable | Vintage and second-hand clothing (UK). |

**Tried 2026-11-29 and not added**

- **Feed pages over the gateway's 2 MB page limit:** Kalakaari Haath and Sowpeace (single pages of 4–15 MB at any page size that covers the catalogue).
- **Nothing in stock or mislabelled:** ReFit Global (3 of 250 items in stock), The Summer House (its feed works; dropped when its vendor field read "Clothing", before shops were named in their files, so it can be added in the next pass), Sasha World (a WooCommerce catalogue with no prices).
- **New and used mixed with no field that tells them apart:** Kitabay (about 25,000 books), 99bookscart (about 18,000), World of Books (first price is 0 on most items). Adding them would show used books as New.
- **Rental:** The Stylease's feed works (463 outfits) but its price is a rent, and an outside item has only a sale price; RentoMojo, Furlenco, Cityfurnish, Rentickle, Fabrento, Flyrobe, Rent It Bae, Sharepal, RentSher publish no feed or refuse (403, 404, 503). Owner decision `marketplace-rental-and-reverb`.
- **Reverb** (`api.reverb.com/api/listings`, about 660,000 used instruments, no key): needs an `Accept-Version` header the collector doesn't send, and many sellers are private people. Same owner decision.
- **Government and co-operative emporia:** Khadi India now answers (added). Tribes India (403), Central Cottage Industries (503), Co-optex (503), Poompuhar (503, 404), Gurjari (503), Cauvery, Lepakshi, Boyanika, Biswa Bangla, Tantuja, APCO, Utkalika (404: no product feed), Jharcraft (a page, not a feed).
- **Refused our collector (401 or 403):** Karagiri, Indian Shelf, Jaipur Rugs, Kiabza, Mojarto, Flyrobe, Unravel India, Book Thela, Bookflow, The Luxury Closet, Electronics Bazaar, Goodfair, SecondSale, Traidcraft, Oxfam Australia.
- **No public product feed (404 or a web page):** Jaypore, Gaatha, Anokhi, Good Earth, GoCoop, Craftsvilla, Dastkar, Shrujan, Khamir, Urmul, Tisser, Coppre, Fabriclore, Pashmina.com, Isha Life, Luxepolis, Ovantica, Cashify, BookChor, Bookswagon, Pustakkosh, Used Books Factory, Novica, Serrv, The Citizenry, The Little Market, Patagonia Worn Wear, Beyond Retro, thredUP, Vestiaire, Reebelo, Decluttr, Gazelle.
- **Feed works, left out as outside the module's line** (general fashion or goods, not craft or pre-loved): Go Colors, The Label Life, Aachho, Bunaai, Ambraee, Farida Gupta, Torani, Mokobara, The Postbox, Tarinika, Amouve, Bare Anatomy, Loom Solar, Daughters of India, Book Outlet. Any can be added from the same shape if the owner wants them.
- **Now answering, noted earlier as failing:** Nicobar (was 429) and Fabindia (was "no feed") both answered and are added.

Gateway change (shared layer): `publicBusinesses` is now also allowed for `marketplace` (a shop's or dealer's own catalogue); a private seller still needs verified consent.

**Open issues**
1. **There is little open supply.** A marketplace needs its own listings, which also fits the anti-scam rules (we know who listed).
2. **Housing and payments are sensitive** in the platform doc; any outside housing listings would need verification we can't do.

---

## 11. Credentials and where they live

| Env var | Source(s) | Free? | Status on production |
|---|---|---|---|
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adzuna India (Jobs, part-time, Internships, Teaching) and Adzuna's 7 English-speaking countries (Teaching) | Free tier | **Unverified** |
| `JOOBLE_API_KEY` | Jooble (Internships, Teaching) | Free key | **Unverified** |
| `USAJOBS_API_KEY`, `USAJOBS_EMAIL` | USAJOBS (Internships, Teaching) | Free key | **Unverified** |
| `THEMUSE_API_KEY` | The Muse | Key optional? | **Unverified** |
| `THEIRSTACK` | TheirStack (Jobs) | **Paid** | **Unverified** |
| `TICKETMASTER_API_KEY` | Ticketmaster (Events) | Free key | **Not set** (source shows Needs setup) |
| `OPENAGENDA_API_KEY` | OpenAgenda (Events) | Free key | **Not set** (source shows Needs setup) |
| `THESPORTSDB_API_KEY` | TheSportsDB (Events) | Paid supporter key (optional) | Not set: the free test key 123 is used |
| `JOBSLAKE_ADMIN_EMAILS` | Admin portal access | — | **Unverified** |

To verify: authorise the Vercel team once (`authorize_team_access`), then read the variable *names* on the `wonderjobs` project (never the values).

---

## 12. Cross-cutting open issues

1. **Licence and terms review.** "Public API" does not mean "licensed for our use". Each source's terms on storing, caching (24 hours), combining with other sources, attribution and showing salary need a written check. Only Jobs' partner portals have that process (`docs/PARTNER_INTEGRATIONS.md`).
2. **No public page for most listings.** Share links for outside listings go to the original posting; for WonderWorks-created listings in modules other than Jobs they open the module and need sign-in (WJ-456). Public pages would help sharing and search engines.
3. **Source health.** No alert when a free feed shrinks, changes shape or starts returning nothing; the person only sees "Unavailable".
4. **Quality measurement.** Duplicates, wrong module (a job in Internships) and stale postings are checked by eye.
5. **Admin Supabase and Vercel access.** The Supabase connector sees the wrong projects and the Vercel connector needs team authorisation; both block verifying live configuration.
6. **Personal data.** Any source that carries people (HN posts, founder datasets, freelancer profiles) must be either opt-in or reduced to non-personal fields.
7. **Per-module dataset isolation** is enforced by the `module` column and tested; any new source must be registered under exactly one module.

---

## 13. Adding or changing a source — checklist

1. Check the terms in writing; note them in this file.
2. Add the definition in `server/<module>/sources.ts` (or the Jobs registry) with `secretRef` if it needs a key.
3. Add the provider and a test using a recorded sample; verify the module filter and that another module never sees the rows.
4. Show **Needs setup** and **Unavailable** honestly; no fallback data.
5. If it carries people, confirm consent; otherwise drop the personal fields.
6. Update this file, the tracker row (note the security or governance implication) and `docs/PROGRESS.md`; add the help line if users see a new source name.

---

## Sources for the research in this file

- Ticketmaster Discovery API: <https://developer.ticketmaster.com/products-and-docs/apis/getting-started/>
- UDISE+ teacher data (AIKosh): <https://aikosh.indiaai.gov.in/home/datasets/details/bhiwani_haryana_teacher_data_udise_plus_2019_20.html>; (data.gov.in): <https://community.data.gov.in/?p=113814>
- Vacancy estimate: <https://news.careers360.com/teachers-day-2025-government-schools-3-57-lakh-teaching-vacancies-udise-plus-pab-data-uttar-pradesh-lead-education-ministry/amp>
- OpenStreetMap licence and attribution: <https://osmfoundation.org/wiki/Licence_and_Legal_FAQ>
- eBay Browse API: <https://developer.ebay.com/api-docs/buy/browse/overview.html>
- NPI Registry (NPPES) overview: <https://dev.to/avabuildsdata/how-to-search-the-npi-registry-for-healthcare-providers-without-the-terrible-nppes-website-24if>
- Mental-health professional registries in India: <https://blog.socialcops.com/?p=1874>
- Freelancer.com public API notes (third-party): <https://apify.com/automation-lab/freelancer-com-freelancer-profile-scraper>
- Freelance marketplace data and Upwork access (vendor claim): <https://www.actowizsolutions.com/freelance-marketplace-data.php>
- Eventbrite public search removal (vendor claim): <https://logiover.pages.dev/guides/eventbrite-api-alternative-public-event-search/>
- Founder datasets (Coresignal): <https://datarade.ai/data-products/coresignal-startup-data-global-150k-founder-company-re-coresignal>
- FounderDating/CoFoundersLab API status: <https://providers.apievangelist.com/providers/founderdating/>
- Hacker News hiring threads via Algolia (third-party notes): <https://apify.com/obsidian937/hacker-news-intel>

Several of these are vendor pages or third-party summaries, not the provider's own terms. Treat each as a lead to confirm, not as a licence.

---

## 13. Proposed additional gateway source (not active, 2026-10-31)

PR #438 adds a separate Node.js gateway package at apps/data-gateway and an opt-in gateway source registration per module at apps/web/src/server/jobslake/gatewaySources.ts. Existing feeds, client APIs and app results remain unchanged unless the operator explicitly sets WORKSLAKE_GATEWAY_ENABLED=1, a verified public HTTPS WORKSLAKE_GATEWAY_URL, and server-only WORKSLAKE_GATEWAY_API_KEY, then runs the existing source test and activates each module separately.

All eight module datasets have an optional gateway definition (jobs, internships, teaching, services, therapists, cofounders, events and marketplace), but **none has a new approved or live upstream provider from this PR**. The gateway stores only actual permitted material, preserves provenance, and only admits sources with recorded permission, retention and redistribution rights. Therapists/cofounders/services/marketplace additionally require consent verification. WorksLake does not scrape portals itself and its existing source restrictions remain unchanged.

Gateway endpoints are versioned separately from WorksLake Protocol v1 and present a compatibility JSON response using WorksLake's existing field mapper. The gateway runs out of band. Until production-grade persistence, queueing, rate limiting and rights review are complete this should be considered staging-ready MVP only. Details: [WORKSLAKE_EXTERNAL_DATA_GATEWAY.md](WORKSLAKE_EXTERNAL_DATA_GATEWAY.md) and [gateway README](../apps/data-gateway/README.md).

### 13.1 Gateway pilot: first source checks (2026-10-31)

Run with the gateway's own fetcher and robots check, from the sandbox. Nothing was stored from the two ineligible sources. Permission evidence is what each site says itself; it is recorded on the source (`apps/data-gateway/sources/*.json`) and is the admin's to confirm before activation.

| Candidate | Module | Robots | Permission found | Result |
|---|---|---|---|---|
| We Work Remotely RSS (`/remote-jobs.rss`) | Jobs | Allowed | Written, on its feed page: "Anyone can use the feed, all we ask is that you attribute the links back to We Work Remotely." | **Eligible.** Tested end to end on a local gateway: 99 items, 98 valid (company read from its "Company: Title" format, region as location, remote-only), searched, module-isolated (0 in Internships), plain text only. Definitions: `sources/we-work-remotely-<category>.json` (11 category feeds, WJ-549, 2026-11-05: the all-jobs feed grew past the gateway's 2 MB limit and failed TOO_LARGE; each category feed is 0.1–1.8 MB, product the largest at 1.74 MB). Was `sources/we-work-remotely.json`, **live in the gateway since 2026-10-31** (production check: registered paused → test 99 found / 98 valid → activated → collected 98; Jobs search returns them, Internships 0, plain text only). Attribution to We Work Remotely must show wherever a listing does. |
| Working Nomads API (`/api/exposed_jobs/`) | Jobs | Allowed | None found (no API page; terms bar commercial exploitation of the service) | `do_not_use` until Working Nomads confirms reuse in writing. |
| Jobspresso RSS (`/feed/?post_type=job_listing`) | Jobs | **Disallows the path** | n/a | `do_not_use`. The gateway refuses it. |

Still open from §11: Teaching, Events, Services and the other modules have no eligible source found yet; Events (Ticketmaster) needs a key, Teaching needs a school or recruitment-notice source with written permission.

### 13.2 Gateway hosting: in the app (2026-10-31)

The gateway is served from the WonderWorks app itself, in the same Vercel project and the same Supabase as WorksLake (owner, 2026-10-31: "deploy at the same location as WorksLake"). No second project and no separate host.

- **API:** `https://jobs.wonderapps.biz/v1/...` (`app/v1/[...path]/route.ts`), the same handler code as the standalone service (`apps/data-gateway/src/handler.mjs`). Its own keys and limits; description at `/v1/openapi.json`.
- **State:** `wonderjobs.gateway_state` (migration 0044), three small rows (core, listings, usage) written with a version check, so concurrent requests never overwrite each other and a search never rewrites the listings row.
- **Collection:** Vercel Cron `/api/cron/gateway-collect`, daily at 04:30 IST (the project's cron plan allows once a day). It fetches only sources an administrator tested and activated; robots and permission are checked on every fetch.
- **Off by default:** `/v1` answers 503 and the cron does nothing until `GATEWAY_ADMIN_TOKEN` and `GATEWAY_CURSOR_SECRET` are set. WorksLake reads it only when `WORKSLAKE_GATEWAY_ENABLED=1` (with `WORKSLAKE_GATEWAY_URL` and `WORKSLAKE_GATEWAY_API_KEY`), and each module's gateway source starts as a Draft.
- **Rate limit** is per instance (in memory), so on several serverless instances the effective limit is higher than the setting; a shared limiter remains a follow-up before any external consumer is given a key.

### 13.3 Production state (2026-10-31, checked from outside)

- `https://jobs.wonderapps.biz/v1/health` → 200, `storage: supabase`. No key / bad key / wrong admin token → 401.
- Secrets set in Vercel (Production, Sensitive): `GATEWAY_ADMIN_TOKEN`, `GATEWAY_CURSOR_SECRET`, `WORKSLAKE_GATEWAY_API_KEY` (key `key_b0f0dc4475f841c3a3b0e516`, all eight modules; rotate with `/v1/admin/keys/<id>/rotate`). Plain: `WORKSLAKE_GATEWAY_URL=https://jobs.wonderapps.biz`, `WORKSLAKE_GATEWAY_ENABLED=1`.
- Gateway source `src_c5853af63a0ea4f22734a0c8` (We Work Remotely, Jobs): **active**, 98 listings, collected daily at 04:30 IST.
- WorksLake: the eight gateway sources (`works_gateway_<module>`) show in Platform → WorksLake → Sources as **Draft**. Candidates see nothing from the gateway until a platform admin tests and activates one there (Jobs first). That step needs the owner's own sign-in; it cannot be done by a service.
- Attribution: WorksLake shows the gateway source's name on these listings; each one's link goes to its page on weworkremotely.com, which is what WWR asks for. A per-listing source name needs a mapping field WorksLake does not have yet.

### 13.4 Crawler and the second source sweep (2026-10-31)

**Crawler** (`apps/data-gateway/src/crawl.mjs`, `kind: "crawl"`): for sites that publish schema.org listings **and permit reuse**. Sitemap or index-page discovery, same host and path only, robots.txt rules and Crawl-delay honoured (≥ 1 s between pages), ≤ 50 pages and < 45 s per run, resumes where the last run stopped, adds to earlier finds. No eligible site needs it yet; it is ready for a site that grants permission in writing (`permission: "granted_in_writing"`).

**Sweep:** 18 candidates checked for written reuse permission and robots (owner asked to "populate the sources").

| Source | Module | Result |
|---|---|---|
| UK DfE Teaching Vacancies API | Teaching | **Eligible** (Open Government Licence v3; no fee for hiring respondents). Registered `src_25a770183ca8f0cc9d12dbcd`, tested 100/100, **active on the gateway**, 100 listings (newest page). UK schools only, and all school roles, not just teachers. WorksLake's Teaching gateway source is still Draft: activating it is the owner's call. Definition: `sources/uk-teaching-vacancies.json`. |
| Canada Job Bank open data | Jobs | Eligible (OGL-Canada) but monthly CSV and Canada-only; needs a CSV reader. Not added. |
| confs.tech conference data | Events | Eligible (MIT) but items have no organiser and no posting date; the gateway needs event fields (start/end date) first. Not added. |
| Careerjet publisher API (has India) | Jobs | Needs a free publisher key; terms to confirm on sign-up. |
| Ticketmaster Discovery | Events | Needs a free key; India coverage unconfirmed. |
| OpenStreetMap | Services/Marketplace | **Superseded 2026-11-01:** the owner allowed OpenStreetMap business listings for Services (and Therapists): businesses only, with the credit, weekly collection, no phone or email. See §6. Marketplace stays out. |
| developers.events | Events | CC-BY-NC (non-commercial): not usable. |
| Hasgeek, Meetup, Reed API, Puducherry recruitment, Etsy | various | Terms or robots forbid crawling or reproduction. |
| NCS, data.gov.in NCS, UPSC RSS, AICTE internships, Findwork, Mobilizon, AllEvents | various | No reuse statement, no usable feed, or unreachable. |

**India:** no Indian source with explicit open reuse was found for jobs, internships or teaching. Indian government sites set reuse per site; a school, college or employer that gives written permission can be added with the crawler.

### 13.5 All locations, hourly runs and the admin page (2026-10-31)

- **No location limit** (owner): sources anywhere are taken when their terms permit reuse; listings keep their own place.
- **Paged APIs** (`json_api` with `nextPath`, e.g. `links.next`): a run reads up to `maxPagesPerRun` pages a second apart, only on the source's host, and the next run carries on; finds are added to earlier runs'. UK Teaching Vacancies is re-registered this way to cover all ~66 pages (~6,500 vacancies) instead of the newest 100.
- **Hourly:** GitHub Actions (`.github/workflows/gateway-collect.yml`) calls `/api/cron/gateway-collect` every hour (Vercel's plan allows daily crons only); each source still runs on its own interval.
- **Admin page:** Platform → WorksLake → Sources → **Gateway** (`/platform/jobs-lake/gateway`): listings held per module, active sources, runs and records collected in the last 24 h, each source's status, listings, last/next run and crawl progress, the newest 100 runs (tests, collections, failures with their code), WorksLake's calls today, and **Collect now** per active source (audited).
- **Still not added:** Canada Job Bank (monthly CSV well over the 2 MB fetch limit; needs a streaming CSV reader) and confs.tech (no organiser field; needs event fields). Careerjet and Ticketmaster need free keys.

### 13.6 Events through the gateway (2026-11-01)

- **Event support:** mapping keys `attr.<name>` keep a source's own extra fields (an event's start/end date, city, country, online, call-for-papers) as stated; `organizationOptional` lets a source give no organiser rather than have one invented; `dropPastAfter: "endDate"` leaves out events that are over (not counted against quality); `extraUrls` (≤ 60, same host) make one source of a dataset split into files; `requestDelayMs` (250–5000) sets the pause between them. An event's date is never used as a posting date.
- **confs.tech** (MIT, `sources/confs-tech.json`): 52 topic files for 2026–2027. Dry run 2026-11-01: 52 read in 20 s, **157 upcoming conferences**, 100% valid (468 past and 70 cross-listed repeats dropped); 8 in India, 13 online-only. Collected daily.
- **For modules:** `server/gateway/listings.ts::gatewayListings(module, { query, places })` gives a module its active, unexpired gateway listings with their attributes and source names, in process. The Events module (its own session) decides how to show them.
- A collection pass stops starting new sources after 35 s; the rest stay due for the next pass.

### 13.7 Partner uploads (2026-11-01)

- **Who:** a partner that gave written permission (an association, a cooperative, a placement cell). Admin → Platform → WorksLake → Gateway → **Add a partner**: name, https website, module, the permission and where it's kept. People modules (Therapists, Co-founders, Services, Marketplace) also need the partner's confirmation that every person opted in.
- **The file:** CSV or JSON (array or `{ items }`), ≤2 MB, ≤5,000 rows, one template (**Download the template**): `id, title, organization, url, town, region, country, description, posted_at, organization_url`, plus any `attr_<name>` column kept as the listing's own field (e.g. `attr_starts_at` for an event). `title` and `url` (https) are required; `id` defaults to the url.
- **Upload:** **Upload list** on the partner's row in Sources. Rows are checked like any source's records; only an upload where ≥90% of rows read well replaces the partner's listings (repeats and past items aside). Otherwise nothing changes and the first five problems are shown. A partner refreshes its list by uploading again.
- **Serving:** registered paused; **Activate** after a good upload. Its listings flow into its module through the module's WorksLake gateway source like any other gateway listing. The scheduler never fetches an upload source.


### 13.7a Pages with no structured data: the page reader (2026-11-29, WJ-911)

A crawl source may set `pageMeta` for a site whose listing pages carry neither a schema.org listing nor Next.js data (a directory's profile pages, a scholarship site's pages). Each page gives one listing, read from what the page itself publishes: its title (`og:title`, else `<title>`, with `titleStrip` taking the site's suffix off), its description (`og:description`, else the meta description), its address (the canonical link), and only the labelled values and links the source names (`labels`: a field → the label printed on the page, the value being the text after it; `links`: an `attr.<name>` → a link's own words, the value being where it goes, https only). Nothing else on the page is taken, so a source never names a label for a person or a contact detail. The pages still come from a sitemap or an index page's links, under robots.txt and the crawl delay, as for any crawl. First source: Kerala Startup Mission's startup directory (Co-founders). Candidates the Scholarships session found for it: WeMakeScholars and internationalscholarships.com (sitemaps of thousands of scholarship pages).

### 13.8 Adding a reviewed source from the catalogue (2026-11-01)

The reviewed source files in `apps/data-gateway/sources/*.json` (confs.tech, OpenStreetMap Calendar, UK Teaching Vacancies, We Work Remotely) are listed on Platform → Sources → Partners & gateway → **Add from catalogue**. **Add** registers one paused (as `register.mjs` would, without handling the admin token); **Test & activate** on its row in Sources runs the gateway's test and turns it on when it passes. A module session that adds a source file also adds it to `server/gateway/catalogue.ts` (a test checks every file is listed). OpenStreetMap Calendar (osmcal.org) documents an integration API and robots allows it, but states no data licence: the owner confirms before activating.

## 14. Prospect data for WonderArk (2026-11-11, WJ-815)

WonderArk's Discovery module reads WorksLake through the gateway's `/v1/prospects/` routes, as the gateway's one outside consumer (owner, 2026-11-11). The contract and build spec are in `docs/PROSPECT_DATA_API.md`. Prospect data is kept in two datasets, `businesses` and `channels`, that no WonderWorks module can read; a prospect route never reads a module.

| Source | Dataset | Outside use | State | Notes |
|---|---|---|---|---|
| OpenStreetMap services (`osm-services-{north,west,south,east,more}.json`) | `businesses` (and Talent & Services, unchanged) | **Yes**, owner approved 2026-11-11 | **Built**; rows arrive with the next weekly collection | ODbL. Each row carries "OpenStreetMap contributors (ODbL)" and a link to its map feature. The dataset's rows also keep the business's own published phone, email and website where the map states them (`datasetMapping`); Talent & Services' rows do not. A city missing from the address is the nearest listed city to the mapped point, marked as derived. Terms pending: attribution wording in WonderArk and share-alike when merged at read time (owner decision `prospects-osm-terms`). |
| Houzz, WedMeGood | none | No | **Not bound** | Terms pending and both refuse our server. Bound to `businesses` only once the owner confirms access and that listings may be passed on (owner decision `prospects-houzz-wedmegood`). |
| OpenStreetMap therapists | none | No | **Not bound** | The owner's approval of 2026-11-11 names the services sources only. |
| An organisation's own website (WJ-818) | none (read live for `enrich` and `contacts`, never stored) | n/a | **Built** | The home page and at most one contact or about page, over HTTPS, robots.txt honoured, for schema.org Organization or LocalBusiness data, a published phone and the organisation's own mailbox. No person-named mailbox, no personal profile link. |
| WorksLake company directory and Wikidata (WJ-818) | none (read for `enrich`) | n/a | **Built** | Industry, size band and head office. Wikidata is CC0. Facts reported by job-data sources are terms pending (owner decision `prospects-directory-facts`). |
| WorksLake's own Jobs postings, as hiring signals (WJ-819) | none (read for `signals`) | n/a | **Built** | Counts and up to five matched titles per company; never a posting's text, link, salary or source. Terms pending: the postings' sources were reviewed for WonderWorks only (owner decision `prospects-hiring-signals`). |
| Google Places (live provider `google_places`, WJ-822) | none (asked live, never stored) | n/a | **Built**, "Needs setup" until `GOOGLE_PLACES_API_KEY` is on Admin → Keys; not tried against the real API (no key) | Places API (New) Text Search, reference read 2026-11-11 (developers.google.com/maps/documentation/places/web-service/text-search): `POST places.googleapis.com/v1/places:searchText`, key in `X-Goog-Api-Key`, a required field mask, 1 to 20 places a page, 60 at most. The mask asks for id, name, address, map point, website, phone, types and the Google Maps link; website and phone put the request on Google's Enterprise rate. 1 paid unit a page. **Storage:** Google's policies (…/places/web-service/policies, read 2026-11-11) exempt only the place id from caching limits and allow a map point for 30 days; so the answer lifetime is 0 and nothing is stored. **Display:** results shown without a Google map must say "Google Maps" (its logo where there is room), near the content, never hidden; each result returns that name and its Google Maps link. **Passing on:** the policies say "Don't export, extract, or scrape Google Maps Content for use outside the Services". Terms pending: whether results may be shown in WonderArk at all, and with what attribution (owner decision `prospects-live-provider-terms`). |
| YouTube (live provider `youtube`, WJ-822) | none (asked live, never stored) | n/a | **Built**, "Needs setup" until `YOUTUBE_API_KEY` is set; not tried against the real API | YouTube Data API v3, reference read 2026-11-11 (developers.google.com/youtube/v3/docs/search/list and …/channels/list): `GET search` (`part=snippet`, `type=channel`, `q`, `regionCode`, `relevanceLanguage`, up to 50 a page) finds channels, then one `GET channels` (`snippet,statistics,topicDetails`) reads each one's name, handle, country, language, topics and subscriber count (rounded to three figures by YouTube; null when hidden). Free daily quota; the reference gives searches their own, smaller daily allowance. 0 paid units. **Storage:** developer policies III.E.4 (developers.google.com/youtube/terms/developer-policies, read 2026-11-11): statistics may not be kept more than 30 days; the answer lifetime is 24 hours (720 at most). **Display:** III.F.2: the viewer must be told YouTube is the source, per result, not one line for mixed results; each result's source says "YouTube Data API" with the channel link. **Passing on:** III.G.1 forbids selling, redistributing or sublicensing the API services without YouTube's written approval; III.A asks an API client to link YouTube's Terms of Service and have a privacy policy. Terms pending on all three (owner decision `prospects-live-provider-terms`). The key is sent in the `X-Goog-Api-Key` header, never in the address. |
| Podcast Index (live provider `podcast_index`, WJ-822) | none (asked live, never stored) | n/a | **Built**, "Needs setup" until `PODCAST_INDEX_KEY` and `PODCAST_INDEX_SECRET` are set; not tried against the real API | API reference read 2026-11-11 (podcastindex-org.github.io/docs-api; the OpenAPI file in github.com/Podcastindex-org/docs-api): base `api.podcastindex.org/api/1.0`, four headers (`User-Agent`, `X-Auth-Key`, `X-Auth-Date`, `Authorization` = SHA-1 of key + secret + date), `GET /search/byterm?q=&max=` over a feed's title, author and owner, no next page. Free. A podcast's title, site, categories, language and episode count are returned; the index states **no audience size**, so `audience` is null; the author's and owner's names are not returned. 0 paid units; answers kept 24 hours. **Storage, display, passing on:** no terms-of-use page for the API was found to read (a search found only the project's own statement that the index is free for any use). Terms pending: the owner confirms them at sign-up (owner decision `prospects-live-provider-terms`). |
| data.gov.in company master data (live provider `data_gov_in`, WJ-824) | none (asked live, never stored) | n/a | **Built**, "Needs setup" until `DATA_GOV_IN_API_KEY` (free, data.gov.in account) is on Admin → Keys; not tried against the real API | The Ministry of Corporate Affairs' company master data, resource `4dbe5667-7b6b-41d7-82af-211562424d9a`: `GET api.data.gov.in/resource/<id>?api-key=&format=json&offset=&limit=&filters[<field>]=`, answering `{ records, total, count }` with CIN, CompanyName, CompanyClass, CompanyCategory, CompanyStatus, CompanyStateCode, Registered_Office_Address, CompanyRegistrationdate_date, nic_code, CompanyIndustrialClassification. **Read second-hand** on 2026-11-12: data.gov.in and api.data.gov.in still refused the build network (503, connection reset), so the resource id, fields and exact-match filter behaviour come from open-source clients that call it (github.com/StephenAbbott/opencheck `mca_india.py`, debpalash/OpenGTM `mca.go`); the earlier report of "no API" was about a different, RoC-wise resource. A search asks for `CompanyStatus=Active` and the query as the exact registered name in capitals (the register has no free-text search), or a NIC code given in `filters.industries`; a place narrows by state or registered address. No website, phone or email: the register states none. **Licence:** Government Open Data License – India (GODL), attribution "Contains Ministry of Corporate Affairs company master data". **Storage, display, passing on:** GODL allows use, adaptation and redistribution with attribution; the platform's own API terms could not be read. Terms pending: the data.gov.in API terms and attribution wording, and whether the resource is current (owner decision `prospects-data-gov-in`). Free, 0 units; answers kept 24 hours by default. |
| Apollo (live provider `apollo`, WJ-824; contacts and enrich, WJ-825) | none (asked live, never stored) | n/a | **Built**, "Needs setup" until `APOLLO_API_KEY` (paid plans) is set; not tried against the real API | References read 2026-11-12 (docs.apollo.io/reference/…), key in `x-api-key`: Organization Search `POST api/v1/mixed_companies/search` (keyword tags, locations, head-count ranges, `page`/`per_page` ≤ 100; 1 credit a page; the documented organisation fields are id, name, website, domain, phones and links: location and industry are read only when present); People API Search `POST api/v1/mixed_people/api_search` (titles and domain, no credits, no emails); People Enrichment `POST api/v1/people/match?id=` (1 credit for an email; `reveal_personal_emails=false`, so only a work email at the organisation's domain is kept); Organization Enrichment `GET api/v1/organizations/enrich?domain=` (1 credit). **Terms** (apollo.io/terms/api, read 2026-11-12): licence "solely for your internal business purposes"; "You may not sublicense, sell, or distribute (including but not limited to sharing) the APIs"; may not "integrate the APIs with your product or services, unless Apollo has authorized or approved such access or integration"; nothing on storage or caching. So **passing results to WonderArk needs Apollo's approval**: terms pending, owner decision `prospects-apollo` says to leave the key unset until then. Nothing Apollo returns is stored; a person is never cached or logged. |
| Hunter (contacts, WJ-825) | none (asked live for `contacts`, never stored) | n/a | **Built**, "Needs setup" until `HUNTER_API_KEY` is set (free plan 50 credits a month, then paid); not tried against the real API | API v2 reference read 2026-11-12 (hunter.io/api-documentation/v2), key in `X-API-KEY`: Domain Search `GET v2/domain-search?domain=&type=personal&limit=` (a search is billed only when it finds someone), Email Verifier `GET v2/email-verifier?email=` (valid → verified; accept_all, webmail → risky; invalid, disposable → invalid; unknown or still checking (202) → unverified), Account `GET v2/account` (free; the key Test). People are kept only when their address is at the organisation's domain and their position matches a role asked. **Terms** (hunter.io/terms-of-service, read 2026-11-12): the customer "will remain an independent Controller as defined under the EU General Data Protection Regulation" and must comply with data-protection law; no building "a similar or competitive service without Hunter's prior written consent"; nothing on storing results or passing them to another product. Terms pending: whether results may go to WonderArk businesses, and the lawful basis for passing named business contacts on (owner decision `prospects-contact-providers`). Nothing Hunter returns is stored, cached or logged; the usage ledger records the tenant, route, units and a count. |
| Overture Maps Places (`overture-places-in.json`, WJ-817) | `businesses` only | **Yes** | **Built**; an admin adds it on Prospect data, runs the collection, then activates it | Bulk GeoParquet on S3, read on the GitHub runner with DuckDB (`apps/data-gateway/scripts/overture-collect.py`, twice a month and on demand). Licences, read from the release itself on 2026-11-11: every India row's sources are CDLA Permissive 2.0, Apache 2.0 (Foursquare) or CC0 (AllThePlaces); a row with any other licence is dropped. Kept: named, open places in India with a phone or website, in the category allowlist (`apps/data-gateway/prospects/overture-places.json`), not a chain's branch, not named after an individual (Dr., Adv., Mr. …), at most two rows per organisation. An email is kept only when it reads as the organisation's own mailbox (info@, sales@, or named like the business); a person-named mailbox is never stored. Release 2026-10-21.0: 4.67 million places in India, 687,127 eligible, 50,000 kept across ten groups (WJ-820; the row budget, on a 500 MB free database). The link back is Overture's explorer at the place's point. Terms pending: attribution wording (owner decision `prospects-overture`). |
| Foursquare Open Source Places | none | n/a | **Refused** (2026-11-12, A5) | Licence Apache 2.0, but since the October 2025 release new files are no longer on the public S3 bucket: they come only through Foursquare's Places portal (an account and an access token, Iceberg catalogue), a gated Hugging Face dataset (`foursquare/fsq-os-places`, gated: you must share contact details and be approved) or Snowflake (foursquare.com blog "Evolving FSQ Open Source Places", read 2026-11-12; the Hugging Face API reports `gated: auto`, last modified 2026-10-15). The old public files stop at September 2025, over a year stale. Reading the current files needs an account, so the collection was not built. Overture Maps already carries Foursquare's rows where it uses them (Apache 2.0). Owner decision `prospects-foursquare`. |

### 14.1 Channels: where an offering's consumers already are (2026-11-12, WJ-823)

`kind: "channel"` returns named public outlets and gatherings. A channel record holds the outlet's public name, link, topics, language, country, and an audience size only where the source states one (with its date). It never holds a private person's profile; a podcast's author and a YouTube channel's owner are not returned. Since 2026-11-23 (owner, WJ-870) a live channel result may carry `contactEmail`: only an enquiry address the channel itself wrote in its own public text (a YouTube channel's description, the profile line of a Facebook, Instagram or LinkedIn page as the search result shows it), with `contactEmailSource` saying where. No address is looked up, guessed or read from another page; podcasts, Reddit communities and stored channel rows carry none. A solo creator's public channel is treated as an outlet (owner decision `prospects-solo-creators`).

| Source | Channel type | Outside use | State | Notes |
|---|---|---|---|---|
| YouTube, Podcast Index | `youtube_channel`, `podcast` | n/a (live) | **Built** (rows above) | Need their keys. YouTube states subscribers; Podcast Index states no audience. |
| confs.tech (`confs-tech.json`) | `event` (and Events, unchanged) | **Yes**, flipped on its own evidence | **Built**; rows arrive with its next collection | Its file quotes the MIT licence, read again at the repository on 2026-11-12 ("publish, distribute, sublicense"), which itself permits passing the data on. Each conference's name, site, dates, place, language and whether it is online; no organiser handle or call-for-papers link. Terms pending: the owner confirms outside use (owner decision `prospects-event-channels`). Its Events rows are byte-for-byte what they were. |
| Devfolio, District, HackerEarth, Hasgeek, KonfHub, Linux Foundation Events | none | No | **Not bound** | Each file says terms pending for WonderWorks' own use; nothing in them allows passing the events to another product. |
| Helsinki Linked Events | none | No | **Not bound** | CC BY 4.0 would allow it, but its file says the licence page was read second-hand and is still to be confirmed. |
| OpenStreetMap Calendar | none | No | **Not bound** | Its file says no data licence is stated. |
| Stack Exchange network sites (`stack-exchange-sites.json`) | `forum` | **Yes** (new source, made for prospect data) | **Built**, in the catalogue; an admin presses Add, Test, Activate on Prospect data | `api.stackexchange.com/2.3/sites`, documented at api.stackexchange.com/docs/sites (read 2026-11-12): returns every site in the network, needs no key, asks to be fetched rarely and cached a day or more (read weekly). Tried once on 2026-11-12 with a generic client name: it answered in the documented shape. Kept: each main site's name, link and its own one-line audience ("professional and amateur chefs"); meta sites are left out; no post and no person. It states no member count, so `audience` is null. Terms pending: the API terms of use (stackoverflow.com/legal/api-terms-of-use) could not be read from the build environment. |
| Gathering places | businesses, not channels | as each businesses source | **Built** | `filters.categoryGroup: "gathering_places"` on `kind: "business"`: schools, colleges, coaching centres (the `education` group) and gyms, clubs, community centres, coworking spaces (the `fitnesscommunity` group) from the Overture collection. |
| Reddit communities (live provider `reddit`, WJ-826) | `community` | n/a (live, never stored) | **Built**, active once `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` (already on Admin → Keys for Co-founders) are set; not tried against the real API | Official API: app-only OAuth (`POST www.reddit.com/api/v1/access_token`, client credentials) then `GET oauth.reddit.com/subreddits/search?q=&limit=&after=` (reddit.com/dev/api, read for WJ-823 on 2026-11-12; it did not answer the build network again for this change). Kept: a public, non-adult community's name, link, one-line description, language and its stated subscribers (as `members`); a user's profile space, a private or over-18 community is left out; no post, member or moderator is read. Terms pending: Reddit's Data API terms are reported (second-hand; redditinc.com refused the build network) to require a separate agreement for commercial use (owner decision `prospects-community-sources`). Free; answers kept 24 hours. |
| Hacker News search (Algolia) | none | n/a | **Considered, not a channel source** | `hn.algolia.com/api/v1/search` is keyless and answered once on 2026-11-12, but it returns posts and comments by individual users, not outlets. Hacker News itself is one forum; it is not a directory of channels. |
| Newsletter and blog directories (Substack, beehiiv, Ghost, Medium) | `newsletter`, `publication` | n/a | **Considered, none usable** | No official API or open feed that lists newsletters or publications by topic was found for any of them; each newsletter has its own feed, but a list of them would have to be scraped. Not built. |
| Lemmy communities (federated) | `community` | n/a | **Considered, not built** | Each Lemmy server has an open API with community lists and subscriber counts, but there is no single official directory: community lists are per server, each with its own terms, and the community audience in India is small. Not built this round. |
| Meetup, Discord, Slack communities | `community` | n/a | **Considered, not checked further** | Meetup's API needs OAuth and, by report, a paid plan; Discord and Slack publish no open directory API. Not read in detail this round. |
| Facebook pages and public groups, Instagram accounts, LinkedIn company pages (live providers `facebook`, `instagram`, `linkedin`, WJ-847) | `organisation`, `community`, `publication` | n/a (live, never stored) | **Built**, **Needs setup**: `BRAVE_SEARCH_API_KEY` (free plan at api-dashboard.search.brave.com) | None of the three is called: the Brave Search API is asked for the public pages a search engine indexes on that site (`site:facebook.com …`). Kept only: Facebook pages and public groups whose result states likes, followers or members; Instagram accounts stating 1,000 followers or more; LinkedIn company and showcase pages. Never a personal profile (profile.php, /people/, /in/, a result mentioning friends). Audience only as the result states it. Terms pending: Brave's Search API terms on storing results and passing them on (decision `prospects-social-search`). Not run live (no key); tested against recorded result shapes. |
| WhatsApp groups, Telegram groups | none | No | **Out of reach** | Each needs a login to read or forbids collection. None is read. |

A source bound to `channels` states what its rows are with `channelType` in its definition (`event`, `forum`); the binding adds dataset rows and leaves the module's rows untouched (`apps/data-gateway/test/channels.test.mjs`). Channel rows count toward the source's own prospect-row limit on Admin → Storage (50,000 a source), apart from its module rows.

Rules that hold for every prospect source:

- Organisations and public outlets only. A source may feed `businesses` only if it is a source of public business or company listings (`publicBusinesses` or `publicCompanies`); the gateway refuses any other.
- A registered source takes its reviewed file's outside-use flag, dataset bindings, the dataset's extra fields and its permission evidence (`reconcileSource`), audited as `source.reconciled`. Nothing else about a registered source changes.
- The usage ledger records the tenant (an opaque id), the route, counts and paid units. It never records what was searched for or found.
- A bulk delivery to a prospect dataset is refused while the database is past its storage alert level (Admin → Storage), and each source's prospect rows have their own limit there (Prospect rows per source).
- A live provider is asked only when a search names it, with 8 seconds to answer. Its key lives on Admin → Keys and is handed to the gateway per request; the gateway package holds none. What it returns is passed on with its attribution and `termsPending`, and is never written to the listings table. A refusal or a rate limit is reported as "unavailable" and never retried.
- Every WonderArk business has a monthly allowance (500 searches, 50 paid units by default) and the platform has a paid cap; all three are set on Sources → Import → Prospect data.

