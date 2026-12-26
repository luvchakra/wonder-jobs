import { describe, expect, it, vi } from "vitest";
import { checkLiveMigrations } from "../../../scripts/check-live-migrations.mjs";

const env = { VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://db.example.com", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test" };
const files = ["0001_a.sql", "0002_b.sql"];
const answers = (names: string[], status = 200) => vi.fn(async () => new Response(JSON.stringify(names.map((name) => ({ name }))), { status }));

describe("a release waits for its database changes", () => {
  it("stops, naming the migration that hasn't been run", async () => {
    const r = await checkLiveMigrations({ env, files, fetcher: answers(["0001_a.sql"]) });
    expect(r.ok).toBe(false);
    expect(r.message).toContain("0002_b.sql");
    expect(r.message).not.toContain("0001_a.sql");
  });

  it("goes on when every migration is recorded", async () => {
    expect((await checkLiveMigrations({ env, files, fetcher: answers(files) })).ok).toBe(true);
  });

  it("goes on, saying so, when the database can't be read", async () => {
    for (const fetcher of [answers([], 503), answers([]), vi.fn(async () => Promise.reject(new Error("offline")))]) {
      const r = await checkLiveMigrations({ env, files, fetcher });
      expect(r.ok).toBe(true);
      expect(r.message).toContain("WARNING");
    }
  });

  it("asks the test database before a version goes to the test site", async () => {
    const r = await checkLiveMigrations({ env: { ...env, VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "test" }, files, fetcher: answers(["0001_a.sql"]) });
    expect(r.ok).toBe(false);
    expect(r.message).toContain("run on the test database: 0002_b.sql");
  });

  it("asks nothing for any other build", async () => {
    const fetcher = answers([]);
    expect((await checkLiveMigrations({ env: { ...env, VERCEL_ENV: "preview" }, files, fetcher })).ok).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
