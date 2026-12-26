#!/usr/bin/env node
/**
 * Waits until the test site shows the version just put there: SMOKE_URL's /api/version answers SMOKE_VERSION.
 * Stops at once when Vercel says it couldn't build it, for example because the test database misses a migration.
 */
import { identityHeaders } from "./identity.mjs";

const { SMOKE_URL: site, SMOKE_VERSION: sha, GITHUB_API_URL: api, GITHUB_REPOSITORY: repo, GITHUB_TOKEN: key } = process.env;
const LIMIT_S = 25 * 60;
const fail = (why) => {
  console.error(`::error::${why}`);
  process.exit(1);
};

let last = "nothing";
for (const from = Date.now(); Date.now() - from < LIMIT_S * 1000; await new Promise((r) => setTimeout(r, 15_000))) {
  const res = await fetch(new URL("/api/version", site), { headers: await identityHeaders(), redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const { version } = res?.ok ? await res.json().catch(() => ({})) : {};
  last = version ?? (res ? `status ${res.status}` : "nothing");
  if (version?.length === 12 && sha.startsWith(version)) {
    console.log(`The test site shows ${version} after ${Math.round((Date.now() - from) / 1000)} seconds`);
    process.exit(0);
  }
  const said = await fetch(`${api}/repos/${repo}/commits/${sha}/status`, { headers: { authorization: `Bearer ${key}` } }).then((r) => (r.ok ? r.json() : null), () => null);
  if (said?.statuses.some((s) => s.context === "Vercel" && ["failure", "error"].includes(s.state)))
    fail("Vercel couldn't build the version for the test site. A database change that hasn't been run on the test database stops it: the build log names it.");
}
fail(`The test site didn't show the new version within ${LIMIT_S / 60} minutes (it answered: ${last}).`);
