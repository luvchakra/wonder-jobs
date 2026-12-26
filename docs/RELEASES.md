# Releases: from a merge to the live site

Every merge to `main` goes through five stages and goes live by itself when they pass (owner, 2026-12-26). Each go-live
has a change request (`CHG-12`) on the WonderApps portal, private, with its tickets, version number, test results and
history. The pipeline is shared by all the apps; the portal's side and its rules are in the `wonder-apps` repository,
`docs/releases.md`.

| Stage | What happens | Where |
|---|---|---|
| Checks | Lint, types, unit tests, build and the leaked-key scan on the pull request | `ci.yml` |
| Test site | Every unit test; the version is put on `test.works.wonderapps.biz`, which has its own test database, and `apps/web/smoke` runs there. Test data only | `release.yml` |
| Final check | Vercel has built the exact version that will go live but keeps it off the live address. `apps/web/smoke` runs against it | `release.yml` |
| Go live | The commit status "Release gate" turns green and Vercel switches the live address | `release.yml` |
| Live check | `apps/web/smoke` against `works.wonderapps.biz`. Then the tickets are closed | `release.yml` |

A failure stops the change; before the fourth stage the live site is untouched.

**The whole browser suite** runs for each version too, on builds of its own with databases that exist only for the run.
By default it runs beside the release (`release-browser.yml`, a workflow of its own, so the next release isn't kept
waiting either): nothing waits for it, and a failure opens the issue "E2E nightly failing" (owner,
2026-12-27: "keep the test blocking release a configuration that i can change in platform admin, by default keep it off").
When the portal's switch "Browser tests can stop a release" is on, it is part of the test stage instead. `release.yml`
reads the switch as `BROWSER_TESTS`, which `scripts/release.mjs` writes once the portal offers it; until then it is off.
A test that passes on its second try is let through, and the nightly still reports it as flaky.

## What a pull request says

- `Fixes WORKS-<n>` closes that ticket once the change is live. `Refs WORKS-<n>` only comments on it.
- `Founder check:` followed by steps, one per line, holds the change for the owner's answer after its tests. Use it for
  prices, legal text, public numbers, and anything only a person can judge.
- Ticket numbers only, never ticket text: the repository and its logs are public.

A change also waits when a migration can lose or break stored data (drop, truncate, delete, rename, change of type,
`not null`). An approved change goes live at the next run of `release-approved.yml`, which GitHub can start hours late.
One-click rollback and at-once approvals need a hosting key, which the owner hasn't approved for this app.

## Database changes

Add first, remove in a later release, so the version before keeps working. Before merging, run the migration on the live
**and** the test database and add its name to `public._wonderjobs_migrations` in both. Each build asks its own database
(`apps/web/scripts/check-live-migrations.mjs`) and stops when a name is missing.

## The test site

The pipeline writes the `test` branch, which Vercel builds for the test site: a commit with exactly the version's files
and `apps/web/.release`, which names the version. `.github` there stays as it was, because a workflow may not change
workflows. Whatever was on the test site is replaced, so nobody else writes to that branch.

People still meet Vercel's sign-in there. The checks get past it with a token GitHub signs for that run
(`apps/web/smoke/identity.mjs`), accepted by Vercel's Trusted Sources for
`release.yml` on this repository's `main` only. Renaming that file means changing the rule there. No key is stored.

## Adding a check

`apps/web/smoke` runs on the live site too, so it only reads: no sign-in, nothing sent, nothing saved. Anything more
belongs in `apps/web/e2e`.

## When it is stuck

- **A new version isn't going live.** The "Release gate" status on the commit says why. Pending: tests are running, or it
  waits for an answer. Missing: `release.yml` didn't start (run it by hand with the commit and the address Vercel gave
  the build), or a newer version is carrying this one.
- **Several merges at once** are tested one at a time; if more wait, only the newest runs and carries the others.
- **Only docs changed:** Vercel builds nothing, so there is no release.
- **The portal is down.** Vercel → wonder-jobs → Deployments → the version → Promote. This skips the gate: emergencies only.
