# Releases: from a merge to the live site

Every merge to `main` goes live by itself as soon as Vercel has built it (owner, 2026-12-27). The release
starts at the merge, beside that build, so the wait is the build alone. Each release is on the
WonderApps portal, private, with its tickets, version number, results and history. The pipeline is shared by all the apps;
the portal's side and its rules are in the `wonder-apps` repository, `docs/releases.md`.

**The automatic tests are off until the owner switches them on** (owner, 2026-12-27: "automatic test requirement should be
switched off right now. It should be a configuration ... for each application"). The switches are on the portal's CI/CD
page, never here. The workflows ask the portal each time:

| Switches | What happens |
|---|---|
| Tests off (now) | The version goes live once it is built. Then the short live check |
| Tests on, not holding | The same, and the tests below run beside the live version. A failure is recorded and the owner is told |
| Tests on, may stop a release | The tests and the final check must pass before it goes live |

| Stage | What happens | Where |
|---|---|---|
| Checks | Lint, types, unit tests, build and the leaked-key scan on the pull request, whatever the switches say | `ci.yml` |
| Tests | Every unit test; the whole browser suite, on builds of its own with databases that exist only for the run; the version on `test.works.wonderapps.biz`, which has its own test database, with `apps/web/smoke`. Test data only | `release.yml` when they hold a release, else `release-tests.yml` |
| Final check | `apps/web/smoke` on the exact version that will go live, at its private address. Only when tests hold a release | `release.yml` |
| Go live | The commit status "Release gate" turns green and Vercel switches the live address | `release.yml` |
| Live check | `apps/web/smoke` against `works.wonderapps.biz`. It stops nothing | `release-tests.yml` |

These hold a release whatever the switches say: a failed build, and a database change that can lose stored data. Nothing
else asks the owner (owner, 2026-12-27: "remove all these dependencies on me, unless it can destroy the website").
A browser test that passes on its second try counts as passed here; the nightly still reports it.

`release.yml` starts at the merge itself. When tests may stop a release it leaves again, because they need the built
version's address, and `release-start.yml` starts it once Vercel says the version is ready. Every regular look of
`release-approved.yml` also starts a release, or the check beside one, that nothing else started. Nothing may wait only for a
signal: give every wait a second way to go on, a time limit and an alert.

## What a pull request says

- `Fixes WORKS-<n>` closes that ticket once the change is live. `Refs WORKS-<n>` only comments on it.
- `Founder check:` followed by steps, one per line, is a note for the owner on the change request. It holds nothing.
- Ticket numbers only, never ticket text: the repository and its logs are public.

One-click rollback and at-once approvals need a hosting key, which the owner hasn't approved for this app. An approval is
picked up at the next run of `release-approved.yml`, which GitHub can start hours late.

## Database changes

Add first, remove in a later release, so the version before keeps working. Before merging, run the migration on the live
**and** the test database and add its name to `public._wonderjobs_migrations` in both. Each build asks its own database
(`apps/web/scripts/check-live-migrations.mjs`) and stops when a name is missing.

**A migration that can lose stored data needs the owner's yes first:** drop, truncate, delete, rename, a change of type,
`set not null`, or overwriting values already there. There are no backups. Open the pull request first. Its check **Stored data** is red until the owner says yes
in the portal, and it fails `CI`, so GitHub won't merge it. Until it is green, don't run the SQL on the live database, by
hand either: nothing technical stops that. Then, in this order:

1. The owner says yes in the portal. The check runs again by itself, or re-run the failed job.
2. Run the migration on the live and the test database and record its name.
3. Merge. Leave auto-merge off until then, or the merge comes before the SQL and the build stops.

Editing the file asks again. Migrations that only add things need no answer.

It also asks about an `update`, an upsert (`insert ... on conflict do update`) or a `merge` that overwrites values already
there. It looks into `do` blocks, functions that the same file creates and runs, and SQL written as text inside them.
**It can't see what a function already in the database does,** or SQL put together from what a table holds. When a migration
calls such a function, read the function. If it could change or remove stored rows, say so in the pull request and treat the
migration as one that can lose stored data: auto-merge off, and neither merged nor run on the live database until the owner
has said yes, on a card in this project, because the portal doesn't ask about it.

## The test site

`release-test-site.yml` writes the `test` branch, which Vercel builds for the test site: a commit with exactly the version's files
and `apps/web/.release`, which names the version. `.github` there stays as it was, because a workflow may not change
workflows. Whatever was on the test site is replaced, so nobody else writes to that branch.

It is updated as part of the tests, so **while they are off the test site stays on the version it had**. To put one there to
look at: Actions → Release test site → Run workflow, with the commit.

People still meet Vercel's sign-in there. The checks get past it with a token GitHub signs for that run
(`apps/web/smoke/identity.mjs`), accepted by Vercel's Trusted Sources for
`release.yml` and `release-tests.yml` on this repository's `main` only. Renaming either means changing the rule there. No key is stored.

## Adding a check

`apps/web/smoke` runs on the live site too, so it only reads: no sign-in, nothing sent, nothing saved. Anything more
belongs in `apps/web/e2e`.

## When it is stuck

- **A new version isn't going live.** The "Release gate" status on the commit says why. Pending: tests are running, or it
  waits for an answer. Missing: `release.yml` hasn't started (`release-start.yml` starts it once the version is built; or run it by
  hand with the commit), or a newer version is carrying this one.
- **Several merges at once** are released one at a time; if more wait, only the newest runs and carries the others.
- **Only docs changed:** Vercel builds nothing, so there is no release.
- **The portal is down.** Vercel → wonder-jobs → Deployments → the version → Promote. This skips the gate: emergencies only.
