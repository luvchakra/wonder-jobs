import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "@/domain/jobs/types";
import type { CanonicalOpportunity } from "@/domain/jobslake/protocol";

const connector = vi.fn();
vi.mock("./registry", async (orig) => {
  const real = await orig<typeof import("./registry")>();
  return { ...real, runConnector: (...a: unknown[]) => connector(...a), isAvailable: async () => true };
});

import { __MemoryStore, __setJobsLakeStore, jobsLakeStore } from "./store";
import { search } from "./core";
import { BUILTIN_SOURCES, listSources, PARTNERSHIP_SOURCES } from "./registry";
import { parseSearchRequest } from "./service";
import type { SourceRecord } from "./types";

const LONG = "We are hiring an experienced leader to build our identity platform. You will own strategy, roadmap and delivery across teams, partner with security engineering, and grow a world class organization serving millions of customers every single day.";
const job = (over: Partial<Job> = {}): Job => ({ id: "careers_1", sourceId: "careers", externalId: "gh:acme:1", title: "Senior Director, Identity Security", company: "Acme", location: "Bengaluru, India", country: "IN", workMode: "hybrid", currency: "INR", postedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), observedAt: new Date().toISOString(), description: LONG, requirements: [], niceToHave: [], skills: [], seniority: "director", industry: "Technology", applyUrl: "https://boards.greenhouse.io/acme/jobs/1", applyPath: "employer_site", onEmployerSite: true, repostCount: 0, tags: [], ...over });
const opp = (id: string): CanonicalOpportunity => ({ id, title: id, employer: { name: "Acme" }, postedAt: null, freshness: { lastObservedAt: new Date().toISOString(), ageDays: 0 }, sourceRecords: [{ sourceId: "greenhouse", legacyJobId: `legacy_${id}`, canonical: true }] }) as unknown as CanonicalOpportunity;
const req = (over: Record<string, unknown> = {}) => ({ query: { text: "identity security", locations: [] as string[] }, searchMode: "balanced" as const, limit: 100, ...over });

beforeEach(() => {
  __setJobsLakeStore(new __MemoryStore());
  connector.mockReset();
});
afterEach(() => __setJobsLakeStore(undefined));

describe("WorksLake per-module datasets (WonderWorks)", () => {
  it("every built-in source feeds Jobs, so Jobs' sources are exactly today's", async () => {
    for (const s of [...BUILTIN_SOURCES, ...PARTNERSHIP_SOURCES]) expect(s.module).toBe("jobs");
    expect((await listSources()).map((s) => s.id)).toEqual([...BUILTIN_SOURCES, ...PARTNERSHIP_SOURCES].map((s) => s.id));
    expect(await listSources("jobs")).toEqual(await listSources());
  });

  it("a module's sources are its own: Jobs never lists another module's, and another module never lists Jobs'", async () => {
    const store = jobsLakeStore();
    // Marketplace's only built-in is its own WonderWorks listings; every other module's built-ins are covered by its own tests.
    expect((await listSources("marketplace")).map((s) => s.id)).toEqual(["mkt_wonderworks", "mkt_flipkart", "mkt_ebay"]);
    const intern = { ...BUILTIN_SOURCES[0], id: "market_board", builtin: false, module: "marketplace" } as SourceRecord;
    const added = { ...BUILTIN_SOURCES[0], id: "jobs_added", builtin: false } as SourceRecord;
    await store.putSource(intern);
    await store.putSource(added);
    const jobs = (await listSources()).map((s) => s.id);
    expect(jobs).toContain("jobs_added");
    expect(jobs).not.toContain("market_board");
    expect((await listSources("marketplace")).map((s) => s.id)).toEqual(["mkt_wonderworks", "mkt_flipkart", "mkt_ebay", "market_board"]);
    expect((await listSources("events")).map((s) => s.id)).not.toContain("market_board");
  });

  it("warm-pool postings: Jobs never reads another module's, and no module reads Jobs'", async () => {
    const store = jobsLakeStore();
    await store.upsertOpportunities([opp("opp_jobs")]);
    await store.upsertOpportunities([opp("opp_intern")], "internships");
    expect((await store.listOpportunities()).map((o) => o.id)).toEqual(["opp_jobs"]);
    expect((await store.listOpportunities({ module: "internships" })).map((o) => o.id)).toEqual(["opp_intern"]);
    expect(await store.getOpportunity("opp_intern")).toBeUndefined();
    expect(await store.getOpportunity("legacy_opp_intern")).toBeUndefined();
    expect(await store.getOpportunity("opp_jobs", "internships")).toBeUndefined();
    expect(await store.getOpportunity("legacy_opp_jobs", "internships")).toBeUndefined();
    expect((await store.getOpportunity("opp_jobs"))?.id).toBe("opp_jobs");
    expect((await store.getOpportunity("opp_intern", "internships"))?.id).toBe("opp_intern");
  });

  it("a module's search asks none of Jobs' sources and writes nothing into Jobs' pool; Jobs' search is unchanged", async () => {
    connector.mockResolvedValue({ jobs: [job()], warnings: [] });
    const { response } = await search(req({ module: "marketplace" }), { trigger: "search" });
    // Only Marketplace's own sources are asked (the mock answers them), never one of Jobs'.
    expect(connector.mock.calls.map((c) => (c[0] as SourceRecord).id).sort()).toEqual(["mkt_ebay", "mkt_flipkart", "mkt_wonderworks"]);
    expect(response.sources.map((s) => s.sourceId).sort()).toEqual(["mkt_ebay", "mkt_flipkart", "mkt_wonderworks"]);
    expect(await jobsLakeStore().listOpportunities()).toEqual([]);
    expect((await jobsLakeStore().listOpportunities({ module: "marketplace" })).length).toBeGreaterThan(0);
    connector.mockClear();

    const jobsRun = await search(req(), { trigger: "search" });
    expect(connector).toHaveBeenCalled();
    expect(jobsRun.response.results.length).toBeGreaterThan(0);
  });

  it("the API takes a module, defaults to Jobs, and refuses one the registry doesn't know", () => {
    const base = { query: { text: "design" } };
    expect(parseSearchRequest(base)).toMatchObject({ ok: true, value: { query: { text: "design" } } });
    expect(parseSearchRequest(base).ok && (parseSearchRequest(base) as { value: { module?: string } }).value.module).toBeUndefined();
    expect(parseSearchRequest({ ...base, module: "internships" })).toMatchObject({ ok: true, value: { module: "internships" } });
    expect(parseSearchRequest({ ...base, module: "dating" })).toMatchObject({ ok: false, status: 400 });
  });
});

describe("a search without words", () => {
  it("shows the module's latest stored listings without asking any source, and never a banned company's", async () => {
    const { __MemoryCompanies, __setCompanyStore, recordCompanies, adminBan } = await import("./companies");
    __setCompanyStore(new __MemoryCompanies());
    connector.mockResolvedValue({ jobs: [job(), job({ id: "careers_2", externalId: "gh:beta:2", company: "Beta Labs", title: "Head of Identity Security", applyUrl: "https://boards.greenhouse.io/beta/jobs/2" })], warnings: [] });
    const first = await search(req({ module: "marketplace" }), { trigger: "search" });
    expect(first.response.results.length).toBe(2);
    connector.mockClear();

    const latest = await search(req({ module: "marketplace", query: { text: "", locations: [] } }), { trigger: "search" });
    expect(connector).not.toHaveBeenCalled();
    expect(latest.response.results.map((o) => o.employer.name).sort()).toEqual(["Acme", "Beta Labs"]);
    expect(latest.response.sources[0]).toMatchObject({ sourceId: "mkt_wonderworks", outcome: "ok", message: "Latest stored listings" });
    // Jobs' pool is untouched by another module's latest listings.
    expect((await search(req({ query: { text: "", locations: [] } }), { trigger: "search" })).response.results).toEqual([]);

    // A banned company's listings leave the latest too (matched by name when the listing names no domain).
    await recordCompanies(first.response.results.map((o) => ({ ...o, employer: { ...o.employer, domain: o.employer.name === "Beta Labs" ? "betalabs.io" : "acme.com" } })));
    expect((await adminBan("betalabs.io", { ban: true, reason: "fake roles" }, "admin")).ok).toBe(true);
    const after = await search(req({ module: "marketplace", query: { text: "", locations: [] } }), { trigger: "search" });
    expect(after.response.results.map((o) => o.employer.name)).toEqual(["Acme"]);
    __setCompanyStore(undefined);
  });
});

describe("the closest listings, when nothing answers in full", () => {
  const seed = async () => {
    connector.mockResolvedValue({ jobs: [job(), job({ id: "careers_2", externalId: "gh:beta:2", company: "Beta Labs", title: "Office chair", description: "A chair for a desk at home, with arm rests, wheels and a back that tilts. Used for a year, in good condition, to be picked up by the buyer.", applyUrl: "https://boards.greenhouse.io/beta/jobs/2" })], warnings: [] });
    await search(req({ module: "marketplace" }), { trigger: "search" });
  };
  const elsewhere = req({ module: "marketplace", query: { text: "identity security", locations: ["Austin"] } });

  it("are given only to a caller that asks, with what was let go, and ask no source again", async () => {
    await seed();
    expect((await search(elsewhere, { trigger: "search" })).response).toMatchObject({ results: [] });
    connector.mockClear();
    const { response } = await search(elsewhere, { trigger: "search", closest: () => true });
    expect(response.closest).toBe("place");
    expect(response.results.map((o) => o.employer.name)).toEqual(["Acme"]);
    expect(connector.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("look again without the place in our own stores, and never at an outside source", async () => {
    // Nothing stored yet: only the source itself holds it, and it answers by place.
    connector.mockImplementation(async (_s: unknown, c: { locations: string[] }) => ({ jobs: c.locations.length ? [] : [job()], warnings: [] }));
    const { response } = await search(elsewhere, { trigger: "search", closest: () => true });
    expect(response).toMatchObject({ closest: "place", results: [{ employer: { name: "Acme" } }] });
    const againAsked = connector.mock.calls.filter((c) => !(c[1] as { locations: string[] }).locations.length).map((c) => (c[0] as SourceRecord).id);
    expect(againAsked).toEqual(["mkt_wonderworks"]);
  });

  it("name a city's list that holds only the rest of its country for what it is", async () => {
    await seed();
    const { response } = await search(req({ module: "marketplace", query: { text: "identity security", locations: ["Pune"] } }), { trigger: "search", closest: () => true });
    expect(response).toMatchObject({ closest: "place", results: [{ employer: { name: "Acme" } }] });
  });

  it("are left out of a search that was answered, and say nothing was let go", async () => {
    await seed();
    const { response } = await search(req({ module: "marketplace" }), { trigger: "search", closest: () => true });
    expect(response.results.map((o) => o.employer.name)).toEqual(["Acme"]);
    expect(response.closest).toBeUndefined();
  });

  it("never include one the module can't show, a banned company's, or an unrelated one", async () => {
    await seed();
    expect((await search(elsewhere, { trigger: "search", closest: (o) => o.employer.name !== "Acme" })).response).toMatchObject({ results: [] });
    expect((await search(req({ module: "marketplace", query: { text: "flute", locations: [] } }), { trigger: "search", closest: () => true })).response.results).toEqual([]);
    const { __MemoryCompanies, __setCompanyStore, adminBan } = await import("./companies");
    __setCompanyStore(new __MemoryCompanies());
    const { recordCompanies } = await import("./companies");
    const all = (await search(req({ module: "marketplace" }), { trigger: "search" })).response.results;
    await recordCompanies(all.map((o) => ({ ...o, employer: { ...o.employer, domain: "acme.com" } })));
    expect((await adminBan("acme.com", { ban: true, reason: "fake" }, "admin")).ok).toBe(true);
    expect((await search(elsewhere, { trigger: "search", closest: () => true })).response.results).toEqual([]);
    __setCompanyStore(undefined);
  });

  it("without words, the latest in the place, or elsewhere when there are none there", async () => {
    await seed();
    const latest = (place: string) => search(req({ module: "marketplace", query: { text: "", locations: [place] } }), { trigger: "search", closest: () => true });
    expect((await latest("Bengaluru")).response).not.toHaveProperty("closest");
    expect((await latest("Austin")).response).toMatchObject({ closest: "place" });
  });
});
