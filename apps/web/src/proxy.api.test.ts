import { describe, expect, it, vi } from "vitest";
import { unstable_doesMiddlewareMatch as matches } from "next/experimental/testing/server";
import { isCrossSiteMutation } from "@/lib/csrf";

vi.mock("@/server/session", () => ({ readStoredSession: () => null, isExpired: () => false, refreshStoredSession: async () => null, verifyAccessToken: async () => null }));
import { config } from "./proxy";

const HOST = "works.example";
const runs = (path: string, headers: Record<string, string> = {}, cookies: Record<string, string> = {}) => matches({ config, url: `https://${HOST}${path}`, headers, cookies, nextConfig: {} });

describe("where the proxy runs on the API (WJ-1749)", () => {
  it("runs wherever the cross-site check would refuse", () => {
    const some = <T,>(...v: T[]) => v;
    let refused = 0;
    for (const method of ["POST", "PUT", "PATCH", "DELETE"])
      for (const origin of some(undefined, `https://${HOST}`, "https://evil.example", "null", "junk", ""))
        for (const site of some(undefined, "same-origin", "same-site", "cross-site", "none"))
          for (const authorization of some(undefined, "Bearer x")) {
            const headers = Object.fromEntries(Object.entries({ origin, "sec-fetch-site": site, authorization }).filter((e): e is [string, string] => e[1] !== undefined));
            if (!isCrossSiteMutation(method, new Headers(headers), HOST)) continue;
            refused++;
            for (const path of ["/api/state", "/api/jobs/search", "/api/cron/reminders", "/api/easy-apply"]) expect(runs(path, headers), `${path} ${JSON.stringify(headers)}`).toBe(true);
          }
    expect(refused).toBeGreaterThan(20);
  });

  it("stays out of reads, scheduled jobs, webhooks and images", () => {
    expect(runs("/api/state", { "sec-fetch-site": "same-origin" })).toBe(false);
    expect(runs("/api/version")).toBe(false);
    expect(runs("/api/health")).toBe(false);
    expect(runs("/api/cron/hourly/4", { authorization: "Bearer secret" })).toBe(false);
    expect(runs("/api/company-logo", { origin: "https://evil.example" })).toBe(false);
  });

  it("recognises a member on a shared video, and isn't run for a visitor there", () => {
    expect(runs("/s/skillup/iam-season-1--1-2", {}, { wj_user: "u1" })).toBe(true);
    expect(runs("/s/skillup/iam-season-1--1-2")).toBe(false);
    expect(runs("/s/skillup/iam-season-1--1-2/opengraph-image", {}, { wj_user: "u1" })).toBe(false);
  });

  it("still guards every page that needs an account", () => {
    for (const path of ["/app", "/app/jobs", "/app/m/events", "/onboarding", "/start", "/help", "/platform/jobs-lake", "/receipt/x", "/sign-in"]) expect(runs(path), path).toBe(true);
  });
});
