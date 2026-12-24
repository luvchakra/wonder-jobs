# WonderJobs — Progress tracker


> The table, its totals and the epic lists 1 to 15 stay current: whoever finishes a listed item updates it here in the same PR (rule in `CLAUDE.md`). Since 2026-11-05 each finished change is described in its own file in `docs/changes/` (see its README), and the logs further down take no new lines.

High-level status of the whole application, epic by epic. Every story from the
requirements spec (`WonderJobs_Claude_Code_Implementation_Requirements.md`) and from
later requests is listed here, done or not. Detail per requirement (the `WJ-nnn`
rows, files, verification notes and deviations) lives in
[`IMPLEMENTATION_TRACKER.md`](./IMPLEMENTATION_TRACKER.md); this page is the summary
you read first.

**Rule:** when an item in epics 1 to 15 is finished or changes state, change its line, its
row in the table and the _Last updated_ date in the same PR. Never mark an item done before
it is verified in a browser, by a test or on the live site.

Legend: ✅ done · 🟡 in progress / partial · ⬜ backlog · ⛔ blocked on something outside the repo

_Last updated: 2026-12-24 — The 15 items still open were rechecked against the code and the live site: 7 are done (Google sign-in, custom email sender, Adzuna keys, mock interviews, Insights trends, push notifications, platform keys), 4 are partly done and 4 are not started, so 111 of 119 are done. The totals cover the original 119 items; work since then is in `docs/changes/`. Earlier: 2026-10-03 — Navigation (WJ-182): four places (Jobs, Applications, Profile, Settings), each place's pages as tabs at its top, and Settings → Job sources to choose what Wonder searches. Earlier — Jobs page (WJ-181): one search box, one row of views, three actions per job, everything else under Refine; Find opportunities folded into the jobs screen; “Find me IAM jobs” now searches for IAM. Earlier — Jobs first (WJ-180): signed in, the first screen is your ranked jobs, searched on open; when jobs can't be shown the one step that unblocks them is shown in place, and a single note fixes what weakens matches (e.g. a scheduled search for the wrong field); searches no longer prepare applications on their own and ask every source at once. Earlier — Matching (WJ-179): the candidate's field (from headline and goal, with known spellings such as IAM ↔ identity and access management) is now a first-class match signal — a posting that never names it is at most a stretch, shared generic skills can't lift it, search terms match whole words only, and 60 identity/security/governance skills joined the lexicon. Earlier — Fix (WJ-178): the Career Profile no longer shows “Unsaved changes” after you save (and leaving a field without typing no longer counts as a change), and Save now stays in view at the top while you scroll; filling the profile from a résumé keeps a second stint at the same employer in the same title (it was merged away, leaving a gap); a renamed demo profile is no longer reset on reload. Earlier — ATS check, part 1 (WJ-174): an explainable ATS readiness score for uploaded résumés (file structure + text, 23 rules, 100 points), with evidence and fixes; screens, the ATS-ready builder and job match follow (WJ-175–177). Earlier — Fix (WJ-173): PDF résumé import no longer puts “þÿ (” before bullets — ActualText spans are read as the PDF spec defines and UTF-16 text strings are decoded. Earlier — Fix (WJ-172): résumé import now counts years from the earliest role in the work history (a CV with month-name dates was read as 9 years instead of 21) and reads day-first dates, PDF-split years and bracketed asides. Earlier the same day — Security: Supabase's `rls_auto_enable()` function can no longer be executed by anon/authenticated users (WJ-171, migration 0011, applied to production; the RLS-on-new-tables trigger still works). Earlier the same day — Roles (WJ-170): add the different kinds of job you are open to, each with its own search terms, goal and résumé; choose one under "Search as" when you search or schedule; results, history and Apply say which role found a job, and Apply offers that role's résumé first. Earlier the same day — Fill the Career Profile from your résumé (WJ-169): work history, education, certifications, contact and summary proposed entry by entry from a stored or one-off résumé, never overwriting what you have; optional Read with AI, where only entries written in the résumé are shown. Earlier the same day — Your own résumé (WJ-168): Resume Studio opens on My resumes; upload the résumé you already use (PDF or Word, checked by its contents, stored encrypted), mark a base résumé, and Apply with Wonder offers it first and attaches it exactly as uploaded. Next: fill the Career Profile from it (WJ-169), then role-based searches (WJ-170). Earlier: 2026-10-02 — Payments, privacy, financial controls and security (WJ-166): Razorpay and Stripe subscriptions with signed webhooks and a hash-chained, database-enforced append-only billing ledger with daily reconciliation and read-only auditor export; GDPR/DPDP rights (versioned notice acceptance, one-click data export, self-service erasure, retention purge, published processors); security hardening (open-redirect fix, CSP and security headers, CSRF origin checks, decompression-bomb limits, HKDF key separation, Next.js 16.3.8 for a critical advisory, dependency audit in CI); landing Trust section. See `docs/COMPLIANCE.md`. Earlier: 2026-09-26 — Help guide and landing brought up to date with what shipped (WJ-165): Ask Wonder and Calendar sections in `/help`, seven new FAQs, a help-assistant fix so it returns the best-matching FAQ, three new landing feature cards, and persona claims trimmed to what the product actually does. Earlier: JobsApply ("Apply with Wonder") is built: Wonder fills employer forms in the candidate's own browser through the extended WonderJobs helper, stops for what only the candidate should answer, and never submits — the candidate submits on the employer's site and confirms (WJ-156…WJ-160, `docs/JOBS_APPLY_TEST_EXECUTION_REPORT.md`). Earlier the same day: Résumé templates are built: eight ATS-friendly templates rendered from a new structured work history in the Career Profile, with PDF and Word downloads behind a validation gate (WJ-153…WJ-155, `docs/RESUME_TEMPLATE_TEST_EXECUTION_REPORT.md`). Earlier the same day: WorksLake is built: the platform job-data layer (source registry, connectors, canonical opportunities with dedupe and provenance, health, runs, credentials, audit), Protocol v1 REST/stream/MCP APIs, the admin portal at `/platform/jobs-lake`, and WonderJobs searching through it (WJ-147…WJ-152, `docs/JOBSLAKE_ARCHITECTURE.md`). Open: migration 0007 on production, `JOBSLAKE_ADMIN_EMAILS`, and a real-account run of the candidate journeys. Before that, 2026-09-24 — the outcome-based UX program (Find → Decide → Apply → Progress) is complete, now including a real-Supabase verification pass that found and fixed WJ-146 (sign-out could lose a just-completed write); see `docs/OUTCOME_UX_FINAL_AUDIT.md`. Before that: the full UX Simplification program (Phases 1–5) is now complete; see `docs/UX_FINAL_AUDIT.md` for the closing audit and final gates. Previous entries below cover stories “AI content grounding (WJ-098)”, “Honest 'not for me' learning loop (WJ-099)”, “Platform AI on any of the three vendors (WJ-100)”, “Why Was This Filtered (WJ-101)”, “Playwright E2E infrastructure + auth.spec.ts and golden-journeys.spec.ts, actually executed (WJ-102)”, “Demo mode no longer overrides a real signed-in session (WJ-103)”, “Mobile nav drawer + parallel CI (WJ-104)”, “Screen-by-screen UX audit (WJ-105, WJ-107)”, “Persistent demo-mode banner (WJ-106)”, “Vendor error detail + Gemini default model (WJ-108, WJ-109)”, “Run outcome and next step (WJ-110)”, “Search the candidate's own role, never a canned one (WJ-111)”, “Fixed the PDF resume reader misdiagnosing normal PDFs as scans (WJ-112)”, “Fixed it again on a real ATS-builder résumé — word-per-object PDFs (WJ-113)” and “Fixed the search query a real imported CV produced — a headline label and an unrecognised seniority word both starved it of results (WJ-114)”._

## At a glance

| Epic | Done | Partial | Backlog | Status |
|---|---:|---:|---:|---|
| 1. Foundation & design system | 5 | 0 | 0 | ✅ |
| 2. Accounts & sessions | 10 | 0 | 0 | ✅ |
| 3. Onboarding & Career DNA | 4 | 0 | 0 | ✅ |
| 4. Job discovery (real sources) | 8 | 0 | 1 | ✅ |
| 5. Matching, quality & explanations | 4 | 0 | 0 | ✅ |
| 6. Run Wonder (workflow engine) | 10 | 0 | 0 | ✅ |
| 7. Applications & materials | 6 | 0 | 1 | ✅ |
| 8. Automation & scheduling | 7 | 1 | 0 | 🟡 cron cadence capped by the Vercel plan |
| 9. AI providers (BYOK + platform) | 8 | 1 | 0 | 🟡 usage across accounts not shown to the admin yet |
| 10. Persistence & sync | 4 | 0 | 0 | ✅ |
| 11. Landing & marketing site | 12 | 0 | 0 | ✅ |
| 12. Help center & support | 6 | 0 | 0 | ✅ |
| 13. Secondary product areas | 11 | 1 | 1 | 🟡 résumé coaching and two-way calendar sync open |
| 14. Quality, accessibility, performance | 10 | 0 | 1 | ✅ |
| 15. Operations & release | 6 | 1 | 0 | 🟡 timed uptime check has not started by itself yet |

## Jobs-first redesign (in progress, 2026-10-03 — `docs/JOBS_FIRST_REDESIGN.md`)

- ✅ **Readiness + jobs on open** (WJ-180): `/app` is the ranked job list, searched on open when missing, stale or for a different search; one blocker shown in place (CV, role, sources); one relevance note with one fix (stale scheduled search, generic-only skills, role without a field, no location); zero results widened once with the reason shown; searches no longer prepare applications; sources searched in parallel; Home and Jobs merged.
- ✅ **Jobs page** (WJ-181): one search box (narrows as you type; "Search every source for …" with place read from your words; mic), one view row, "Search as" role chips, three-action cards, one Refine sheet; Find folded into the jobs screen; "IAM" in capitals is the field again, not "I am".
- ✅ **Navigation** (WJ-182): four places — Jobs, Applications, Profile, Settings — each with its pages as tabs at its top; new Settings → Job sources to choose what's searched; no URL changed.
- ✅ CV-first onboarding (WJ-183)
- ✅ Five tabs + minimal pages (WJ-185)
- ✅ Four tabs by stage, listings first, designation/salary strip (WJ-186)
- ✅ Actionable notifications (WJ-187)
- ✅ Career Profile sections, CV links/summary, dropped roles offered back (WJ-188)
- ✅ Phone-width pass over every page (WJ-189)
- ✅ More real job sources: SmartRecruiters, The Muse, nine more boards (WJ-190)
- ✅ Use your own AI by pasting a key (WJ-191)
- ✅ Free / Pro / Max plans, operator-editable (WJ-192)
- ✅ Credentialed sources (Adzuna India) keep their on/off choice (WJ-193)
- ✅ Search answers what was typed: word families, relevance ranking, search every source (WJ-194)
- ✅ Location filter, city aliases, remote-elsewhere excluded (WJ-195)
- ✅ Comfortable control heights on phones, measured (WJ-196)
- ✅ Rename uploaded résumés (WJ-197)
- ✅ Applications: pipeline first, every stage, attention below (WJ-198)
- ✅ You page values in plain words (WJ-199)
- ✅ Apply with Wonder guided page: layout fixed and made useful (WJ-200, WJ-201)
- ✅ Source name on every listing (WJ-202)
- ✅ Where in the search row, editable any time (WJ-203)
- ✅ Landing page matches the current product (WJ-204)
- ✅ Automation: one page for what Wonder does and when it searches (WJ-205)
- ✅ Refine: level, company, pay listed, location, and a Search button (WJ-206)
- ✅ Try any plan without paying, for testing (WJ-207)
- ✅ Logo mark whole on the right (WJ-208)
- ✅ Full job description or a link to it (WJ-209)
- ✅ End-to-end run; specs match the current screens (WJ-210)
- ✅ Search strictly within your Career Profile (WJ-211)
- ✅ Dialogs and Ask Wonder stay above the phone keyboard (WJ-212)
- ✅ Refine kept to the essentials (WJ-213)
- ✅ "Search as" waits for Search; brand name replaces the top-bar search (WJ-214)
- ✅ Phone top bar: avatar left, brand centred (WJ-215)
- ✅ Ask Wonder search icon beside the bell (WJ-216)
- ✅ Rename template-generated résumés (WJ-217)
- ✅ Installed-app icon shows the whole butterfly (WJ-218)
- ✅ Bigger butterfly on the app icon (WJ-219)
- ✅ Adzuna jobs show the site they live on, resolved once and shared (WJ-220)
- ✅ Clearing a typed search brings your results back; a bare place searches your roles there (WJ-221)
- ✅ One search action when nothing matches; "None of your jobs are in Singapore" (WJ-222)
- ✅ "Showing N jobs for … in … from N sources" above the list (WJ-223)
- ✅ Simpler Apply with Wonder page: one open step, the rest folded (WJ-224)
- ✅ JazzHR career sites as a job source (WJ-225)
- ✅ Cloud browser: Fill for me without the extension, on phones (WJ-226)
- ✅ Faster build-to-deploy: CI caches, types checked once, one deploy per merge, nightly E2E (WJ-227)
- ✅ Find searches “Role you want”; a level alone asks for its field (WJ-228)
- ✅ Contact form emails through our own mailbox (GoDaddy SMTP), Resend removed (WJ-229)
- ✅ Plain-words message when an email link opens in another browser (WJ-230)
- ✅ Footer links checked; landing, help, terms and trust copy match the product today (WJ-231)
- ✅ Daily cron runs the morning's search that morning, not a day late (WJ-232)
- ✅ Apply page sees a helper that answers late; helper Fill works on any form tab; push errors in plain words (WJ-233)
- ✅ Search box applies words only when Search is pressed (WJ-234)
- ✅ Jobs page says the role it searches for, with one-tap Change; "Search based on Career Profile" button (WJ-235)
- ✅ Helper Fill on a redirected employer page offers your Apply with Wonder application (WJ-236)
- ✅ Save the job from the Apply with Wonder page (WJ-237)
- ✅ Sign-up asks for the role you want instead of copying the CV headline (WJ-238)
- ✅ Helper fills page after page to the submit page, learns your answers; salary and status in Career Profile (WJ-239)
- ✅ AI understands form questions the rules miss, filling from your own saved answers (WJ-240)
- ✅ Ask Wonder understands requests its patterns miss, via AI (WJ-241)
- ✅ AI rescoring of top matches and AI-widened empty searches (WJ-242)
- ✅ AI warning signs in job quality and AI findings in the ATS report (WJ-243)
- ✅ Wonder learns progressively from saves, applications, rejections and searches (WJ-244)
- ✅ WorksLake Insights: source KPIs and suggestions from rules and AI (WJ-245)
- ✅ Activity digest email: heads up, CTA, waiting on you, wins, fixes and AI suggestions (WJ-246)
- ✅ Dashboard: KPIs, heads up, actions required, charts and suggestions, from the avatar menu (WJ-247)
- ✅ Optional final submission: Submit applications setting + per-application/per-job Submit for me (WJ-249)
- ✅ Visual activity email; Dashboard strong-match count matches the Jobs list (WJ-250)
- ✅ Admin link in the avatar menu, admins only (WJ-251)
- ✅ Searching animation: the W mark becomes a collar and tie (WJ-252)
- ✅ WorksLake search cache: similar searches reuse each source's recent answer (WJ-253)
- ✅ Smart search: broader phrasings at once (AI-picked from the profile); search terms on WorksLake Runs (WJ-254)
- ✅ Billing admin: plans & features, live prices with "Change price", Stripe promo codes and automatic discounts, WorksLake API pricing, audited history (WJ-258)
- ✅ Fix: scheduled searches run the next morning even after an evening run (WJ-259)
- ✅ Fix: helper no longer flickers or re-fills while filling (WJ-260)
- ✅ Helper understands education, address and work-history questions and fills them from the Career Profile (WJ-261)
- ✅ TheirStack job source: tops up thin searches within a monthly credit budget (WJ-262) — needs THEIRSTACK_API_KEY
- ✅ TheirStack: several API keys used in turn; a spent or rejected key is set aside for the month (WJ-263) — THEIRSTACK_API_KEYS
- ✅ Fix: TheirStack tops up when free results don't match the search, and always shows why it was or wasn't asked (WJ-264)
- ✅ A search in progress shows as a prominent banner with live count and progress sweep (WJ-265)
- ✅ Fix: roles below the searched level are never "strong"; strong matches are no longer saved unless the candidate turns auto-save on (WJ-266)
- ✅ Fix: Credentials shows TheirStack's deployment keys as set, with how many (WJ-267)
- ✅ Helper fills fully from the Career Profile and CV on pages not started from WonderJobs (WJ-268)
- ✅ Helper handles separate phone country codes and retries a value in another format when the form rejects it (WJ-269)
- ✅ Answers typed on a form are saved to the Career Profile on the candidate's Save and filled next time (WJ-270)
- ✅ Fix: the Automation link on the apply page opens Automation (WJ-271)
- ✅ Two automation choices; how you apply is set once in Automation, not per job (WJ-272)
- ✅ Résumé and cover-letter drafts ask first by default (WJ-273)
- ✅ Sensitive questions (EEO, work authorization, declarations, ID numbers) answered only when you turn each group on and confirm your answers (WJ-274)
- ✅ Extension page up to date with its version; Chrome Web Store package and publish workflow ready (WJ-283)
- ✅ Running searches shown inline on their row and app-wide in the top bar (WJ-284)
- ✅ Apply with Wonder stops waiting for a form after 90 s and shows what to do next (WJ-285)
- ✅ Menus without overlap: You, the avatar menu and Pipeline each hold their own things (WJ-281)
- ✅ Notifications as things happen — searches, applications, drafts, closed jobs — each with its next step (WJ-282)
- ✅ Cloud browser ready to deploy on Fly.io in one command, so autofill can work on phones (WJ-286)
- ✅ On a phone, Ready to apply and Start come first when Wonder fills the form (WJ-287)
- ✅ The apply review card is just "Did you submit the application?" (WJ-288)
- ✅ The cloud browser says when it couldn't connect instead of spinning forever (WJ-289)
- ✅ Find: "Looking for" and Change on one row (WJ-290)
- ✅ No repeat search when typed words are cleared; repeat searches fetch only what's new from TheirStack and Adzuna (WJ-291)
- ✅ Landing: the real search → apply flow with screenshots, current features, pricing, and an API reference page (WJ-295)
- ✅ Plans & features: add your own feature lines to each plan's pricing (WJ-296)
- ✅ Apply with Wonder lands on Start application (WJ-293)
- ✅ "API keys" in the avatar menu opens Account → WorksLake API (WJ-292)
- ✅ On a phone, Start application opens the employer's page in the cloud browser instead of a new tab (WJ-297)
- ✅ Calendar subscribe in one click for Google, Apple and Outlook (WJ-277)
- ✅ Insights counts open what they count; Learning adds a skill to your profile in one click (WJ-278)
- ✅ Ask Wonder opens on what needs you now (WJ-279)
- ✅ Company logos on jobs and applications, cached in a WorksLake company directory (WJ-280)
- ✅ Application cards keep their job (found again when it left the results), show location, pay and progress, and reopen Apply with Wonder (WJ-275)
- ✅ Scheduled searches: one-tap ready-made searches that run on their own, changed in place (WJ-276)
- ✅ Helper fills forms that carry a verification checkbox; you solve it and press Submit (WJ-257)
- ✅ Partner portals (LinkedIn, Indeed, Naukri, foundit, TimesJobs) configurable in the admin portal once a partnership hands over an endpoint and credentials; activation needs a passing test and a confirmed agreement (WJ-256)
- ✅ WorksLake API for developers: API keys (REST + MCP), free monthly searches, then Stripe pay-as-you-go per search (WJ-255)
- ✅ Help guide and assistant brought up to the product as it is: Finding jobs, plans, activity email, AI use, Apply with Wonder page by page, and a "When something goes wrong" section (WJ-248)

## Payments, privacy, financial controls & security (built, 2026-10-02 — WJ-166)

- ✅ **Razorpay + Stripe billing**: hosted checkout only (SAQ A), prices read from the provider, `needs_setup` / `unavailable` states, HMAC-verified webhooks (Stripe replay window), event-id idempotency, tenant-mismatch refusal, Stripe portal / Razorpay cancel-at-cycle-end (audited); plan decided server-side only
- ✅ **Financial controls (SOX-style)**: `billing_ledger` hash chain computed in Postgres under a lock, UPDATE/DELETE/TRUNCATE refused by trigger, daily reconciliation in the cron, read-only `BILLING_AUDITOR_TOKEN` verify + CSV export, 8-year retention surviving erasure
- ✅ **GDPR / DPDP**: versioned notice + 18+ acceptance recorded in append-only `consent_records`; Download my data (JSON); Delete account (typed confirmation, refuses while billing, deletes auth user + cascade); hashed `privacy_requests`; 24-month contact-message purge; privacy notice rewritten (bases, processors, transfers, retention, rights, grievance, breach); cookies page corrected
- ✅ **Security**: `?next=` open redirect (incl. `/\evil.com`) closed everywhere; CSP/HSTS/XFO/nosniff/Referrer/Permissions/COOP headers; CSRF origin check for API mutations; inflate limits on résumé parsing; bounded rate limiter; generic error bodies; HKDF-derived encryption key (`v2:`); `next` 16.3.8 (critical `next/og` RCE advisory); CI `npm audit` + least-privilege token + Dependabot; `/.well-known/security.txt`
- ✅ **Landing**: Trust & compliance section (payments, GDPR/DPDP, SOX-style controls, security) with an explicit "not SOX-audited" note; nav and footer links; security page rewritten
- ⬜ Decide what Pro unlocks and gate it with `hasPro()` — today Pro unlocks nothing extra (stated in the roadmap)
- ⬜ Apply migration 0008 in production and set the billing / grievance env vars; run `npm run e2e` against a real account for the notice gate and erasure
- ⬜ Known gaps listed in `docs/COMPLIANCE.md` §5 (JS-readable session cookie, `'unsafe-inline'` scripts, per-instance rate limits, calendar-link rotation, SHA-pinned Actions)

## JobsApply — Apply with Wonder (complete, 2026-09-25)

- ✅ **Domain + sessions** (WJ-156): state machine, classifier, mapper, destination protection, readiness and duplicates; server-owned sessions with tenant checks and session-scoped revocable helper tokens; `fill_application` capability through `resolveCapability`.
- ✅ **Web** (WJ-157): Apply with Wonder preflight, live session and Needs-you queue, grounded AI drafts, guided mode and pack export, candidate confirmation into Applications, dashboard, remembered answers.
- ✅ **Browser helper** (WJ-158): the existing extension, extended — structure-only reading, gated fill, Stop, domain/CAPTCHA/MFA/sign-in/payment handling, submission evidence; structurally unable to submit.
- ✅ **Admin** (WJ-159): `/platform/jobs-apply` adapters, domain policies, counts-only outcomes.
- ✅ **Tests** (WJ-160): 75 unit/API + 20 Playwright with the real helper on mock portals.
- ⬜ Backlog: Chrome Web Store listing and Chrome side panel; authorized application APIs where a provider grants them; confirmation-email evidence; live-portal adapter monitoring. Auto-submit is deliberately not planned (CLAUDE.md).

## Résumé templates (complete, 2026-09-25)

- ✅ **Career history** (WJ-153): roles, education, certifications, projects, publications and contact details in the Career Profile, each with provenance.
- ✅ **Document, templates, layout, renderers** (WJ-153): ResumeDocument from the profile only; eight versioned templates; deterministic pagination; SVG preview = PDF; DOCX.
- ✅ **Résumé Studio** (WJ-154): gallery, recommendation, preview, generation with validation gate, PDF/DOCX, My resumes, job-specific version from the Application Pack.
- ✅ **Tests** (WJ-155): 304 unit + 30 Playwright + 9 visual baselines.
- ✅ **Rendering QA pass** (WJ-164): all 8 templates × 8 profiles rendered to PDF and DOCX, then read back, rasterized and reviewed. 14 defects fixed, including an emoji printed as "?", doubled bullets, near-empty last pages, Career Shift repeating its achievements, squeezed titles and DOCX spacing. Now: 64/64 clean PDFs, DOCX paginates like the PDF in 64/64, preview matches the PDF to the pixel; 11 regression tests.
- ✅ **Your own résumé** (WJ-168, 2026-10-03): My resumes is the first tab; upload a PDF/Word résumé (≤ 3 MB, ≤ 5 files; checked by bytes, AES-256-GCM per account), set any file or generated résumé as base; Apply with Wonder offers the base first and attaches an uploaded file by reference. Migration 0010.
- ✅ **Fill Career Profile from your résumé** (WJ-169, 2026-10-03): work history, education, certifications, contact and summary from a stored file (Resume Studio → Fill Career Profile) or a one-off file; deterministic rules plus optional Read with AI, grounded in the résumé text and gated by Change Career Profile; every entry ticked, nothing overwritten.
- ✅ **Roles** (WJ-170, 2026-10-03): up to six roles, each with its own search terms, goal and résumé; "Search as" on Find and scheduled searches; runs and found jobs record the role; Apply offers the role's résumé first. Matching still uses the whole Career Profile.
- 🟡 **ATS check** (approved 2026-10-03: one overall score, job match included, AI-assisted builder, free):
  - ✅ Checker, file signals and report API (WJ-174)
  - ⬜ Score badges, report page, Apply hint (WJ-175)
  - ⬜ ATS-ready builder with round-trip proof (WJ-176)
  - ⬜ Job match score (WJ-177)
- ⬜ Backlog: two-column layouts, Letter page size preference.

## WorksLake — platform job acquisition (built, 2026-09-25; production rollout pending)

- ✅ **Protocol v1 domain** (WJ-147): canonical opportunity, dedupe with per-field provenance, SSRF policy, source detection, response mapping, search planner (Fast / Balanced / Maximum coverage), run-derived health and alerts.
- ✅ **Server core** (WJ-148): built-in sources wrap today's fetchers (job ids unchanged); ATS boards, JSON APIs, feeds, structured pages, MCP tools; failure isolation; warm pool; encrypted credentials; audit. Partnership portals listed as Do not use; no scraping.
- ✅ **APIs** (WJ-149): REST v1 + NDJSON stream + MCP (off by default) on one implementation; admin API with allowlist that fails closed.
- ✅ **WonderJobs integration** (WJ-150): streamed search with per-source evidence and breadth, WorksLake dedupe, visible fallback, scheduled runs, "Where this job was found" on job detail, contribution telemetry.
- ✅ **Admin portal** (WJ-151): 13 sections, real metrics only, mobile cards, confirmed destructive actions.
- 🟡 **Verification** (WJ-152): unit + API tests green; 23/23 runnable Playwright journeys pass on a production build; the six signed-in candidate journeys (×2 projects) are written but BLOCKED until a run with a disposable Supabase account is approved.
- ⛔ **Rollout**: apply migration `0007_jobslake.sql` to production and set `JOBSLAKE_ADMIN_EMAILS` (until then WorksLake keeps its history in memory and says so).

## Outcome-based UX — Find → Decide → Apply → Progress (complete, 2026-09-24)

- ✅ **Baseline, capability map, architecture** (WJ-138). `docs/OUTCOME_UX_BASELINE.md`, `OUTCOME_UX_CAPABILITY_MAP.md`, `OUTCOME_UX_ARCHITECTURE.md`.
- ✅ **Find** (WJ-139). One natural-language box, prefilled from the candidate's own goal; shows what it read and where from before running; plain-language progress that only ticks real finished work; "Your search is ready" with real fit counts and "new since last search"; "Wonder needs your input", pause/stop/"Search again"/"Recheck these opportunities"; everything technical under "See how Wonder worked". Scheduling is "How often should Wonder look?"; levels are Help me / Work with me / Work independently / Keep watch.
- ✅ **Decide** (WJ-140). Cards say why Wonder surfaced a job, what to consider, and the next step — only from computed reasons and signals; compare 2–4 jobs without a winner; hidden jobs say why, with Show it anyway / Change preference.
- ✅ **Home progress** (WJ-141). "Your progress" from real applications; "Wonder is working · Next search …" only with a real schedule.
- ✅ **Apply** (WJ-142). Application Pack opens with "Application ready" built from materials that actually exist and who wrote them; honest drafting status replaces staged fake steps; "The final action is yours."
- ✅ **Ask Wonder outcome intents** (WJ-143). Find, search again, change preferences, explain a job, explain a filtering decision, prepare the strongest, today's priorities, application progress. 🟡 One spec example ("Show only roles where I match the seniority") not built — no seniority filter exists to route to.
- ✅ **Real Supabase verification** (WJ-146). Once credentials were available, ran the full account-dependent block of `auth.spec.ts` against the real project — disposable, pre-confirmed accounts via the admin API, deleted afterward, no real email sent, no real tenant data touched. 13/13 runnable tests pass. Caught and fixed a real bug this way: `signOutEverywhere()` wiped local storage and revoked the session before a still-debounced write (e.g. `completeOnboarding()`) reached the server, so it could be lost — exactly the class of regression no demo-mode journey exercises, since none of them sign out. `flushRemote()` is now awaited before sign-out in both places that call it.
- ✅ **Career Profile trust** (WJ-144). Résumé import shows conflicts side by side and never overwrites a confirmed value unticked; "Career Profile" in all visible copy.
- ✅ **Verification** (WJ-145). 30 outcome journeys + 18 golden journeys: 96/96 on a production build across chromium + Mobile Chrome; 408 unit tests; axe clean at serious+ with every outcome screen audited. ⛔ Firefox/WebKit still blocked in this sandbox (no browsers). Real-account auth E2E is no longer blocked — see WJ-146 below.

## UX Simplification — Phase 2: Core Candidate Experience (complete, 2026-09-23)

- ✅ **2.1 Home/Today redesign.** Home now answers "what deserves my attention today?" instead of showing a feature-dump dashboard: Opportunities (real strong/worth-considering jobs not yet acted on), Applications (real follow-ups due, interviews soon, ready-for-review, employer responses), Career (real profile gaps — missing goal/skills, an unreviewed learned signal), and Wonder activity (the active run, or the most recent finished run's own real summary line — never an invented count). Sections only render when they have content; the empty state only claims Wonder "is monitoring" when a schedule is actually enabled. Shared between desktop and mobile via one pure, unit-tested function (`domain/career/attention.ts`) so the two views can never disagree.
- ✅ **2.2 Goal-oriented onboarding.** Step 0 now opens with "What would you like Wonder to help you with?" (5 real options) instead of generic feature bullets; the choice is required and decides where onboarding sends the candidate next (when nothing more specific was already requested via `?next=`) — never an assumed default. No LinkedIn step: see the scope note above.
- ✅ **2.3 Find Jobs.** Jobs list now has 3 primary views — For You / All Jobs / Saved — implemented as presets over the existing filter state so they can never disagree with the "Why Was This Filtered" breakdown; advanced filters (fit override, freshness, salary, sources) live behind a renamed "Refine" panel. Fixed two real gaps the Phase 1 audit flagged along the way: job cards only had Save, not "not for me" (added a one-click icon, reusing the existing reject/undo/toast pattern), and match scores showed as a bare "96% match" instead of the evidence-based fit label (now shows "Strong Opportunity" etc., with the percentage on hover and on the "Why it's a match" tab).
- ✅ **2.4 Application Pack.** `app/app/applications/[id]/prepare` is now titled "Application Pack" and gives each application one coherent workspace: resume/cover letter/answers tabs (unchanged, already unified), a real fit summary, a "missing candidate information" card (shared with the browser extension so the two can't disagree), and a "Review Application" shortcut. The terminal action is renamed "Continue to Employer" and now actually performs the hand-off (opens the employer's real application URL in a new tab) with honest copy about what did and didn't happen — replacing a more passive, less accurate "Mark ready for submission" label.
- ✅ **2.5 Applications timeline-first view.** `/app/applications` now defaults to a Timeline: a "Needs attention" section (the same real computation Home uses — due follow-ups, interviews soon, ready-for-review, employer responses) above a 4-column real pipeline (Preparing/Applied/Interview/Outcome). The previous tab/list view is kept, one toggle away, for anyone who wants the flat CRM-style list. No fabricated "recruiter contacted" stage — a real recruiter-response event shows as a badge on an Applied card instead.
- ✅ **2.6 Career Profile unification.** `/app/career-dna` is now organized into Career direction, Experience, Skills, Preferences, Strengths & growth areas, Resume, Sources, and Needs confirmation — one page, spec's vocabulary. "Experience" and "Sources" both carry an honest disclosure of their real limits (no field-by-field employment history; per-field provenance isn't tracked) rather than implying more than the data supports. No LinkedIn import UI was added — none exists to build against (see the scope note above) — but the page now says so explicitly under Sources instead of staying silent about it.
- ✅ **2.7 Acceptance.** Full regression pass on the combined state: `npm run check` green (lint, typecheck, 307 unit tests, production build of all 59 routes), the demo-mode Playwright suite (`e2e/golden-journeys.spec.ts`, 10 tests) green — one test was updated (not silenced) because it encoded the *old* Applications default the redesign deliberately replaced; a fresh, non-demo onboarding run was driven end-to-end and its values confirmed to persist into the real Career DNA store with the chosen goal routing correctly; responsive checks at tablet width (768px) showed clean reflow with no overflow. A first-time candidate can now: understand the product from the landing page, build a Career Profile through goal-oriented onboarding, find relevant jobs with an evidence-based fit label instead of a bare score, see why each job is shown (and why others are filtered), prepare an Application Pack and hand off to the employer, and track every application on a real, prioritized timeline.
- **Scope note:** the Phase 2 spec assumes "supported LinkedIn data" feeding onboarding and the Career Profile. Phase 1's audit confirmed LinkedIn has no public API and no integration exists anywhere in the codebase — this is deliberate and disclosed (see `docs/UX_BASELINE_AUDIT.md` §7), not a gap. Career Profile unification proceeds with Resume import + manual entry only; the LinkedIn UI slots (Current/Suggested/Why/Evidence) are omitted rather than faked, per the project's real-data-only rule and this spec's own "never fabricate candidate facts" instruction.

## UX Simplification — Phases 3–5: Wonder/Automation, Mobile/Migration, Final QA (complete, 2026-09-24)

- ✅ **4.1 Primary nav restructure.** The app now has exactly 5 primary destinations everywhere — Home, Jobs, Applications, Career, Wonder — on desktop sidebar, tablet collapsed rail, and the mobile bottom bar (which now shows all 5 directly, no "More" 6th tab). Automation (Scheduled Runs, Automation Settings) is grouped under "Wonder"; Insights, Resume Studio, Interview Prep and Learning are grouped under "Career". Calendar has no nav slot at all (by design, per the Phase 1 IA decision) but stays reachable from Home's "Upcoming" and the command palette. No routes changed, so no redirects were needed — this was purely a navigation/grouping change, not a URL change.
- ✅ **3.2 Automation-level relabeling.** The 4 automation levels now answer "How much should Wonder do for you?" in plain language — Assist me / Work with me / Work independently / Keep working — instead of internal jargon (Assist/Guided/Autonomous/Continuous), with each description stating exactly what changes at that level and reaffirming Wonder never submits to an employer, messages a recruiter, or sends email on its own. Underlying level ids and `resolveCapability`'s gating logic are unchanged, so no persisted candidate state moves.
- ✅ **3.1/3.3 Ask Wonder real natural-language interface + natural-language scheduling.** "Ask Wonder anything…" no longer just fuzzy-matches page names — it's a deterministic pattern-based intent router (not a chatbot: no model call, no free-text reply, no hidden reasoning) that recognizes a fixed set of real questions and resolves each against the candidate's own live data: "what applications need my attention" (real count, reusing the same computation Home/Applications already show), "what skills am I missing" (a real gap between the candidate's Career DNA and the skills their own strong/worth-considering matches ask for — never a canned list), "improve my linkedin headline" (an honest LinkedIn-not-connected redirect to Career Profile, not a fabricated feature), "why isn't the Stripe job showing" (names the specific active filter hiding it, or says honestly it isn't in the catalog at all), and "search for backend engineer roles weekly" (natural-language scheduling: picks the closest real schedule template by the frequency word used and hands the candidate's own search text into the New Scheduled Run form as an editable starting value — nothing is created until the candidate reviews and confirms it themselves). Anything that doesn't match a specific pattern still falls back to a plain job search, exactly as before.
- ✅ **3.6 Remaining misleading-action-copy fixes.** Fixed the two highest-priority drift cases the Phase 1 audit found plus one more discovered while fixing them: the apply-stage confirmation modal (`ActionApprovalList`) no longer claims to "submit" — it says "Continue to the employer's site?" and reuses the hand-off action's own accurate label; the follow-up/thank-you email confirmation (`FollowUpAction`) no longer claims Wonder sends or delivers anything — it's now an explicit hand-off (draft → copy → send yourself → mark as sent), with a new Copy button and disclosure text explaining Wonder has no recruiter/employer email address to send to; and `CAPABILITY_META`'s descriptions for the three external-effect capabilities (`send_recruiter_message`, `submit_application`, `send_email`) no longer overclaim. Also fixed two smaller bugs surfaced along the way: the apply stage's workflow-timeline line always showed "0 submitted" (read the wrong counts key) and scheduled-run notifications linked to a nonexistent singular `/app/run/{id}` route.
- ✅ **4.2 Visual state matrix audit.** All 13 required states (loading/empty/success/warning/error/disabled/waiting-for-user/running/paused/stopped/completed/completed-with-warnings/failed) audited against the real implementation and written up in `docs/UX_VISUAL_STATE_MATRIX.md`. Confirmed one shared state machine drives run and stage status alike with a human label and a distinct icon per state (never color alone), and no raw enum value ever reaches a screen. One real gap fixed: `Toast` had no `warning` tone, so a genuine warn-before-proceeding message in the schedule builder was shown as neutral "info" — added the tone and moved that one call site to it.
- ✅ **4.3/4.4 Migration guardrails + capability preservation.** Verified every pre-redesign route still exists (checked against the build's own route table — nothing moved, so no redirects were needed) and cross-checked every row of `docs/UX_CAPABILITY_MAP.md` against the current code. Two previously undetected real defects fixed along the way: the job detail Company tab's "Startup" fallback for an unrecognized company (a real-data-only violation the original audit flagged as High, now says "Company size not listed"), and "Show me anyway" not disclosing that it never un-hides a job marked "not for me" (now says so explicitly). Also fixed a demo-seed string implying a "LinkedIn" job source that doesn't exist. Full breakdown, including the handful of pre-existing gaps outside this session's scope that are documented rather than silently dropped, in `docs/UX_MIGRATION_VERIFICATION.md`.
- ✅ **Mobile responsive verification.** Checked 12 primary screens plus the Ask Wonder and FollowUpAction modals at a real 390×844 viewport for horizontal overflow (none found), confirmed the bottom nav and drawer never drift from each other, and drove the full Application Pack flow on mobile end-to-end. One real defect found and fixed: Run Wonder's "Continue" button used `position: sticky` inside the scrolling card column and could paint over the AI Provider/Search Details cards near the bottom of a mobile-height viewport — verified with real scroll-position screenshots, fixed by making it a genuinely fixed bottom bar with reserved padding beneath it, desktop unaffected. Full writeup in `docs/UX_MOBILE_VERIFICATION.md`.
- ✅ **Phase 5 golden journeys.** Added 8 new E2E tests (GJ-011..GJ-018) closing the gap between the pre-existing suite's coverage and all 11 required journey categories (new candidate, find job, search, application, tracking, Ask Wonder, automation, intervention, advanced mode, mobile, trust). 36/36 pass across chromium + Mobile Chrome. Full mapping, browser-matrix status (firefox/webkit/Mobile Safari BLOCKED — not vendored in this sandbox) and a pre-existing, out-of-scope `auth.spec.ts` environment gap are documented in `docs/TEST_EXECUTION_REPORT.md`.
- ✅ **Phase 5 final audit.** `docs/UX_FINAL_AUDIT.md` closes out the whole program against its own questions (simplicity, discoverability, capability preservation, agent experience, trust, automation, power users, Career Profile, Jobs, Applications, mobile) and an explicit final-gates checklist. Every gate this sandbox can verify passes (build/typecheck/lint/338 unit tests/36 Playwright tests/no P0-P1 defects/capabilities reachable/no fabricated facts/no false external-action claims/candidate approval controls intact/accessibility & responsive & mobile). Three residual items are disclosed rather than hidden: the full firefox/webkit/Mobile Safari matrix and `npm run a11y` aren't runnable in this sandbox (no vendored browsers beyond Chromium; a11y needs real Supabase + time), and the signed-out job-teaser redirect was verified by code inspection rather than a live click-through (no Supabase configured here).

**UX Simplification program: complete.** All 5 phases shipped, verified (`npm run check` green throughout, 338 unit tests, 36 Playwright E2E tests across chromium + Mobile Chrome), and documented across `docs/UX_BASELINE_AUDIT.md`, `UX_CAPABILITY_MAP.md`, `UX_SIMPLIFICATION_DECISIONS.md`, `UX_VISUAL_STATE_MATRIX.md`, `UX_MIGRATION_VERIFICATION.md`, `UX_MOBILE_VERIFICATION.md`, `TEST_EXECUTION_REPORT.md` and `UX_FINAL_AUDIT.md`.

## UX Simplification — Phase 1 baseline audit (2026-09-23)

- ✅ **Step 1 (baseline audit + capability map) complete.** `docs/UX_BASELINE_AUDIT.md` inventories all 25 requested capability areas against the actual `main` branch (verified in code, not inferred from this tracker or the spec); `docs/UX_CAPABILITY_MAP.md` gives every capability a Keep/Relocate/Replace disposition against a new 5-item primary nav (Home/Find Jobs/Applications/Career/Wonder); `docs/UX_SIMPLIFICATION_DECISIONS.md` documents the target experience architecture, progressive-disclosure mapping, and the decisions needed to reconcile audit findings with it. Screen migration (Step 2) has not started.
- The audit surfaced several **real defects independent of the redesign**, most notably: misleading confirmation-modal copy claiming the `apply` stage "submits your application" when it structurally never does (pure hand-off — confirmed safe, just mis-described); a mocked follow-up-email "send" whose confirmation copy claims real delivery; the job-detail Company tab fabricating "Startup" for real companies not in the demo catalog (a real-data-only rule violation); and the signed-out job-teaser flow (previously logged as done, WJ-115/116) being fully built and tested but structurally unreachable from a real shared link. Full list in the baseline audit's "Consolidated list of verified defects" section.
- These are tracked for follow-up, not yet fixed — see the open questions at the end of `docs/UX_SIMPLIFICATION_DECISIONS.md` for sequencing.

## 1. Foundation & design system (spec §2–4)

- ✅ Monorepo (`apps/web`), Next.js 16 App Router, TypeScript, Tailwind v4 tokens — WJ-001..003
- ✅ Motion utilities: reduced-motion, low-power hint, ScrollReveal, keyframes — WJ-004
- ✅ Desktop sidebar, top bar, mobile bottom nav, command field — WJ-005, WJ-006
- ✅ Shared states (loading / empty / error), toasts — WJ-057, WJ-058
- ✅ Official logo rolled out across the app in light and dark ink, with generated favicon/PWA icons — WJ-092

## 2. Accounts & sessions (spec §5, later requests)

- ✅ Sign-up / sign-in with email + password or magic link (Supabase Auth, PKCE) — WJ-063
- ✅ Cookie sessions verified server-side; proxy guards `/app/*` and `/onboarding`; API routes 401 without a session
- ✅ Per-user state namespaces; sign-out revokes, clears and forgets local copies
- 🗑 Demo mode under the avatar menu (`/demo`, `/demo/exit`) — removed entirely (WJ-411)
- 🗑 A persistent demo-mode banner with "Exit demo & sign in" — WJ-106, removed with the demo (WJ-411)
- ✅ A real session always wins over a leftover demo cookie — fixed a real bug where trying the demo before signing in kept showing seeded demo data under a real account, since demo mode was checked before the signed-in session and sign-in never cleared it — WJ-103
- ✅ Forgot password → emailed recovery link → `/reset-password` → signed in (25-check Playwright run, incl. single-use token, expired link, mismatch, old-password rejection) — WJ-079
- ✅ Password reveal toggle on sign-in, sign-up and reset — WJ-080
- ✅ "Continue with Google" on sign-in and sign-up (OAuth via Supabase, friendly message until the provider is enabled) — WJ-081
- ✅ Friendly auth errors (unconfirmed email, wrong password, rate limits, mailer refusals)
- ✅ Google sign-in is switched on for the live site and members have signed in with it (checked 2026-12-24)
- ✅ Custom SMTP: sign-in emails go out through our own mail provider (checked 2026-12-24)

## 3. Onboarding & Career DNA (spec §5.1, §6)

- ✅ 4-step onboarding writing real Career DNA (goal, level, years, skills, industries, locations, "about you")
- ✅ Career DNA page with editing; matches re-scored on every change
- ✅ New accounts start empty (no invented history); onboarding gated in the app shell
- ✅ Import Career DNA from a resume: PDF / Word / pasted text, every suggestion shown with the words it came from, applied only when the candidate ticks it; the file is never stored — WJ-095
- ✅ Fixed the PDF reader wrongly rejecting normal, text-based resumes as scans: a stream-scanning bug lost every stream after the first (so an embedded font's ToUnicode data was never found), and glyph-code text from a subsetted font wasn't decoded to real characters at all — both fixed and verified against real Chromium-generated PDFs — WJ-112
- ✅ Fixed the same error recurring on a real ATS-builder résumé: that generator draws every word as its own text object and signals a new line only via the page's coordinate transform, not the vertical move the reader assumed every generator used — now handles both conventions and correctly fills name, headline, experience, level, skills and industries from the user's own CV — WJ-113
- ✅ Fixed a run on that same imported CV failing "No jobs matched your search" for any query: the auto-derived search read a headline's own meta-label ("Target: Senior Director…") as a literal search term, and treated "SVP" as a required title word instead of a seniority level — both fixed, verified with real live-source calls returning real postings instead of zero — WJ-114

## 4. Job discovery — real sources (spec §8–9, "don't show dummy data")

- ✅ Server-side source adapters: Greenhouse / Lever / Ashby company boards, Jobicy, Remote OK, Himalayas, Arbeitnow, Remotive, Adzuna India (keys) — `server/jobs/providers.ts`
- ✅ `/api/jobs/search` + `/api/jobs/sources` with per-source evidence ("Needs setup" for credentialed sources)
- ✅ Deterministic normalizer (skills, seniority, industry, work mode, salary) with unit tests
- ✅ De-duplication across sources; catalog persisted per account (top 300 + saved)
- ✅ Jobs list with debounced search, filters, sort, paging — WJ-025..027
- ✅ Save / not-for-me, reflected everywhere — WJ-030
- ✅ Free-text job search from the global command field
- ✅ Shared job links (`/app/jobs/<id>`) work signed-out: `/sign-in`/`/sign-up` show that specific job's full real detail (re-derived from its id via `server/jobs/lookup.ts`, no public jobs store) — description, requirements, company, hiring-quality signals, in the same tabbed layout a signed-in candidate sees — with only the genuinely personal parts (match score, save, apply) locked and explained as needing an account — WJ-115, WJ-116
- ✅ Adzuna keys are set in Admin → Keys, and Adzuna India returns jobs on the live site (checked 2026-12-24)
- ⬜ LinkedIn / Indeed / Naukri / Glassdoor: no public APIs, so none is searched directly. Postings from some of them can arrive through licensed providers when those have credit

## 5. Matching, quality & explanations (spec §10–11)

- ✅ Explainable per-dimension Wonder Fit with labels (never a bare score) — WJ-028
- ✅ Calibration on live postings: stem-aware skill matching, pay-unknown neutral, remote-region cap, thresholds 82/68/55
- ✅ Evidence-based quality signals with confidence language (no "ghost job" claims) — WJ-029
- ✅ "Why it's a match" and "Sources & signals" tabs on job detail
- ✅ "Not for me" actually influences future ranking: 3+ same-reason rejections become a bounded, dismissible ranking signal (previously the toast claimed this and nothing read the data) — WJ-099
- ✅ "Why Was This Filtered": a breakdown panel above Jobs results (and in place of a blank empty state) attributing every hidden catalog job to the specific active filter hiding it, with "Show me anyway" and "Change my preferences" — WJ-101

## 6. Run Wonder — workflow engine (spec §7, §12–15)

- ✅ Run setup (goal, automation level, provider, search details) — WJ-009
- ✅ Explicit state machine with validated transitions (unit-tested) — WJ-018
- ✅ Live stage progress from real engine state — WJ-011
- ✅ Pause / resume, graceful stop preserving outputs — WJ-012, WJ-013
- ✅ Rerun from a stage with shared idempotency ledger — WJ-014
- ✅ Manual stage overrides with provenance badges — WJ-015, WJ-016
- ✅ Waiting-for-user survives a closed tab; Continue re-runs the gated stage — engine `hydrate` / `continueFromUser`
- ✅ Pending approvals on Continue are recorded as "not approved" ("Continue without N pending")
- ✅ Apply stage is an audited hand-off (Wonder never submits on an employer's site)
- ✅ Run history with stage-by-stage detail — WJ-017
- ✅ Every finished run ends with a plain-words outcome and the next action (review prepared applications, finish hand-offs, browse the catalog / refine Career DNA when nothing passed the match threshold, rerun) instead of a bare timeline — WJ-110
- ✅ The search query comes from the candidate's own headline/goal (never a canned "product manager"), Continue waits until there is one, and every run states what it searched, where and across which live sources — WJ-111

## 7. Applications & materials (spec §16–19)

- ✅ Applications dashboard with status tabs and deep links — WJ-031
- ✅ Application timeline — WJ-032
- ✅ Prepare flow: resume, cover letter, screening answers, review — WJ-033..036
- ✅ Artifact editor: rich-text (rendered, not raw markdown), autosaving as you type, regenerate, compare, restore versions — WJ-118
- ✅ "Open application page" + "Mark as submitted" + submission reminder
- ✅ Download the current resume/cover letter as a real .docx, client-side, no dependency — WJ-119
- ✅ Chrome extension that fills employers' application forms (Greenhouse/Lever/Ashby + generic) with the prepared materials; install from the landing page, `/extension` or the application page — WJ-120
- ✅ Follow-up / thank-you emails: draft → confirm → execute-once → audit — WJ-064
- ⬜ Email delivery: Wonder drafts follow-up and thank-you emails, and the candidate copies and sends them. A mail provider is connected now, but only for the platform's own emails

## 8. Automation & scheduling (spec §20–24)

- ✅ Automation levels with risk-based capability gating (unit-tested) — WJ-019
- ✅ Automation policy page (automatic / ask me / off per capability) — WJ-020
- ✅ Scheduled runs: list, enable/disable, run now, duplicate, delete — WJ-021
- ✅ Schedule builder and 5 workflow templates — WJ-022, WJ-023
- ✅ Silent outcome when a schedule's condition is not met — WJ-024
- ✅ Server-side cron fires due schedules with the app closed: `/api/cron/scheduled-runs`, one run per tenant per tick, `nextRunAt` advanced before the run so nothing re-fires in a loop — WJ-094
- ✅ Schedule times evaluated in the schedule's own timezone, DST-aware (unit-tested) — WJ-094
- 🟡 Cadence is capped by the Vercel plan: Hobby allows one cron run a day, so it ships as a daily backstop and the browser still fires schedules on time while a tab is open. `CRON_INTERVAL_MINUTES` ≤ 60 (Pro) hands scheduling to the server outright and the client ticker stands down. Neither can double-fire — one shared `isDue` rule.

## AI content grounding (WJ-098)

- ✅ `TemplateAIService` (the deterministic draft every candidate sees without a configured model, and the seed a real model is asked to refine) no longer fabricates candidate facts: an invented "Experience highlights" section, an invented "shipped end to end" story, an invented notice period, and an invented second industry are now `[bracketed placeholders]` or omitted — see `docs/AI_GROUNDING_REPORT.md`
- ✅ Regression fix: `generateCoverLetter` crashed for a candidate with zero industries set (`dna.industries[0].toLowerCase()`) — a real minimal-profile crash, not just a wording issue
- ✅ 14 deterministic grounding tests against minimal and evidenced candidate fixtures
- ⬜ Resume "Experience" section still can't be grounded automatically — Career DNA has no employment-history field (no companies/titles/dates); needs the resume-import extraction model extended, not an AI-service change

## 9. AI providers — BYOK and platform (spec §25–27, request #1)

- ✅ Provider abstraction; app code never calls a vendor SDK directly — WJ-037
- ✅ WonderJobs AI used by default for every account (platform key `WONDERJOBS_AI_KEY`); template fallback clearly labelled — WJ-038, WJ-082
- ✅ Platform key runs on any of the three vendors, operator's choice: `WONDERJOBS_AI_PROVIDER=anthropic` (default, `claude-sonnet-5`) / `openai` (`gpt-5-mini`) / `gemini` (`gemini-2.5-flash`) — previously hardcoded to Anthropic in both call sites despite BYOK already supporting all three — WJ-100
- ✅ Anthropic / OpenAI / Gemini BYOK adapters — WJ-039..041
- ✅ Keys encrypted at rest (AES-256-GCM), masked on read, per-tenant, revocable — WJ-062
- ✅ Failure handling with retry / change provider / switch to WonderJobs AI — WJ-042
- ✅ Usage transparency (tokens, cost, request log) — WJ-043
- ✅ AI settings page tells operators exactly which environment variable to set (no admin page exists) — WJ-082
- ✅ Help assistant uses the platform model when configured, retrieval otherwise
- 🟡 Platform admin page: platform keys are added, replaced and removed in Admin → Keys. AI usage across accounts is not shown yet

## 10. Persistence & sync (request "wire it up to Supabase")

- ✅ Dedicated `wonderjobs` schema, RLS on, service-role only; migrations 0001–0003 bundled with a drift test
- ✅ Local-first store hydration, one batched `GET /api/state`, dirty tracking, batched `PUT` via `put_state` RPC
- ✅ Audit table for external actions; contact messages table (0003)
- ✅ `POST /api/admin/migrate` applies bundled migrations from the deployment

## 11. Landing & marketing site (spec §28–34, request #7)

- ✅ Scroll-linked parallax hero (rAF, transforms only, reduced-motion aware) — WJ-045, WJ-046
- ✅ Staged hero entrance animation and floating dashboard card — WJ-083
- ✅ Source strip (only sources actually searched), agent section, journey story, feature grid — WJ-047..050
- ✅ Device showcase: desktop + phone frames for Home / Jobs / Runs / Applications with scroll-linked lift, each deep-linking into the demo — WJ-084
- ✅ Personas (labelled illustrative), provider section, final CTA — WJ-051..053
- ✅ No "watch video" CTA anywhere; hero secondary CTA opens the live demo
- ✅ Contact section at the end: form → `/api/contact` → `wonderjobs.contact_messages` (honeypot, rate limit, honest local-mode message) — WJ-085
- ✅ Contact email notifications: `CONTACT_NOTIFY_EMAILS` (comma-separated) + optional `RESEND_API_KEY`; logged instead of sent when no key — WJ-089
- ✅ Footer with Product / Resources / Company / Account columns and a legal row, every link real — WJ-054
- ✅ About, Privacy, Terms, Security, Cookies pages — WJ-086
- ✅ Browser-extension section + `/extension` install page — WJ-120
- ✅ Link previews: branded 1200×630 `opengraph-image`, `metadataBase` for absolute URLs, per-page og:title, and a shared job link that previews the real role — WJ-121
- ✅ Nav links to Screens, Help and Contact
- ✅ Landing visual QA at desktop and mobile — WJ-071
- ✅ Demo links wherever a screen has a demo counterpart
- ✅ Landing brought up to date with what shipped (WJ-163): WorksLake employer boards in the source strip, résumé templates, Apply with Wonder (fills the form, leaves what's yours, you submit), Keep watch; control table adds "Fill the employer's application form" from the real policy gate; marketing nav collapses to the menu below 1024px
- ✅ Landing refresh (WJ-165): feature grid adds Track every application, Share a role and Your calendar and phone; mentions speaking your search and Word downloads; personas trimmed to claims the product backs (no employer-time-zone follow-ups, internship labels, deadline tracking or relocation matching)

## 12. Help center & support (request #5)

- ✅ `/help`: user guide (18 sections, incl. "Plans, payments and your data" — WJ-166, and "When something goes wrong" — WJ-248) + FAQ, sticky section nav, public — WJ-087; brought up to date with what shipped (WJ-165): new Ask Wonder and Calendar, notifications and the app sections, seven new FAQs
- ✅ Help assistant returns the best-matching FAQ in a section, not the first one sharing a few words (WJ-165)
- ✅ "Get Help" in the avatar menu and on the profile page
- ✅ Help assistant chatbot: answers from the guide and links the matching section; platform model when configured — WJ-088
- ✅ `/api/help/ask` (retrieval + optional model, rate-limited, public)
- ✅ Roadmap / known limitations published in the guide (kept in sync with this file)
- ✅ Public with no sign-in, and linked from the landing nav and footer, the app sidebar and command palette, the auth and reset screens, onboarding and the 404 page — WJ-093

## 13. Secondary product areas (spec §35–38)

- ✅ Profile & settings, notifications from real follow-ups/interviews
- ✅ Calendar built from follow-ups, interviews and schedules
- ✅ Insights, Learning, Resume Studio, Interview Prep pages exist and organise real data
- ✅ Global command field, keyboard navigation, dialogs
- ✅ Mobile dashboard (spec §6) and run status card
- ✅ Mobile nav drawer: hamburger (top left of TopBar) or the bottom bar's "More" tab opens the same full menu the desktop Sidebar shows (Calendar, Career DNA, Insights, Automation, Resources — not just the 4 bottom-bar shortcuts), closed by default, closes on navigating, Escape or backdrop tap — WJ-104
- ✅ Upgrade / Pro: real Razorpay and Stripe checkout (WJ-166); Pro doesn't unlock extra features yet — stated in the roadmap
- 🟡 Resume Studio: organises materials; deeper AI coaching planned
- ✅ Interview Prep: prep packs, a timed practice test, flashcards, and a mock interview the AI runs and scores
- ✅ Insights: derived from real runs and applications, with trends for searches, practice tests and mock interviews
- ✅ Calendar subscribe feed: signed, cookie-less iCalendar URL that Google/Outlook/Apple Calendar poll — real interviews, follow-ups and scheduled runs, no OAuth app to register — WJ-091
- ⬜ Two-way calendar sync (writing back to Google/Microsoft) — needs an OAuth client per provider
- ✅ PWA installability: manifest, generated icons (192/512/maskable), "Install app" in the avatar menu (Chromium only — iOS/Firefox have no install-prompt API; on phones and tablets the install banner adds iOS's Add to Home Screen steps, WJ-301), a deliberately non-caching service worker (this app is local-first and real-time already; a caching SW would risk stale job/application data) — WJ-090
- ✅ Push notifications: RFC 8291/8292 Web Push with no dependency (verified against the RFC's own test vector), per-browser subscriptions in Postgres, opt-in from Profile, delivered by the scheduled-run cron — WJ-096
- ✅ Follow-up and interview reminders are raised by the cron too, so they arrive with the app closed; the browser still raises them while open and neither repeats the other — WJ-097

## 14. Quality, accessibility, performance (spec §39–47)

- ✅ 40 unit tests (engine, policy, normalizer, migrations, matching, contact notifications) — WJ-072, WJ-073
- ✅ Playwright end-to-end scripts: auth + demo, full run, review restore, forgot password
- 🟡 Real `@playwright/test` E2E suite (`apps/web/playwright.config.ts` + `apps/web/e2e/`, distinct from the ad-hoc scripts above): `auth.spec.ts` (18 tests, real Supabase accounts, no mocking) and `golden-journeys.spec.ts` (7 tests, demo mode — jobs, job detail/match, not-for-me, applications, run Wonder) both actually executed against chromium — 20 passed, 5 honestly skipped, 0 failed across both files, stable across repeated runs. Firefox/WebKit BLOCKED (no binaries in this sandbox). Found and fixed a real defect along the way: `GET /demo` was mutating session state (entering demo mode, which bypasses the sign-in requirement) on Next.js's automatic Link-prefetch request, not just on a real visit. See `apps/web/docs/TEST_EXECUTION_REPORT.md`. Automation, Career DNA editing, BYOK/AI settings and PWA/push flows still have no E2E coverage
- ✅ Security QA of BYOK routes and cross-tenant isolation — WJ-074
- ✅ Keyboard navigation, reduced motion, screen-reader workflow states — WJ-059..061
- ✅ Performance pass: local-first hydration, batched sync, React Compiler, `bom1` functions, static id routes — WJ-077
- ✅ Analytics events per spec §47 with secret filtering — WJ-068
- ✅ Mobile and desktop visual QA — WJ-069, WJ-070
- ✅ `npm run check` (lint, typecheck, tests, build) green before every push — WJ-076
- ✅ Automated accessibility audit: `npm run a11y` (axe-core, 18 pages, reduced-motion emulated), 0 violations — WJ-075
- ⬜ Wire `npm run a11y` into CI (it needs a Chromium binary the repo doesn't vendor; run locally with `npx playwright install chromium` first, or reuse an existing install via `PW_CHROMIUM_PATH`)
- ✅ Screen-by-screen UX audit for legible required fields and reversible actions, now covering every screen — WJ-105, WJ-107. Found and fixed real bugs beyond copy: duplicate interview-prep question, prepare-flow progress bar and Retry, cross-artifact state bleed, a `getByLabel` regression from the audit's own required-field markers, a shared `Button` that stayed clickable when `disabled` was combined with `href`, `CareerInsightCard` fabricating a "product roles" comparison for every metric insight, no confirmation before approving a high-risk `apply`-stage external action, and several workflow actions that failed silently with no toast.

## 15. Operations & release

- ✅ Vercel project builds from `apps/web`, functions in `bom1`, production reachable (protection = preview only)
- ✅ Environment documented (`.env.example`, README)
- ✅ Migrations applied to the production project via `/api/admin/migrate`
- ✅ CLAUDE.md working rules (start from latest `main`, run `check`, update trackers)
- ✅ `.github/workflows/ci.yml`: lint/typecheck/unit-tests/build run as 4 parallel jobs (not one sequential job) on every push/PR, so CI/merge wall-clock time is roughly the slowest single check rather than their sum. The Playwright suite and accessibility audit are deliberately not in automatic CI (too slow to gate every push, and E2E needs real Supabase credentials) — run them on demand with `npm run verify` (everything), `npm run e2e`, or `npm run a11y` — WJ-104
- ✅ Production verified after each push (auth, demo, sources, per-user state)
- ✅ Production walk-through with disposable real accounts (`e2e/real-account.spec.ts`, WJ-162): migration 0007, cron secret, admin allowlist, site URL and VAPID keys configured; two defects it found fixed (WorksLake id collision failing searches, a sync race dropping a just-saved résumé — WJ-161)
- ✅ Branded emails (WJ-294): the activity digest and contact notification share one layout (`server/email/layout.ts`) — logo header, brand accent bar, footer with why-you-got-this, settings, privacy and the existing unsubscribe link, plus a plain-text twin
- ✅ `docs/CLAUDE.template.md`: a generic CLAUDE.md based on these working rules, for other projects
- ✅ Refine: Change sits right beside the role you're looking for (WJ-298)
- ✅ "Install the app" banner on phones and tablets: one-tap Install on Chromium, Share → Add to Home Screen steps on iPhone/iPad, never on desktop or once installed (WJ-301)
- ✅ Landing: top navigation cut to four links (WJ-300)
- ✅ Cloud browser moved to Singapore, nearest Fly region to India — Mumbai is closed on Fly (WJ-299)
- ✅ Build-slot budget: only main deploys on Vercel; rules in CLAUDE.md (WJ-302)
- ✅ Merge and build only on "merge now" / "build now" (WJ-303)
- ✅ PRs merge automatically once CI is green (WJ-306, replaces WJ-303)
- ✅ Fast PR CI (changed-files lint, related unit tests); E2E runs nightly and by hand, never on PRs (WJ-307)
- ✅ Nightly E2E at 03:00 IST in three parts (local, signed-in, production); every change via an auto-merged PR (WJ-308)
- ✅ Help center behind sign-in; guide and FAQ brought up to date, each section dated, links checked by a test (WJ-309)
- ✅ Cloud browser back up; image pinned to the code's Playwright by a test; down alerts (WJ-310)
- ✅ Browser helper side panel: score the job you're viewing and save it to Pipeline (WJ-304)
- ✅ Dependabot: no more major-version PRs (WJ-305)
- ✅ Apply for this job: background fill, in-app questions, Submit this application (WJ-311)
- ✅ Background fill answers searchable dropdowns with the employer's options (WJ-313)
- ✅ Cloud browser never shown; Apply page uses the background fill for ATS links (WJ-314)
- ✅ Background fill follows a job board listing's Apply link to the employer (WJ-315)
- ✅ Sign-in connections: Wonder signs in to or creates employer portal accounts (WJ-316)
- ✅ Apply for this job tested end to end on 23 real postings; fixes for Greenhouse, Lever, JazzHR and job boards (WJ-317)
- ✅ Dead job-board postings found on the employer's own page and left out of WorksLake for everyone (WJ-318)
- ✅ Only postings from the last two weeks are shown; older ones are marked too old (WJ-319)
- ✅ Every job search goes through WorksLake; no direct-to-source fallback (WJ-320)
- ✅ Career sites: jobs on outside careers pages (WonderID first), applications, emails, reminders and decisions run by WonderJobs (WJ-335)
- ✅ One person can create and switch between several hiring workspaces (WJ-337)
- ✅ Owners rename or delete a hiring workspace from the workspace picker (WJ-338)
- ✅ Companies verify by work email, or ask WonderJobs to review; Platform → Companies verifies (WJ-339)
- ✅ Career sites name an applications email and how long applications are kept; daily deletion after that (WJ-343)
- ✅ Careers pages hosted by WonderJobs at /careers/<short name> (WJ-344)
- ✅ Hiring opens on a table of workspaces with Edit and Delete (WJ-345)
- ✅ WonderJobs' own careers page at /careers, through the careers API; key set in WonderJobs Admin → Careers (WJ-346)
- ✅ Changes saved while a sync is in flight survive leaving the page (WJ-347)
- ✅ Find: Full Time / Part Time slider (WJ-348)
- ✅ Find: Career Profile link in the search button, Strong in both modes, Consultant job type (WJ-349)
- ✅ Saved: the box filters saved jobs as you type, no Search or Refine (WJ-350)
- ✅ Find: Hide Pipeline in Refine; Change on the right of Looking for (WJ-351)
- ✅ Find: Part Time keeps its own results, Stop restores the list, job types in both modes (WJ-352)
- ✅ Find: switching Full Time / Part Time keeps everything below in place (WJ-353)
- ✅ Find: Part Time's recent searches with ×; the search banner says where it searches (WJ-354)
- ✅ Find: Full Time and Part Time keep their own Refine settings between visits (WJ-355)
- ✅ Find: search banner in full with sources; Search as can be none, Part Time's default (WJ-356)
- ✅ Saved: filter matches as you type, Enter button, its own recent searches (WJ-357)
- ✅ Find: Part Time's Refine drops the profile role; Full Time always has a Search as (WJ-358)
- ✅ Phones: the top bar, then the bottom bar, slide away on scrolling down and back on scrolling up (WJ-359)
- ✅ Admin: the account menu's order and shown items, set for every user (WJ-360)
- ✅ Admin: Menus also arranges the You page's rows (WJ-361)
- ✅ Notifications: messages in the bell and by email, emailed reminders, nothing-found isn't a failure, no lost server notices (WJ-362)
- ✅ Notifications: Notify me about (push/email per topic); reminders every 3 hours (WJ-363)
- ✅ Notifications: Notification center; admin notification settings for everyone (WJ-364)
- ✅ Notifications: test cases for every use case (N01–N33); workspace invitations are emailed (WJ-365)
- ✅ Notifications & email: In the bell, Push and Email for every kind of notification (WJ-366)
- ✅ WorksLake: job types right for Full Time and Part Time — gigs no longer in Full Time, Greenhouse types read, stored postings fixed (WJ-367)
- ✅ Job page: Easy Apply on computers, Apply to the listing on phones, Generate Customized Resume; Stop ends a search at once (WJ-368)
- ✅ Job page: Generate Customized Resume makes and downloads a Word résumé in your template; sections inside the opened description (WJ-369)
- ✅ WorksLake company facts: size, industry, hiring activity and H-1B sponsorship (US Dept. of Labor) on a job's Company section (WJ-370)
- ✅ Company facts from Wikidata (employees, founded, HQ, industry, listing, revenue), by the company's own website (WJ-371)
- ✅ WorksLake portal: Company directory — every company with its facts, H-1B totals, sources and last checks (WJ-373)
- ✅ Logos and company data for postings that name no domain: official website from Wikidata by exact name, plus home-page icons (WJ-377)
- ✅ Find → Refine: Easy Apply only checkbox (WJ-378)
- ✅ Job cards: ⚡ Apply marks Easy Apply, Apply ↗ the employer's site (WJ-379)
- ✅ You: résumés menu entry renamed My Resume (WJ-380)
- ✅ Job page: customized résumé shown with Preview and Download (.docx) (WJ-381)
- ✅ Customized résumé: full-screen preview, edit in place, save, download the edited .docx (WJ-382)
- ✅ Search banner: “as My profile” / “as <role>” (WJ-383)
- ✅ Job card rating: ★ 4.3 (WJ-384)
- ✅ Search details: Back to Find when opened from Find (WJ-385)
- ✅ Résumé editor: template format, round bullets, Cancel (WJ-386)
- ✅ Résumé card: Edit, use-it note, Mark as completed / withdrawn (WJ-387)
- ✅ Job card: Completed / Withdrawn / stage badge (WJ-388)
- ✅ Apply/résumé → Preparing; Pipeline remembers its stage; Saved shows status (WJ-389)
- ✅ Mark as applied; Status follows Pipeline; Job & materials → job page (WJ-390)
- ✅ Job page: source job id (WJ-391)
- ✅ Pipeline: status filter within a stage (WJ-392)
- ✅ Pipeline → Applied: Promising / Follow up / Waiting / Gone quiet (WJ-393)
- ✅ Pipeline → Interview: rounds done counter and filter (WJ-394)
- ✅ Pipeline → Preparing: résumé made / Apply opened filters (WJ-395)
- ✅ Calendar: add events, per-event reminders (in app / push / email), suggested follow-ups (WJ-396)
- ✅ This week trimmed; Actions required moved to Needs attention (WJ-397)
- ✅ Insights corrected; This week timeline and tappable charts; Needs attention merged; notification kinds; Refresh (WJ-398)
- ✅ Search history and Hiring list redesigned (WJ-399)
- ✅ Preparing cards show résumé and Apply status; Career Profile, Ask Wonder and Automation reworked (WJ-400)
- ✅ Ask Wonder: saved-jobs count matches the Saved page (WJ-401)
- ✅ Automation: compact level picker on phones (WJ-402)
- ✅ Automation: computer-only section hidden on phones and tablets (WJ-403)
- ✅ Automation: level card hidden on phones and tablets (WJ-404)
- ✅ Account: plan badge names every plan (Max no longer reads Free) (WJ-405)
- ✅ Find: a wanted role is searched exactly as written (WJ-406)
- ✅ Find: Full Time / Part Time is a dropdown beside the avatar (WJ-407)
- ✅ Find: the dropdown is centred between avatar and logo, 20% smaller (WJ-408)
- ✅ Find dropdown: coming-soon kinds (disabled), hide/show in Admin → Menus (WJ-409)
- ✅ Job page: translate the title, description and requirements into English and other major languages (WJ-410)
- ✅ Demo mode removed entirely: no `/demo`, no sample data in the product; tests use their own sample candidate and postings (WJ-411)
- ✅ Hiring: screening questions, stage pipeline per job, skills fit, team scorecards; Easy Apply sends in one tap from the Career Profile and asks only what's missing; WonderStar platform design
- ✅ Internships (WJ-413): a Find mode of its own, internship postings with stipend/duration/start, education in Easy Apply; Talent suggests candidates for a job; Team and tab-row fixes; hydration fix (WJ-412)
- ✅ Jobs portal kept as it was (rule in CLAUDE.md; Internships moves to its own module); interview invitations reach the app's notifications (WJ-414)
- ✅ WonderStar core (WJ-415): module registry, /app/m/[module] shell with Coming soon, WorksLake per-module datasets (migration 0034)
- ✅ WonderStar brand across the whole app: logo, app icons, colours, Poppins, Find menu icon tiles (WJ-416)
- ✅ Stop no longer brings back a posting found closed during the search; E2E sample postings use reserved hosts, so GJ-022 is deterministic (WJ-417)
- ✅ WonderStar Internships module: own sources, company postings, student profile, Find with stipend/duration/start, one-tap apply (internships.apply), Pipeline with Deadlines, shared Saved, notifications (WJ-418, migration 0035)
- ✅ E2E nightly 25 fixed: recruiter messages answer before their notifications go out; hiring, real-account and apply specs and the résumé gallery baseline follow the current app (WJ-419)
- ✅ E2E nightly 27 fixed: hiring invitations answer before their email goes out; the onboarding skip and DECIDE-006 follow the current app (WJ-420)
- ✅ WonderStar shared layer (`src/wonderstar/`): WonderJobs (`src/modules/jobs/`) and Internships on it, one structure and four tabs for every module, module boundaries enforced by a test (WJ-421)
- ✅ E2E nightly 32 fixed: the signed-in specs run one at a time, so WorksLake's searches no longer stall hiring; the bell test waits for the app's first reminders (WJ-423)
- ✅ Company ratings from Explorium: admin job with a list of API keys used one after another; stars on cards (WJ-374)
- ✅ Company ratings run weekly by themselves, with a run history, an editable frequency and an email when no key is left (WJ-375)
- ✅ Job cards fill spare room with two lines of the job description (WJ-376)
- ✅ WonderJobs renamed WonderStar everywhere in the app (WJ-420)
- ✅ Top bar: avatar + WonderStar mark on the left, the kind menu as text in the centre, on every page (WJ-422)
- ✅ Browser helper renamed WonderStar helper, with the WonderStar icon (0.3.7) (WJ-424)
- ✅ Top bar: the menu fills the space between the mark and the icons and looks like one of its rows; no pulse (WJ-425)
- ✅ The product is called WonderWorks: copy, logo wordmark, browser helper 0.3.8, docs (WJ-426)
- ✅ WonderWorks caching and persistence, taken from WonderJobs: every module keeps its last search, closed listings and link checks, synced to the account (WJ-428)
- ✅ Internships searches six more sources: The Muse, Himalayas, Arbeitnow, Jobicy, USAJOBS student internships and Jooble (the last two need their API keys) (WJ-429)
- ✅ Internships: each application opens its own page, laid out like a job application's (timeline, status, what you sent); Find's results line stays on one line (WJ-430)
- ✅ Internships: an internship opens as a page like a job's (Why it fits, Terms, Skills, Company, Source, Apply, résumé, Mark as applied/withdrawn); Applications gains Preparing; My Resume in You; shared parts moved into WonderWorks (WJ-431)
- ✅ The bell and Notifications show only the selected module's notifications and Needs attention (plus the account's) (WJ-432)
- ✅ Internships' Applications has four stages — Preparing, Applied, Shortlisted, Offer; Accepted / Closed is gone (WJ-433)
- ✅ Teaching is live: Find teaching jobs by subject (WonderWorks schools, Adzuna India, Jooble, Himalayas), each opening's page with its fit, Pipeline and Your details (WJ-434)
- ✅ Teaching: schools post teaching jobs from their workspace; teachers apply in one tap (Automatic, Ask me or Off), track and withdraw applications, and open each application's page (WJ-435)
- ✅ Teaching: demo-class bookings — schools offer times, teachers request one in one tap, schools confirm or decline and mark it held (WJ-436)
- ✅ Teaching: Demo class is a per-job option schools turn on (shown on the card and the job's page); Pipeline stays generic — Preparing, Applied, Appointed / Closed (WJ-437)
- ✅ Teaching: Pipeline gains In Process (Shortlisted, Demo class); schools can Shortlist an application (WJ-438)
- ✅ New WonderWorks logo mark (rounded wings under a star) across the app, icons, emails and the browser helper; the bell opens a full Notifications page with Notifications and Needs attention tabs, replacing the Tasks icon
- ✅ JobsLake is called WorksLake everywhere people read it (internal `jobslake` names unchanged); the top bar drops its logo, and the avatar turns over to the mark for 2 s every 10 s
- ✅ Operator-side: SMTP mailbox and contact addresses are set in Admin → Keys (checked 2026-12-24)
- ⬜ Operator-side: confirm the Supabase service-role key was rotated (not in the totals)
- ✅ Operator-side: the platform AI key, Adzuna keys, Google provider, Site URL, redirect URL and custom SMTP are all set (checked 2026-12-24)
- 🟡 Uptime / error monitoring: crashes on the live site email the team and are listed in the admin. An outside check of the site (`site-check.yml`) passes when started by hand, but its timer had not started it by 2026-12-24
- ✅ Talent & Services: Find goes live — search for local pros and remote freelancers, price/visit/warranty/rating on the card, Refine, a pro's page, Saved and your area in You (WJ-439)
- ✅ Talent & Services: pros list their services from You → Offer your services — at the client's place or remote, with price, visit charge, materials, warranty, areas or turnaround (WJ-440)
- ✅ Talent & Services: request a quote, the pro quotes line by line, accept to book, done, both mark paid, review and report a problem; Bookings tracks it (WJ-441)
- ✅ Therapists: a pro-listed directory with no clinical data — practitioners list themselves (languages, focus areas, fee, online or in person), clients find them by language, way of meeting and fee; searches are never stored; licence checks, health-data handling and crisis resources wait for legal review (WJ-442)
- ✅ Therapists: Request a session (way of meeting, day, time of day), the practitioner confirms a time or declines, either cancels, held; Sessions tab; Ask me by default; no notes kept and discreet notifications (WJ-443)
- ✅ Co-founders: people and teams of founders find each other; each profile shows only the fields its owner chose; connect, ask to join or invite, mutual before names and messages, share your email only when you press it, block and report; Connections tab (WJ-444)
- ✅ Events & Social (part 1): seats, RSVP, waitlist and cancel with locked, exactly-once promotion, its own WorksLake dataset, organiser attendance; screens next (WJ-446)
- ✅ Therapists keeps its last search and results when you reload, like every other kind (WJ-445)
- ✅ Events & Social goes live: Find, event page, RSVP and waitlist, My events with Calendar and reminders, You, Host an event; help updated (WJ-447)
- ✅ Buy, Sell & Rent (part 1): listings, photos with metadata stripped, conversations, offers, deals, report/block and anti-scam rules on the server, its own WorksLake dataset; screens next (WJ-448)
- ✅ Buy, Sell & Rent (part 2): routes and screens (Find, listing page with photos, Deals, conversation with offers, You, My listings, report/block and the payment warning everywhere); live once its migration is applied (WJ-449)
- ✅ Buy, Sell & Rent goes live: Find, listing page, Deals, My listings, report/block and anti-scam rules; Help added (WJ-450)
- ✅ Buy, Sell & Rent: adding a photo works with phone-sized photos (shrunk on your device first) (WJ-451)
- ✅ Buy, Sell & Rent: My listings shows each listing's photo (WJ-452)
- ✅ Buy, Sell & Rent: tap a listing in My listings to see its details, status and conversations (WJ-453)
- ✅ Buy, Sell & Rent: Deals shows each item's own listing card (photo, price, condition, area) (WJ-454)
- ✅ Buy, Sell & Rent: a deal's page shows the listing's photos and details; a buyer still sees the photos after the sale (WJ-455)
- ✅ Share on every listing card and listing page in every module, from one shared component (WJ-456)
- ✅ Talent & Services shows Freelancer.com pros again: they were all dropped as "too old" because a profile's date is when the account was made (WJ-457)
- ✅ Share sends the listing's full details as they are at that moment, and its link opens a public page with a real preview card instead of a sign-in screen (WJ-458)
- ✅ Buy, Sell & Rent: menu subtitle reads "Handicrafts & Pre-loved items", with a Handicrafts & art category (WJ-456)
- ✅ The landing page is two pages — Home and Features — and covers all eight kinds, each stated plainly (WJ-459)
- ✅ A shared listing's page reads as the app does, drops repeated text and has one clear action (WJ-460)

## Log, 2026-10-31 to 2026-11-05

_Lines added after the history above was cut out by mistake on 2026-10-31 (#437) and restored on 2026-12-16 (WJ-1048)._
- ✅ Events: developers.events (797 upcoming conferences) is added, paused until the owner confirms its terms; the same event from two sources is listed once (WJ-571)
- ✅ Events: Ticketmaster as a source (needs a free key) and OpenStreetMap Calendar defined for the gateway; other feeds researched and ruled out with reasons (WJ-570)
- ✅ Events: outside events show the event's own logo instead of a bare letter (WJ-473)
- ✅ WorksLake: partner uploads for every module — register a permitted partner, upload its CSV/JSON list, activate (WJ-474)
- ✅ WonderWorks: one shared company-logo feature for every module — directory-stored, CDN-cached, one copy per company; schools under edu.in/ac.in etc. no longer merged (WJ-475)
- ✅ WorksLake admin: "Fetch all missing" on Company directory → Missing logos looks again for every missing logo in passes (WJ-472)
- ✅ WorksLake: logo lookups find more (Google by URL, DuckDuckGo, favicon.ico, www, Wikidata logos), Fetch again shows its reason, job-board domains refused; unit tests can no longer reach production (WJ-477)
- ✅ WonderWorks admin redesigned: sectioned menu with module-neutral names, Overview and Alerts across every module (WJ-478)
- ✅ Admin data pages for every module, company bans, and an empty search shows a module's latest listings (WJ-479)
- ✅ WorksLake: schools on Teaching Vacancies no longer all show the gov.uk crown (WJ-480)
- ✅ Scholarships & Projects: module foundations, registered as Coming soon (WJ-520)
- ✅ Jobs: Full Time with no role searches the latest 100 jobs ranked by fit, instead of the role held today (WJ-481)
- ✅ WonderWorks: the searching banner says what, where, how many sources and how long, with the WonderWorks mark animating (wings open, star twinkles)
- ✅ Scholarships & Projects: Find, sources (WonderWorks, Grants.gov, gateway), listing page, organisation posting and applying (WJ-521)
- ✅ Scholarships & Projects is live: Applications with Deadlines, application page, AI drafts for answers and statements (WJ-522)
- ✅ Teaching: three more real sources — Adzuna (UK, US, Canada, Australia, NZ, South Africa, Singapore), USAJOBS and Sweden's JobTech; two need keys (WJ-560)
- ✅ Talent & Services: pros state their GSTIN, and GST and TDS on a quote (their rate, SAC and section); an invoice summary for both sides to print once a job is booked (WJ-590)
- ✅ Scholarships & Projects searches worldwide, with no location restriction (WJ-523)
- ✅ Jobs: Find's row shows Location (your places, or Anywhere) instead of All modes; Work mode is in Refine (WJ-540)
- ✅ Jobs: Full Time with no role shows the latest jobs ranked by fit, instead of "No jobs yet" (WJ-541)
- ✅ WonderWorks: every page that's loading shows the animated WonderWorks mark instead of grey skeleton cards
- ✅ WonderWorks: cards show the WorksLake Data Gateway as "WWDG"
- ✅ WonderWorks: Refine's back button is an arrow alone, in every module
- ✅ Teaching: two paused crawl sources, EdJoin and TeachAway, waiting on the owner's terms check (WJ-561)
- ✅ WorksLake gateway: add reviewed sources from the catalogue and Test & activate them in the admin (WJ-500)
- ✅ Talent & Services: OpenStreetMap local trade businesses as a source (weekly via the gateway, with credit, no phone or email), waiting on the gateway gate (WJ-591)
- ✅ Therapists: OpenStreetMap practices and clinics as a source (weekly via the gateway, practices only, with credit, no contact details, nothing verified or bookable), waiting on an admin to register it and pick the Overpass endpoint (WJ-600)
- ✅ Jobs: job cards say "via WWDG" for the WorksLake Data Gateway, with the full name on hover (WJ-542)
- ✅ Jobs: Part Time with an empty search box shows the latest part-time jobs instead of asking for words (WJ-543)
- ✅ WonderWorks: sources' API keys set in Admin → Settings → API keys (no hosting dashboard needed)
- ✅ WonderWorks: Stop on every module's search banner; module menu wide enough for every name; Translate on every module's listing page
- ✅ Events: an outside event a source marks postponed is left out, like a cancelled one (WJ-571)
- ✅ WorksLake gateway: the crawler reads event pages (dates, online, cancelled), only the pages a source wants, and a sitemap listed in the site's robots.txt; KonfHub and Linux Foundation Events ready to add from the catalogue (WJ-502)
- ✅ Scholarships & Projects: Unstop, Devpost hackathons and EU fellowships as live sources, Kaggle as Needs setup (WJ-524)
- ✅ Admin: Setup to-do lists every source that needs a key or setup, by need and module; sources show the module and data type they fetch (WJ-503)
- ✅ Account: the WorksLake API card shows what a key actually reaches — endpoints, MCP and its sources by name
- ✅ WonderWorks: Analytics shows every module's saves and Pipeline; Notifications cover every module (WJ-504)
- ✅ WonderWorks: scheduled searches in every module — Automation runs a module's own search on a schedule and tells you only about new listings (WJ-505)
- ✅ Teaching: jobs.ac.uk added as a gateway crawl source, terms pending (WJ-562)
- ✅ Events: more sources — Devpost hackathons (live, terms pending), Devfolio and HackerEarth in the gateway catalogue; an event given in UTC shows the day where it happens (WJ-572)
- ✅ Admin: Setup to-do also lists live sources whose terms are still to confirm (WJ-506)
- ✅ WorksLake gateway: the crawler reads business pages (LocalBusiness, no contact details) and pooled directory pages (WJ-507)
- 2026-11-01 Talent & Services: Houzz professionals source (ten gateway definitions, Design, build & renovation trade; terms pending) (WJ-592)
- ✅ Scholarships & Projects: Opportunity Desk and Scholars4Dev scholarship feeds as live sources (WJ-525)
- ✅ Jobs: 11 more company career boards (Razorpay, Paytm, InMobi, LinkedIn, ServiceNow and more) and two remote feeds, Working Nomads and We Work Remotely (WJ-544)
- ✅ Jobs: searches Jooble (India and worldwide) and USAJOBS (US federal) once their free keys are set (WJ-545)
- ✅ WorksLake gateway: a source can state its time zone, kept on every record (WJ-508)
- 2026-11-01 Talent & Services: WedMeGood wedding and event vendors source and Wedding & events trade (WJ-593)
- ✅ Admin: Setup to-do lists every data-source decision waiting on the owner, with Done (WJ-509)
- ✅ Internships: Unstop (India, with stipends), the Workable job board and 15 more company career sites with intern programmes; terms pending for Unstop and Workable (WJ-580)
- ✅ Events: Helsinki Linked Events (open data) in the gateway catalogue; a source's cancelled or postponed status is honoured (WJ-573)
- ✅ Admin: Setup to-do decisions add Helsinki crowding, Unstop's robots.txt and WedMeGood's content signal (WJ-509)
- ✅ Teaching: India pass, findings recorded and a Setup to-do for partner uploads (WJ-563)
- 2026-11-01 Talent & Services: India pass 2 — more OpenStreetMap trades, geography on gateway definitions, researched directories and government lists (WJ-594)
- ✅ Admin: Setup to-do filters by the country each source serves (WJ-510)
- ✅ Events: India pass — District and Hasgeek event pages in the gateway catalogue, India time, terms pending (WJ-574)
- ✅ Therapists: India pass over data sources — government hospital directories are static and general, so nothing new added; one owner decision on Setup to-do (WJ-601)
- ✅ WonderWorks: OpenStreetMap collection covers 31 Indian cities for Talent & Services and Therapists (WJ-511)
- ✅ WorksLake gateway: sitemap indexes can point at child sitemaps on the same site's other hosts (WJ-512)
- ✅ Internships, India: Apna internships as a gateway crawl (paused until activated), FamPay and Hevo Data career boards, and owner decisions for government portals and Internshala on the Setup to-do (WJ-581)
- ✅ Jobs: Indian job boards Cutshort and apna through the gateway, five more Indian employers' career boards, and owner decisions for NCS and blocked boards (WJ-546)
- ✅ Admin: storage safeguards keep the database under its plan, tunable in Settings → Storage (WJ-513)
- ✅ Scholarships & Projects: Devfolio hackathons (India) as a live source; Buddy4Study and NSP in Setup to-do (WJ-526)
- ✅ Co-founders: India pass — Indian startup portals and programmes checked, no lawful open source found, partner-upload template and copy ready, decision on Setup to-do (WJ-610)
- ✅ Buy, Sell & Rent: India pass — Chumbak, Okhai and TJORI product feeds as paused gateway sources, shown as link-outs; shops' terms, photos and pre-loved dealers on Setup to-do (WJ-620)
- ✅ WonderWorks: signed image proxy (/api/img) for outside product images; Buy, Sell & Rent shop items show the shop's photo (WJ-514)
- ✅ Admin Overview loads again: pool counted in the database, not read; one shared platform-key read (WJ-515)
- ✅ Production build no longer fails when the database is unreachable (/api-reference, home: 3 s bound) (WJ-516)
- ✅ Database safeguards: capped concurrent requests, deadlines and a circuit breaker on every server-side Supabase call (WJ-517)
- ✅ Setup to-do: 'Add & activate' / 'Test & activate' do the gateway steps in one press (WJ-518)
- ✅ Setup to-do: 'Open' on partner decisions goes to Gateway, not a missing page; links tested (WJ-519)
- ✅ Optional separate WorksLake data database: Admin → Settings → Data database (save, setup script, test, copy, switch on, free main) (WJ-630)
- ✅ Admin → Databases: ADB and DDB size, headroom, limit and performance side by side (WJ-631)
- ✅ Databases: clear fix for a data database set up before the performance function; Test flags an old setup script (WJ-632)
- ✅ Setup to-do: 'Add & activate all' in one press; gateway-fed sources' failed test says how to set them up (WJ-633)
- ✅ Less Vercel CPU: search pool reloads every 10 min, proxy skips image routes (WJ-634)
- ✅ Less Vercel usage: no data-cache writes for job APIs, slower page regeneration, 30-day CDN caching for logos and images (WJ-635)
- ✅ Gateway: Overpass (OpenStreetMap) queries wait the time they ask for, so their tests pass (WJ-636)
- ✅ Gateway: OpenStreetMap queries spread over three public Overpass servers with fallback; 'all' pauses between sources (WJ-638)
- ✅ WorksLake data never written to the main database while the data database is on (WJ-637)
- ✅ Gateway listings show their country on cards and detail pages (e.g. 'Chatham, United Kingdom') (WJ-639)
- ✅ Every module: listings' places name their country (WorksLake sources, cached answers too) (WJ-641)
- ✅ Country on cards shows at once (cached gateway answers retired) and in modules that read the gateway directly (WJ-640)
- ✅ Every posting form asks for the country (shared PlaceField) (WJ-642)
- ✅ OpenStreetMap businesses collected weekly by a GitHub job and delivered to the gateway; the app no longer queries Overpass (WJ-643)
- ✅ A search without words shows the gateway-collected listings (OpenStreetMap practices and businesses), read fresh, never from the cache (WJ-644)
- ✅ Setup to-do's "Test & activate all" runs on the server (the page can close); jobs store gateway listings in WorksLake (WJ-645)
- ✅ One gateway job on the Scheduler (Run now, test & activate waiting sources); every finished job refreshes Find for every module, each listing once (WJ-646)
- ✅ Overview's module cards show listings in Find, and gateway refreshes count as fetched (WJ-647)
- ✅ One Import page manages the whole data import, from sources to Find; Setup to-do, Partners & gateway and the Scheduler's gateway controls are folded into it (WJ-648)
- ✅ Events: an outside event's page shows each fact once — no source name in the organiser slot, the source only in its Source section, a calendar tile when there's no organiser or site (WJ-575)
- ✅ Admin menus redesigned for WonderWorks: 7 menus in two sections, generic names, Alerts on Health and credentials on Keys (WJ-649)
- ✅ Cards name the gateway “WorksLakeDG” instead of “WWDG” (WJ-650)
- ✅ Import page module cards start closed, with the numbers in one line and only the actions there are (WJ-651)
- ✅ Buy, Sell & Rent: a shop item's details page shows its picture, credited to the shop (WJ-621)
- ✅ Scholarships & Projects: a listing that names no provider says "Provider not stated", never the source's name (WJ-527)
- ✅ Import progress is saved step by step and shown in a banner; every import run is kept with each source's outcome (WJ-652)
- ✅ The app reads its own data gateway in process, so imports no longer fail with 508 and every module's gateway listings reach Find (WJ-653)
- ✅ Import now skips sources that just failed, always refreshes Find, and each failure says why and offers Try again or Dismiss (WJ-654)
- ✅ Admin Listings pages offer every module as a chip and read generically, not as Jobs pages (WJ-655)
- ✅ Plans & features cover every module: shared limits for scheduled searches and AI drafts, Jobs-only features marked Jobs (WJ-656)
- ✅ App menus: "Modules" replaces "Find menu"; admin shows the WonderWorks logo and every module's listings (WJ-657)
- ✅ Add a source works for every module, with only the kinds that fit it (WJ-658)
- ✅ Your progress on outside listings in every module, from opening their page to the last step (WJ-659)
- ✅ Searches in every module show only listings that match the words (WJ-660)
- ✅ Automation, Analytics and Notifications follow the selected module; the top bar names it (WJ-661)
- ✅ Therapists: mapped practices open with a real link, show a Call button when the map has a phone, and practices named after a doctor are left out (WJ-602)
- ✅ Therapists: clinics named after a doctor are listed again (WJ-603)
- 2026-11-02 Talent & Services: Open their page is a real external link (WJ-595)
- ✅ A + button on phones posts a new entry in the selected module (WJ-662)
- ✅ The WonderWorks mark shows wherever it is drawn twice on a page, e.g. the admin header on phones (WJ-662)
- ✅ The scheduled import runs every 3 hours, each source at most every 6, within the free plans for a month; a paused import shows Continue (WJ-663)
- ✅ The + button opens the new-entry form directly in every module (WJ-664)
- ✅ Post pages set up an organisation in place, in the module's words, not via Hiring (WJ-665)
- ✅ Onboarding is skipped for an account that already has a profile or résumé, on any device (WJ-666)
- ✅ The avatar shows only the signed-in account's own photo, never a previous account's (WJ-667)
- ✅ Sign-up and sign-in are compact, with Google first and email below (WJ-668)
- ✅ Moderation in every module: report a listing (hidden past a threshold), admin hide/ban/delete, delete your own posts (WJ-669)
- ✅ Admin header says WonderWorks Admin; Back to WonderWorks ends the menu list (WJ-670)
- ✅ Refine → WonderWorks only shows just the listings posted on WonderWorks, in every module (WJ-671)
- ✅ The Account user card opens the Career Profile (WJ-672)
- ✅ Refine: WonderWorks only first on one line in every module, Co-founders included (WJ-673)
- ✅ Admins are emailed when each import job finishes, with every module's new entries in Find (WJ-674)
- ✅ The import-finished email covers the hourly collection too (WJ-675)
- ✅ The import-finished email is configurable in Admin → Data → Import → Emails (WJ-676)
- ✅ A separate data database per module, no shared fallback; the existing one is Jobs' (Admin → Data databases) (WJ-677)
- ✅ Admin menu: Sources → Data databases (WJ-678)
- ✅ Data databases rows aligned on phones (WJ-679)
- ✅ Admin says "DDB" instead of "data database" (WJ-680)
- ✅ DDBs can be shared by modules and a module moved to a new DDB, its old rows removed (WJ-681)
- ✅ Legacy Supabase key warnings on DDBs and Databases; key field renamed Secret key (WJ-682)
- ✅ DDBs: connection fields show the saved project and no longer get browser autofill (WJ-683)
- ✅ Databases: collapsed cards with key info, full figures when opened (WJ-684)
- ✅ Import writes verified per module DDB; writes re-check the DDB setting within 10 s (WJ-685)
- ✅ Admin → Scheduler: jobs as collapsed cards with a play button (WJ-686)
- ✅ Admin source page: audit entries wrap inside the card; subtitle aligned (WJ-687)
- ✅ Share: phone-screen share image, Instagram/Facebook/X options, marketing line (WJ-688)
- ✅ Share image filled with the listing's details, description and logo (WJ-689)
- ✅ Share fixes: fresh image, outside listings shareable with photos, short sheet line, no repeated names (WJ-690)
- ✅ Share: AI summary first; crisp message, details on the image (WJ-691)
- ✅ Buy, Sell & Rent: Share on My listings and Deals cards (live listings only), no dead links from drafts; WebP finding for shop photos reported (WJ-622)
- 2026-11-03 Talent & Services: Share verified for own and outside pros; no repeated names; share lines reordered (WJ-596)
- ✅ Share image: shop photos fetched as JPEG/PNG so they show (WJ-692)
- ✅ Events: Share checked end to end — an outside event's place is cut cleanly for chips, the organiser slot never takes the place, Share is on a My events item (WJ-576)
- ✅ Teaching: Share checked end to end (public URL per origin, image, help) (WJ-564)
- ✅ Therapists: Share checked for own practitioners and mapped practices, with the map credit (WJ-604)
- ✅ Scholarships & Projects: Share checked end to end; Share on the application page; cleaner share facts (WJ-528)
- ✅ Jobs: Share on every job surface — Pipeline's job page added, careers pages use WonderWorks' share sheet; crisp-message tests (WJ-547)
- ✅ Events: a shared outside event says "Source: WorksLakeDG", like the cards (WJ-577)
- ✅ Co-founders: Share is the owner's choice — "Let others share my profile" and a team's, off by default; off, Share sends only a general Co-founders message (WJ-611)
- ✅ Share: highlights never repeat the image; original link names the site (WJ-693)
- ✅ Teaching: Share rows put subject, grades and pay first (WJ-565)
- ✅ Share image: link footer reads as text, not a button (WJ-694)
- ✅ Events: share image place chip fits and the place isn't shown twice (WJ-578)
- 2026-11-03 Talent & Services: share names the original link and carries the OSM credit (WJ-597)
- ✅ Share image: cuts end at a whole word (WJ-695)
- ✅ Jobs: Share checked against the v8 image and "Summary" label (WJ-548)
- ✅ Listing descriptions keep paragraphs, headings and bullets (WJ-696)
- ✅ Share opens fast: buttons wait at most 2.5 s, image never waits long on the model (WJ-697)
- ✅ Gateway crawler reads Next.js page data and schema.org scholarship/grant types (WJ-698)
- ✅ Scholarships & Projects: Opportunities for Africans and Mladiinfo feeds, HackerEarth hackathons as live sources (WJ-529)
- ✅ Gateway: Scholarships listings with no provider kept as "Provider not stated" (WJ-699)
- ✅ Scholarships & Projects: Buddy4Study added as a paused gateway crawl (WJ-530)
- ✅ Gateway collection fits its call; Find refreshes so fixed descriptions show (WJ-700)
- ✅ A "ran recently" collection still refreshes a stale Find (WJ-701)
- ✅ Internships: Idealist and WayUp internship crawls (paused until activated) and ReliefWeb internships (needs its free app name) (WJ-582)
- ✅ impact.com site verification meta tag (WJ-702)
- ✅ impact.com verification tag uses value= (WJ-703)
- ✅ Admin → Keys: Test each saved key (WJ-704)
- ✅ Jooble key Test sends a real search word (WJ-705)
- ✅ Kaggle API token (KGAT_) on Admin → Keys with Test (WJ-706)
- ✅ Scholarships & Projects: Kaggle source uses the new API token, or the older username + key (WJ-531)
- ✅ Admin → Keys: old Kaggle username + key fields hidden (WJ-707)
- ✅ Teaching: jobs.ac.uk and EdJoin crawl sources fixed and found listings within 20 s (WJ-566)
- ✅ Import failures explained in words; crawl tests fit the import job (WJ-708)
- 2026-11-05 Talent & Services: Houzz and WedMeGood refused from our server, recorded and put to the owner (WJ-598)
- ✅ Import: a site refusing its robots.txt reads "Site refused us" (WJ-709)
- 🟡 Therapists: CQC and NHS key slots and owner decisions added; fetchers wait for the API documentation (WJ-605)
- ✅ Events: OpenAgenda (needs a key) and TheSportsDB fixtures added as sources (WJ-730)
- ✅ Teaching: more-sources pass; Norway NAV token decision added to Setup to-do (WJ-567)
- ✅ Buy, Sell & Rent: Flipkart and eBay sources (keys on Admin → Keys with Test, Needs setup until set), foreign-currency prices as stated (WJ-623)
- ✅ Events: Hasgeek's event pages are read again — the crawler asks for pages as HTML, not JSON (WJ-579)
- ✅ Gateway asks for */* on feeds and HTML on pages: EdJOIN and Hasgeek read again (WJ-710)
- 2026-11-05 Talent & Services: business-listing APIs researched, none built, licence question put to the owner (WJ-599)
- ✅ Scholarships & Projects: Buddy4Study crawl reads the newest pages and finds current listings (WJ-532)
- ✅ Internships: UK apprenticeships from Find an apprenticeship (DfE API v2; needs its free key) (WJ-583)
- ✅ Jobs: We Work Remotely's gateway source reads its 11 category feeds, each under the gateway's size limit (WJ-549)
- ✅ Jobs: Recruitee and Personio career sites (European employers); NAV and NLx on the owner's Setup to-do (WJ-550)
- ✅ Teaching: school boards on Recruitee and Personio added as sources (WJ-568)
- ✅ Internships: internships and working-student roles from Personio and Recruitee career sites (WJ-584)
- ✅ Jobs: job type read from underscore and hyphen spellings such as "working_student" and "FULL_TIME" (WJ-551)
- ✅ Admin → Keys can test the Find an apprenticeship key (WJ-585)
- ✅ Scholarships & Projects: Simpler.Grants.gov and clist.by programming contests added (Needs setup until their keys are set) (WJ-533)
