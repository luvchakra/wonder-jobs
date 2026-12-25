import { afterEach, describe, expect, it, vi } from "vitest";
import { DOWN_RETRY_MS, planSearch, type PlannableSource } from "@/domain/jobslake/planner";
import type { SourceHealth } from "@/domain/jobslake/health";
import { SOURCE_FETCHERS } from "@/server/jobs/providers";
import { fetchAtsBoards } from "./ats";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const lever = (slug: string) => ({ platform: "lever" as const, slug, company: slug, domain: `${slug}.com` });
const posting = (slug: string) => [{ id: `${slug}-1`, text: "Product Manager", hostedUrl: `https://jobs.lever.co/${slug}/1`, applyUrl: `https://jobs.lever.co/${slug}/1/apply`, createdAt: Date.now(), categories: { location: "Bengaluru, India" }, descriptionPlain: "Own the roadmap." }];

describe("one slow career site", () => {
  it("costs only its own jobs", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((url: string) => (url.includes("slowco") ? new Promise(() => undefined) : Promise.resolve(new Response(JSON.stringify(posting("quickco")), { status: 200 })))));
    const search = fetchAtsBoards([lever("quickco"), lever("slowco")], { query: "product manager", locations: [] });
    await vi.advanceTimersByTimeAsync(8_000);
    const r = await search;
    expect(r.jobs.map((j) => j.company)).toEqual(["quickco"]);
    expect(r.failures).toEqual([{ slug: "slowco", message: "No response within 8s" }]);
  });
});

describe("a source that is down", () => {
  const src = { id: "lever", name: "Lever", status: "active", available: true, geography: ["global"] } as unknown as PlannableSource;
  const now = Date.parse("2026-12-25T12:00:00Z");
  const planned = (minutesAgo: number) =>
    planSearch({ searchMode: "balanced", query: { text: "product manager", locations: [] } } as never, [src], { lever: { state: "down", lastRunAt: new Date(now - minutesAgo * 60_000).toISOString(), successRate: 0.7, retrieved: 0, valid: 0 } as SourceHealth }, now).waves.flat().map((p) => p.id);

  it("is left alone for a while, then asked again, so it can be seen to be back", () => {
    expect(planned(5)).toEqual([]);
    expect(planned(DOWN_RETRY_MS / 60_000 + 1)).toEqual(["lever"]);
  });
});

describe("a source whose every request fails", () => {
  it("is an error, never “no jobs”", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("gone", { status: 404 })));
    for (const id of ["themuse", "himalayas", "himalayas_parttime"]) await expect(SOURCE_FETCHERS[id].fetch({ query: `designer ${id}`, locations: [] })).rejects.toThrow(/404/);
  });

  it("still gives what it has when only some requests fail", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("offset=0") ? new Response(JSON.stringify({ jobs: [] }), { status: 200 }) : new Response("no", { status: 500 }))));
    await expect(SOURCE_FETCHERS.himalayas.fetch({ query: "partial", locations: [] })).resolves.toEqual([]);
  });
});
