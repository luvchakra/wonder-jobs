# What runs where, and why

Pull requests merge automatically once CI is green (CLAUDE.md), so CI must be fast and must never be
flaky. The slow, browser-driven suite runs every night instead. Timings come from real runs; see
`docs/performance.md`.

| Where | What | How long | Gates the merge? |
|---|---|---|---|
| Pull request, code changed | Side by side: **Checks** (lint on the changed files, types, build, dependency audit, leaked keys; one machine), **Unit tests** (every one, in two halves) and **Stored data** → `CI` | ~1 min | Yes, `CI` |
| Pull request that changes `package.json`, the lockfile, `tsconfig`, test/lint/build config or CI files, or deletes a file under `apps/web` | The same, with the **whole** lint | ~1 min | Yes, `CI` |
| Pull request, docs/Markdown only | The leaked-key scan and Stored data | ~15 s | Yes, `CI` |
| Push to `main` (a merge) | On one machine: the whole lint, types, build and audit, saving the caches PRs restore; then every unit test, because two PRs that each passed can clash once both are merged | ~2 min | No (already merged) |
| Nightly, 03:00 IST, on `main` | The whole Playwright suite (desktop Chromium + Pixel 7) in two parallel parts (below) | ~10 min | No, but a red nightly blocks other merges (below) |
| Release, every new version of `main` | The read-only checks in `apps/web/smoke` on the live site. When the owner switches the automatic tests on (WonderApps' CI/CD page): also every unit test, the nightly's `local` and `signed-in` parts, and the test site (`docs/RELEASES.md`) | ~2 min; ~25 min with the tests | No. The tests hold a release only when the owner switched that on |
| By hand | Actions → **E2E nightly** → Run workflow: any branch, optionally only some spec files | depends | No |

There is **no E2E on pull requests**.

Why the build stays on pull requests: a merge deploys straight to production, and a broken build there
costs a deployment slot and leaves `main` red. With the cache it takes under ten seconds.

`CI` fails when any job failed, was cancelled or was skipped. To add a short check, add it to Checks, not a job of its own:
all the owner's repositories share twenty machines.

## The nightly (`.github/workflows/e2e-nightly.yml`)

- **Two parts, in parallel, and a third started by hand:**
  - `local`: every spec against a fresh local build with no Supabase (demo journeys, the WorksLake admin
    portal, which only opens without real auth, the browser helper, résumé templates…).
  - `signed-in`: `auth`, `jobslake`, `help-access`, `hiring`, `network`, `portfolio`, `real-account`, `sign-in-email` and `sign-out` (some also run in `local`,
    with no-auth browsers) against a fresh local build and a **throwaway database**: a local Supabase (Postgres, sign-in, data API)
    started in Docker on the runner from `apps/web/supabase/config.jsonc` and every migration in order. It is free, needs no secret and
    is gone with the runner. A migration that can't build the schema from nothing fails this part.
  - `production`: `real-account.spec.ts`, `lesson-player.spec.ts` and `portfolio.spec.ts` against the live site. Never scheduled; see
    "The live site" below.
  In the local part, `modules.spec.ts` takes a listing through every module but Jobs with two accounts (post, find, save,
  respond, answer), `pages.spec.ts` opens every page under `src/app` in the three looks on desktop and phone (a new page is
  covered the day it's added; one with a `[parameter]` needs an example in its `EXAMPLES`), and `feedback.spec.ts` covers
  Send feedback and the admin's inbox.
- **Fresh build:** `playwright.config.ts` builds the app (`next build && next start`) before the run; no
  build cache is restored.
- **Clean start:** the signed-in part's database is new every run. The WorksLake admin journeys, the only ones that change a shared
  setting (sources), run only against a server without Supabase Auth, where that state lives in memory and dies with the server.
- **The live site, by hand only** (owner, 2026-12-24: tests no longer touch the live database): Run workflow with "live" ticked adds the
  `production` part. It creates `wj-e2e-*@example.com` accounts in the live database and deletes them, so run it only when the owner asked.
  It checks what no local build can: the deployment has its push and AI keys, real course videos play, and the live database has the
  tables the portfolio needs. It alone gets the `E2E_SUPABASE_*` secrets and `E2E_ALLOW_PRODUCTION=true`; everywhere else
  `e2e/fixtures/auth.ts` refuses the live project. Its global setup (`apps/web/e2e/cleanup.ts`) first deletes `wj-e2e-*` accounts
  and test sources older than two hours that an earlier run left there.
- **Time budget:** each part has a budget (30 min today). When it runs out Playwright stops starting tests
  and still writes its reports, so the summary lists what didn't run instead of the job being killed.
- **Retries:** one. A test that passes only on retry is reported as **flaky** and fails the nightly, so it
  gets a root cause.
- **Summary:** the run page shows passed / failed / flaky / not run / skipped, each bad test by name, and
  the time per spec file (`apps/web/e2e/summary.mjs`).
- **Artifacts:** the HTML report, traces, screenshots and videos of failed attempts, and
  `e2e-results.json`, kept 14 days.
- **Alert:** a failed, flaky or cut-short run opens the issue "E2E nightly failing", or comments on it.
- **Splitting further:** the whole suite is about 11 min of test time on 2 workers. If a part would pass
  ~30 minutes, split it in `matrix.part`. Give the slowest spec files parts of their own and balance by
  the per-spec times in the run summary, not by file count. Slowest today: outcome-journeys 221 s,
  jobs-apply 120 s, resume-templates 106 s, golden-journeys 100 s, jobslake 73 s, install-banner 26 s,
  auth 25 s (measured 2026-10-15).

Start it by hand: GitHub → Actions → **E2E nightly** → **Run workflow** → pick the branch → optionally
enter spec files, e.g. `e2e/auth.spec.ts e2e/jobs-apply.spec.ts`.

## Rules

- Never skip, disable or delete a test to make CI or the nightly green.
- A red nightly is fixed before other work merges. Find the root cause; "flaky" is not one.
- Before merging something risky (sign-in, permissions, database migrations, payments, a new
  cross-feature flow), run the affected specs locally (below) or start the nightly on the branch.

## E2E on your machine

From `apps/web`, against a fresh local production build (Playwright builds and starts it on port 3211):

```bash
npx playwright install chromium          # once (or set PW_CHROMIUM_PATH to an existing Chromium)
npm run e2e -- e2e/auth.spec.ts e2e/jobs-apply.spec.ts --project=chromium
```

Leave out the spec files to run everything. Signed-in specs need a database: start the same throwaway one the nightly uses (Docker,
[Supabase CLI](https://github.com/supabase/cli/releases) 3.8.0), and stop it with `supabase stop --no-backup`:

```bash
supabase start
eval "$(supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)=')"
export NEXT_PUBLIC_SUPABASE_URL=$API_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY=$SECRET_KEY
```

Pointed at the live project they report BLOCKED. `npx playwright show-report` opens the report.
