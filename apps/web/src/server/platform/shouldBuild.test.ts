// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Vercel's "Ignored Build Step": 0 skips the build, 1 builds. A wrong skip would keep a change off the site. */
const script = resolve(process.cwd(), "../../scripts/vercel-should-build.sh");
let repo: string;
const git = (args: string[], env = {}) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8", env: { ...process.env, ...env } }).trim();
const commit = (file: string, at?: string) => {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), String(Math.random()));
  git(["add", "-A"]);
  git(["commit", "-qm", "x (#1)"], at ? { GIT_COMMITTER_DATE: at } : {});
  return git(["rev-parse", "HEAD"]);
};
const builds = (prev: string, head: string, env = {}) => spawnSync("bash", [script], { cwd: repo, env: { PATH: process.env.PATH, VERCEL_ENV: "production", VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head, ...env } as unknown as NodeJS.ProcessEnv }).status === 1;

describe("which merges are built", () => {
  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), "should-build-"));
    git(["init", "-q"]);
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it.each(["docs/RELEASES.md", "CLAUDE.md", ".github/workflows/ci.yml", "apps/web/e2e/pages.spec.ts", "apps/web/smoke/site.ts", "apps/web/playwright.smoke.config.ts", "apps/web/src/lib/a.test.ts", "scripts/release.mjs"])("skips %s", (file) => {
    const before = commit("apps/web/src/base.ts");
    expect(builds(before, commit(file))).toBe(false);
  });

  it.each(["apps/web/src/lib/a.ts", "apps/web/supabase/migrations/0001_a.sql", "apps/web/vercel.json", "apps/web/src/content/a.md", "apps/web/scripts/check-live-migrations.mjs", "apps/data-gateway/sources/a.json", "package-lock.json"])("builds %s", (file) => {
    const before = commit("docs/base.md");
    expect(builds(before, commit(file))).toBe(true);
  });

  it("builds a page change whose own build was dropped, when docs follow it", () => {
    const before = commit("docs/base.md");
    commit("apps/web/src/lib/b.ts");
    expect(builds(before, commit("docs/after.md"))).toBe(true);
  });

  it("builds on any doubt: the version built last is unknown, or nothing changed", () => {
    const head = commit("docs/c.md");
    expect(builds("", head)).toBe(true);
    expect(builds("0".repeat(40), head)).toBe(true);
    expect(builds(head, head)).toBe(true);
  });

  it("builds a redeploy of an older commit, but the release's own question isn't one", () => {
    const before = commit("docs/base.md");
    const old = commit("docs/d.md", new Date(Date.now() - 3_600_000).toISOString());
    expect(builds(before, old)).toBe(true);
    expect(builds(before, old, { RELEASE_CHECK: "1" })).toBe(false);
  });
});
