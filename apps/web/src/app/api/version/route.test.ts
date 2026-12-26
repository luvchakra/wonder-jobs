import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

describe("the version address", () => {
  it("gives the first 12 characters of the commit, never cached", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef0123456789abcdef01234567");
    const res = GET();
    expect(await res.json()).toEqual({ version: "0123456789ab" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("says local when there is no commit", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "");
    expect(await GET().json()).toEqual({ version: "local" });
  });
});
