import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "@/domain/jobs/types";

const connector = vi.fn();
const dnsLookup = vi.fn();
vi.mock("node:dns/promises", () => ({ lookup: (...a: unknown[]) => dnsLookup(...a) }));
vi.mock("./registry", async (orig) => {
  const real = await orig<typeof import("./registry")>();
  return { ...real, runConnector: (...a: unknown[]) => connector(...a), isAvailable: async () => true };
});

import { __MemoryStore, __setJobsLakeStore, jobsLakeStore } from "./store";
import { publicStatus, search, testSource } from "./core";
import { BUILTIN_SOURCES } from "./registry";
import { NeedsSetupError } from "./registry";
import { maskCredential, saveCredential, credentialStatus, readCredential } from "./credentials";
import { safeFetch, DestinationBlockedError } from "./safeFetch";
import { parseFeed, parseJobPostingLd, fetchMcp } from "./custom";

const LONG = "We are hiring an experienced leader to build our identity platform. You will own strategy, roadmap and delivery across teams, partner with security engineering, and grow a world class organization serving millions of customers every single day.";
function job(over: Partial<Job>): Job {
  return { id: "careers_1", sourceId: "careers", externalId: "gh:acme:1", title: "Senior Director, Identity Security", company: "Acme", location: "Bengaluru, India", country: "IN", workMode: "hybrid", currency: "INR", postedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), observedAt: new Date().toISOString(), description: LONG, requirements: [], niceToHave: [], skills: [], seniority: "director", industry: "Technology", applyUrl: "https://boards.greenhouse.io/acme/jobs/1", applyPath: "employer_site", onEmployerSite: true, repostCount: 0, tags: [], ...over };
}

const req = (over: Record<string, unknown> = {}) => ({ query: { text: "identity security", locations: [] as string[] }, searchMode: "balanced" as const, limit: 100, ...over });

beforeEach(() => {
  __setJobsLakeStore(new __MemoryStore());
  connector.mockReset();
  process.env.SECRET_ENCRYPTION_KEY = "test-key-test-key-test-key-test-key-0123";
});
afterEach(() => __setJobsLakeStore(undefined));

describe("WorksLake core search", () => {
  it("WJ-JL-035: a failing source doesn't fail the others; the failure is reported and recorded", async () => {
    connector.mockImplementation(async (src: { id: string }) => {
      if (src.id === "greenhouse") return { jobs: [job({})], warnings: [] };
      if (src.id === "jobicy") throw new Error("jobicy.com responded 503");
      if (src.id === "adzuna_in") throw new NeedsSetupError("needs creds");
      return { jobs: [], warnings: [] };
    });
    const events: string[] = [];
    const { response } = await search(req(), { trigger: "search", emit: (e) => events.push(e.type) });
    expect(response.results).toHaveLength(1);
    expect(response.sources.find((s) => s.sourceId === "jobicy")).toMatchObject({ outcome: "unavailable", message: "jobicy.com responded 503" });
    expect(response.metadata.sourcesFailed).toBeGreaterThanOrEqual(1);
    expect(events[0]).toBe("search_started");
    expect(events.at(-1)).toBe("search_completed");
    expect(events).toContain("source_completed");
    const runs = await jobsLakeStore().listRuns();
    expect(runs.find((r) => r.sourceId === "jobicy")).toMatchObject({ outcome: "unavailable", errorCode: "SOURCE_UNAVAILABLE" });
    // The candidate-facing copy of a status never carries the raw upstream message.
    expect(publicStatus(response.sources.find((s) => s.sourceId === "jobicy")!).message).toBe("Temporarily unavailable");
  });

  it("previews each source's new jobs before the search ends, never sending a job twice", async () => {
    connector.mockImplementation(async (src: { id: string }) => {
      if (src.id === "greenhouse") return { jobs: [job({})], warnings: [] };
      // The same posting again, and one new one.
      if (src.id === "remoteok") return { jobs: [job({ id: "remoteok_9", sourceId: "remoteok", externalId: "9", applyUrl: "https://boards.greenhouse.io/acme/jobs/1?utm_source=remoteok", onEmployerSite: false, applyPath: "platform" }), job({ id: "remoteok_10", sourceId: "remoteok", externalId: "10", title: "Head of Identity Security", applyUrl: "https://remoteok.com/10", onEmployerSite: false, applyPath: "platform" })], warnings: [] };
      return { jobs: [], warnings: [] };
    });
    const events: import("@/domain/jobslake/protocol").SearchEvent[] = [];
    const { response } = await search(req(), { trigger: "search", emit: (e) => events.push(e) });
    const previews = events.flatMap((e) => (e.type === "results_preview" ? [e.results.map((o) => o.title)] : []));
    expect(previews.flat().sort()).toEqual(["Head of Identity Security", "Senior Director, Identity Security"]);
    // Every preview comes before the answer, which still has everything.
    expect(events.findIndex((e) => e.type === "results_preview")).toBeLessThan(events.findIndex((e) => e.type === "search_completed"));
    expect(response.results).toHaveLength(2);
  });

  it("a search out of time stops asking, gives up on a source still answering, and ends with what it found", async () => {
    let first = "";
    connector.mockImplementation(async (src: { id: string }) => {
      first ||= src.id;
      return src.id === first ? { jobs: [job({})], warnings: [] } : new Promise(() => undefined); // the rest never answer
    });
    const events: import("@/domain/jobslake/protocol").SearchEvent[] = [];
    const started = Date.now();
    const { response } = await search(req(), { trigger: "search", budgetMs: 3_200, emit: (e) => events.push(e) });
    expect(Date.now() - started).toBeLessThan(6_000);
    expect(response.results).toHaveLength(1);
    expect(events.at(-1)?.type).toBe("search_completed");
    expect(response.sources.some((s) => s.outcome === "timeout")).toBe(true);
    const skipped = response.sources.filter((s) => s.outcome === "skipped" && /took all the time/.test(s.message ?? ""));
    expect(skipped.length).toBeGreaterThan(0);
    // Each planned source has exactly one status.
    expect(new Set(response.sources.map((s) => s.sourceId)).size).toBe(response.sources.length);
  }, 10_000);

  it("a slow write never holds back the answer of a search with a time limit", async () => {
    const slow = new __MemoryStore();
    slow.upsertOpportunities = () => new Promise(() => undefined);
    __setJobsLakeStore(slow);
    connector.mockImplementation(async (src: { id: string }) => (src.id === "greenhouse" ? { jobs: [job({})], warnings: [] } : { jobs: [], warnings: [] }));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      const done = search(req(), { trigger: "search", budgetMs: 38_000 });
      await vi.advanceTimersByTimeAsync(47_000);
      expect((await done).response.results).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads the warm pool once for searches close together, and keeps what each search wrote", async () => {
    const store = new __MemoryStore();
    __setJobsLakeStore(store);
    const reads = vi.spyOn(store, "listOpportunities");
    connector.mockImplementation(async (src: { id: string }) => (src.id === "greenhouse" ? { jobs: [job({})], warnings: [] } : { jobs: [], warnings: [] }));
    await search(req(), { trigger: "search" });
    const second = await search(req(), { trigger: "search" });
    expect(reads).toHaveBeenCalledTimes(1);
    expect(second.response.results).toHaveLength(1);
  });

  it("a failed warm-pool or run-history write is logged, never a failed search — the live results still arrive", async () => {
    const broken = new __MemoryStore();
    broken.upsertOpportunities = async () => {
      throw new Error("WorksLake could not update the warm pool: ON CONFLICT DO UPDATE command cannot affect row a second time");
    };
    broken.recordRuns = async () => {
      throw new Error("WorksLake could not record runs: timeout");
    };
    __setJobsLakeStore(broken);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    connector.mockImplementation(async (src: { id: string }) => (src.id === "greenhouse" ? { jobs: [job({})], warnings: [] } : { jobs: [], warnings: [] }));
    const events: string[] = [];
    const { response } = await search(req(), { trigger: "search", emit: (e) => events.push(e.type) });
    expect(response.results).toHaveLength(1);
    expect(events.at(-1)).toBe("search_completed");
    expect(log.mock.calls.map((c) => String(c[0]))).toEqual(expect.arrayContaining([expect.stringContaining("could not update the warm pool"), expect.stringContaining("could not record runs")]));
    log.mockRestore();
  });

  it("WJ-JL-036/037: the employer's record wins an aggregator conflict, and every source is kept as provenance", async () => {
    connector.mockImplementation(async (src: { id: string }) => {
      if (src.id === "greenhouse") return { jobs: [job({ title: "Senior Director, Identity Security" })], warnings: [] };
      if (src.id === "remoteok") return { jobs: [job({ id: "remoteok_9", sourceId: "remoteok", externalId: "9", title: "Sr Director Identity Security (Remote-friendly!)", applyUrl: "https://boards.greenhouse.io/acme/jobs/1?utm_source=remoteok", onEmployerSite: false, applyPath: "platform" })], warnings: [] };
      return { jobs: [], warnings: [] };
    });
    const { response } = await search(req({ query: { text: "identity security", locations: ["Remote"] } }), { trigger: "search" });
    expect(response.results).toHaveLength(1);
    const o = response.results[0];
    expect(o.title).toBe("Senior Director, Identity Security");
    expect(o.sourceRecords.map((r) => [r.sourceId, r.canonical])).toEqual([
      ["greenhouse", true],
      ["remoteok", false],
    ]);
    expect(o.sourceRecords[0].legacyJobId).toBe("careers_1");
    expect(o.provenance.find((p) => p.field === "title")?.sourceId).toBe("greenhouse");
    expect(response.metadata).toMatchObject({ duplicates: 1, unique: 1 });
  });

  it("WJ-JL-039: search modes change which sources are asked and how deeply", async () => {
    connector.mockResolvedValue({ jobs: [], warnings: [] });
    await search(req({ searchMode: "fast" }), { trigger: "search" });
    const fastCalls = connector.mock.calls.map((c) => c[2]);
    expect(fastCalls.every((d) => d === "shallow")).toBe(true);
    // The strongest four, plus WonderWorks employers (companies' own postings), which every search asks.
    expect(connector.mock.calls.length).toBeLessThanOrEqual(5);
    expect(connector.mock.calls.map((c) => c[0].id)).toContain("employers");
    connector.mockClear();
    await search(req({ searchMode: "maximum_coverage" }), { trigger: "search" });
    expect(connector.mock.calls.every((c) => c[2] === "deep")).toBe(true);
    expect(connector.mock.calls.length).toBeGreaterThan(4);
  });

  it("respects the candidate's own source choices (legacy ids map onto WorksLake sources)", async () => {
    connector.mockResolvedValue({ jobs: [], warnings: [] });
    await search(req({ sourceIds: ["careers"] }), { trigger: "search" });
    expect(connector.mock.calls.map((c) => c[0].id).sort()).toEqual(["ashby", "greenhouse", "lever", "workday"]);
  });

  it("partnership sources are never searched", async () => {
    connector.mockResolvedValue({ jobs: [], warnings: [] });
    const { plan } = await search(req({ searchMode: "maximum_coverage" }), { trigger: "search" });
    expect(plan.waves.flat().some((p) => p.id.startsWith("partner_"))).toBe(false);
    expect(plan.skipped.find((s) => s.id === "partner_linkedin")?.reason).toBe("Status is Do not use");
  });

  it("a test run only reports checks that actually ran, and records the run", async () => {
    connector.mockResolvedValue({ jobs: [job({}), job({ id: "careers_2", externalId: "gh:acme:2", title: "Product Designer", applyUrl: "https://boards.greenhouse.io/acme/jobs/2" })], warnings: [] });
    const r = await testSource(BUILTIN_SOURCES[0], "admin@example.com");
    expect(r.ok).toBe(true);
    expect(r.discovered).toBe(2);
    expect(r.checks.map((c) => c.label)).toEqual(["Connection", "Jobs returned", "Protocol v1 validation", "Apply URLs"]);
    expect((await jobsLakeStore().listAudit())[0]).toMatchObject({ action: "source.test_passed", sourceId: "greenhouse", actor: "admin@example.com" });
  });

  it("a few invalid records are left out, not fatal; a source whose records mostly fail can't pass", async () => {
    const good = (n: number) => job({ id: `careers_${n}`, externalId: `gh:acme:${n}`, title: `Role number ${n}`, applyUrl: `https://boards.greenhouse.io/acme/jobs/${n}` });
    connector.mockResolvedValueOnce({ jobs: [...Array.from({ length: 19 }, (_, i) => good(i)), job({ id: "careers_x", externalId: "gh:acme:x", title: "No description", description: "", applyUrl: "https://boards.greenhouse.io/acme/jobs/x" })], warnings: [] });
    const few = await testSource(BUILTIN_SOURCES[0], "admin@example.com");
    expect(few.ok).toBe(true);
    expect(few.valid).toBe(19);
    expect(few.checks.find((c) => c.label === "Protocol v1 validation")?.detail).toMatch(/19 of 20 valid; 1 left out \(description missing\)/);

    connector.mockResolvedValueOnce({ jobs: Array.from({ length: 10 }, (_, i) => job({ id: `careers_${i}`, externalId: `gh:acme:${i}`, title: `Role ${i}`, description: i < 5 ? "" : LONG, applyUrl: `https://boards.greenhouse.io/acme/jobs/${i}` })), warnings: [] });
    const many = await testSource(BUILTIN_SOURCES[0], "admin@example.com");
    expect(many.ok).toBe(false);
    expect(many.checks.find((c) => c.label === "Protocol v1 validation")?.detail).toMatch(/at least 90% must be valid/);
  });

  it("a source that returns nothing says so once, not as a list of checks that all follow from it", async () => {
    connector.mockResolvedValue({ jobs: [], warnings: [] });
    const r = await testSource(BUILTIN_SOURCES[0], "admin@example.com");
    expect(r.ok).toBe(false);
    expect(r.checks.map((c) => c.label)).toEqual(["Connection", "Listings found"]);
    expect(r.checks[1].detail).toMatch(/returned nothing/);
    expect((await jobsLakeStore().listAudit())[0]).toMatchObject({ action: "source.test_failed", sourceId: "greenhouse" });
  });

  it("a failing test says why and can't pass", async () => {
    connector.mockRejectedValue(new NeedsSetupError("The API credential is missing."));
    const r = await testSource(BUILTIN_SOURCES[0], "admin@example.com");
    expect(r).toMatchObject({ ok: false, error: "The API credential is missing." });
    expect(r.checks[0]).toMatchObject({ label: "Authentication", ok: false });
  });
});

describe("credentials (WJ-JL-026/027)", () => {
  it("are stored encrypted, masked on read, and decrypt only inside the server", async () => {
    const ref = await saveCredential("sk_live_abcdefghijklmnop1234");
    const stored = await jobsLakeStore().getCredential(ref);
    expect(stored!.ciphertext).not.toContain("abcdefghijklmnop");
    expect(stored!.masked).toBe("••••••••1234");
    expect(JSON.stringify(await credentialStatus(ref))).not.toContain("abcdefghijklmnop");
    expect(await readCredential(ref)).toBe("sk_live_abcdefghijklmnop1234");
    expect(maskCredential("short1")).toBe("••••••••");
  });
});

describe("safeFetch (WJ-JL-025)", () => {
  it("refuses a public hostname that resolves to a private address", async () => {
    dnsLookup.mockResolvedValue([{ address: "10.0.0.7", family: 4 }]);
    await expect(safeFetch("https://rebind.example.com/jobs")).rejects.toThrow(/private or reserved/);
  });

  it("refuses blocked destinations before any request is made", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    await expect(safeFetch("https://169.254.169.254/latest/meta-data")).rejects.toBeInstanceOf(DestinationBlockedError);
    await expect(safeFetch("https://localhost/x")).rejects.toBeInstanceOf(DestinationBlockedError);
    await expect(safeFetch("http://example.com/x")).rejects.toBeInstanceOf(DestinationBlockedError);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("custom source parsers", () => {
  it("reads RSS items", () => {
    const xml = `<rss><channel><item><title><![CDATA[Staff Engineer]]></title><link>https://acme.example/jobs/1</link><description>Build it.</description><pubDate>Mon, 22 Sep 2026 10:00:00 GMT</pubDate><guid>1</guid></item></channel></rss>`;
    expect(parseFeed(xml, "Acme")[0]).toMatchObject({ title: "Staff Engineer", company: "Acme", applyUrl: "https://acme.example/jobs/1", externalId: "1" });
  });

  it("reads schema.org JobPosting JSON-LD, including @graph", () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"IAM Lead","hiringOrganization":{"name":"Acme"},"jobLocation":{"address":{"addressLocality":"Mumbai","addressCountry":"IN"}},"datePosted":"2026-09-20","description":"<p>Own IAM</p>","url":"https://acme.example/jobs/iam"}]}</script>`;
    expect(parseJobPostingLd(html, "https://acme.example/careers")[0]).toMatchObject({ title: "IAM Lead", company: "Acme", location: "Mumbai, IN", applyUrl: "https://acme.example/jobs/iam" });
  });

  it("calls an MCP tool over Streamable HTTP and maps its JSON result", async () => {
    const calls: string[] = [];
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (_u, init) => {
      const body = JSON.parse(String((init as RequestInit).body));
      calls.push(body.method);
      const headers = new Headers({ "content-type": "application/json", "mcp-session-id": "s1" });
      if (body.method === "initialize") return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-03-26" } }), { headers });
      if (body.method === "tools/call") return new Response(JSON.stringify({ jsonrpc: "2.0", id: 2, result: { content: [{ type: "text", text: JSON.stringify({ jobs: [{ id: "a", t: "IAM Lead", c: "Acme", l: "Remote", d: "Own IAM", u: "https://acme.example/j/a", p: "2026-09-20" }] }) }] } }), { headers });
      return new Response("", { status: 202, headers });
    });
    dnsLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    const r = await fetchMcp({ endpoint: "https://mcp.acme.example/mcp", toolName: "search_jobs", queryArgument: "query", mapping: { itemsPath: "jobs", fields: { sourceJobId: "id", title: "t", employer: "c", location: "l", description: "d", applyUrl: "u", postedAt: "p" } } }, { query: "iam", locations: [] });
    expect(calls).toEqual(["initialize", "notifications/initialized", "tools/call"]);
    expect(r.raws[0]).toMatchObject({ title: "IAM Lead", company: "Acme", applyUrl: "https://acme.example/j/a" });
    fetchMock.mockRestore();
  });
});

describe("WorksLake search cache — the next similar search reuses each source's answer", () => {
  const only = (id: string, jobs: Job[]) => async (src: { id: string }) => (src.id === id ? { jobs, warnings: [] } : { jobs: [], warnings: [] });

  it("reuses a fresh answer for the same search worded differently, without asking the source or recording a run", async () => {
    connector.mockImplementation(only("greenhouse", [job({})]));
    const first = await search(req({ query: { text: "Identity Security", locations: ["Bangalore"] } }), { trigger: "search" });
    expect(first.response.metadata.cached).toBe(0);
    connector.mockClear();
    const outsideRuns = async () => (await jobsLakeStore().listRuns()).filter((r) => r.sourceId !== "employers").length;
    const runs = await outsideRuns();
    const upsert = vi.spyOn(jobsLakeStore(), "upsertOpportunities");
    const prune = vi.spyOn(jobsLakeStore(), "pruneCachedAnswers");
    const health = vi.spyOn(jobsLakeStore(), "listRuns");

    const second = await search(req({ query: { text: "security, identity", locations: ["Bengaluru, Karnataka"] } }), { trigger: "search" });
    // No outside source was asked again; WonderWorks' own listings are read from our database every time.
    expect([...new Set(connector.mock.calls.map(([src]) => (src as { id: string }).id))]).toEqual(["employers"]);
    expect(upsert).not.toHaveBeenCalled(); // nothing new was fetched, so nothing is stored again
    expect(prune).not.toHaveBeenCalled(); // old answers are dropped after the response, never while a search waits
    // The first search asked a source, so this one reads the week's runs again for planning; a third, with nothing new
    // recorded since, plans on the same summary without reading them.
    const planningReads = () => health.mock.calls.filter(([o]) => !!o?.sinceIso && !o.sourceId).length; // not a paid source's own credit count
    expect(planningReads()).toBe(1);
    await search(req({ query: { text: "Identity Security", locations: ["Bangalore"] } }), { trigger: "search" });
    expect(planningReads()).toBe(1);
    expect(await outsideRuns()).toBe(runs);
    expect(second.response.results).toHaveLength(1);
    const gh = second.response.sources.find((s) => s.sourceId === "greenhouse")!;
    expect(gh).toMatchObject({ outcome: "ok", retrieved: 1, cacheUse: "fresh" });
    expect(gh.cachedAt).toBeTruthy();
    expect(publicStatus(gh)).toMatchObject({ cachedAt: gh.cachedAt, cacheUse: "fresh" }); // candidates see where it came from
    expect(second.response.metadata.cached).toBeGreaterThan(0);
  });

  it("a different search, cache: refresh, or the cache turned off asks the sources again", async () => {
    connector.mockImplementation(only("greenhouse", [job({})]));
    await search(req(), { trigger: "search" });
    let calls = connector.mock.calls.length;
    await search(req({ query: { text: "identity governance", locations: [] } }), { trigger: "search" });
    expect(connector.mock.calls.length).toBeGreaterThan(calls);
    calls = connector.mock.calls.length;
    await search(req({ cache: "refresh" }), { trigger: "search" });
    expect(connector.mock.calls.length).toBeGreaterThan(calls);
    calls = connector.mock.calls.length;
    process.env.JOBSLAKE_CACHE_ENABLED = "false";
    try {
      await search(req(), { trigger: "search" });
      expect(connector.mock.calls.length).toBeGreaterThan(calls);
    } finally {
      delete process.env.JOBSLAKE_CACHE_ENABLED;
    }
  });

  it("a repeat search asks a date-filterable source only for what's new since its last answer, and merges the two", async () => {
    const a = job({ id: "adzuna_in_1", sourceId: "adzuna_in", externalId: "1", applyUrl: "https://www.adzuna.in/land/ad/1" });
    const b = job({ id: "adzuna_in_2", sourceId: "adzuna_in", externalId: "2", title: "Director, Identity Security", applyUrl: "https://www.adzuna.in/land/ad/2" });
    connector.mockImplementation(async (src: { id: string }) => (src.id === "adzuna_in" ? { jobs: [a], warnings: [] } : src.id === "greenhouse" ? { jobs: [job({})], warnings: [] } : { jobs: [], warnings: [] }));
    await search(req(), { trigger: "search" });
    const store = jobsLakeStore() as InstanceType<typeof __MemoryStore>;
    const earlier = new Date(Date.now() - 8 * 3_600_000).toISOString();
    for (const e of store.answers.values()) e.fetchedAt = earlier;
    connector.mockReset();
    connector.mockImplementation(async (src: { id: string }) => (src.id === "adzuna_in" ? { jobs: [b], warnings: [] } : src.id === "greenhouse" ? { jobs: [job({})], warnings: [] } : { jobs: [], warnings: [] }));
    const { response } = await search(req(), { trigger: "search" });
    const asked = (id: string) => connector.mock.calls.find((c) => (c[0] as { id: string }).id === id)?.[1] as { since?: string } | undefined;
    expect(asked("adzuna_in")?.since).toBe(earlier); // only what's new since its last answer
    expect(asked("greenhouse")?.since).toBeUndefined(); // a board can't filter by date: asked in full
    const az = response.sources.find((s) => s.sourceId === "adzuna_in")!;
    expect(az).toMatchObject({ outcome: "ok", retrieved: 2 });
    expect(az.message).toMatch(/Asked only for jobs new since its answer 8 h ago/);
    expect(response.results.map((r) => r.sourceRecords.map((x) => x.sourceId)).flat()).toEqual(expect.arrayContaining(["adzuna_in"]));
    // The merged answer is what the next search reuses.
    connector.mockReset();
    connector.mockImplementation(async () => ({ jobs: [], warnings: [] }));
    const third = await search(req(), { trigger: "search" });
    expect(third.response.sources.find((s) => s.sourceId === "adzuna_in")).toMatchObject({ retrieved: 2, cacheUse: "fresh" });
  });

  it("a source that fails now stands in with its last answer, labelled, and still counts as failed", async () => {
    connector.mockImplementation(only("greenhouse", [job({})]));
    await search(req(), { trigger: "search" });
    // Age the cached answer past fresh, so the source is asked again — and fails.
    const store = jobsLakeStore() as InstanceType<typeof __MemoryStore>;
    for (const e of store.answers.values()) e.fetchedAt = new Date(Date.now() - 8 * 3_600_000).toISOString();
    connector.mockImplementation(async (src: { id: string }) => {
      if (src.id === "greenhouse") throw new Error("boards.greenhouse.io responded 503");
      return { jobs: [], warnings: [] };
    });
    const { response } = await search(req(), { trigger: "search" });
    expect(response.results).toHaveLength(1);
    const gh = response.sources.find((s) => s.sourceId === "greenhouse")!;
    expect(gh).toMatchObject({ outcome: "ok", cacheUse: "fallback" });
    expect(gh.message).toMatch(/^boards\.greenhouse\.io responded 503 — showing its answer to the same search from 8 h ago$/);
    expect(response.metadata.sourcesFailed).toBeGreaterThanOrEqual(1);
    expect((await jobsLakeStore().listRuns()).find((r) => r.sourceId === "greenhouse" && r.outcome === "unavailable")).toBeTruthy();
  });

  it("a gateway refresh retires a gateway-fed source's cached answers, and no other source's (2026-11-02)", async () => {
    // Before the owner activated the OpenStreetMap practices, the source answered empty; a refresh after activation ends that answer.
    const osm = job({ id: "thp_osm_1", sourceId: "thp_osm", externalId: "node/1", title: "Mind Care Clinic", company: "Mind Care Clinic", applyUrl: "https://www.openstreetmap.org/node/1" });
    const therapists = req({ query: { text: "counselling", locations: [] }, module: "therapists" });
    connector.mockImplementation(async () => ({ jobs: [], warnings: [] }));
    await search(therapists, { trigger: "search" });
    connector.mockImplementation(async (src: { id: string }) => ({ jobs: src.id === "thp_osm" ? [osm] : [], warnings: [] }));
    const cached = await search(therapists, { trigger: "search" });
    expect(cached.response.sources.find((s) => s.sourceId === "thp_osm")?.cacheUse).toBe("fresh"); // the old, empty answer
    const { refreshGatewayListings } = await import("./warm");
    await refreshGatewayListings(["therapists"]);
    const { response } = await search(therapists, { trigger: "search" });
    expect(response.sources.find((s) => s.sourceId === "thp_osm")).toMatchObject({ outcome: "ok", retrieved: 1 });
    expect(response.sources.find((s) => s.sourceId === "thp_osm")?.cacheUse).toBeUndefined();
  });

  it("a listing posted on WonderWorks shows in the next search, though the same search found nothing a moment ago (WJ-1074)", async () => {
    const therapists = req({ query: { text: "counselling", locations: [] }, module: "therapists" });
    connector.mockImplementation(async () => ({ jobs: [], warnings: [] }));
    expect((await search(therapists, { trigger: "search" })).response.results).toHaveLength(0);
    const own = job({ id: "ws_1", sourceId: "thp_wonderworks", externalId: "p1", title: "Counselling for students", company: "Asha Rao", applyUrl: "https://example.com/s/therapists/p1" });
    connector.mockImplementation(async (src: { id: string }) => ({ jobs: src.id === "thp_wonderworks" ? [own] : [], warnings: [] }));
    const { response } = await search(therapists, { trigger: "search" });
    expect(response.results.map((o) => o.title)).toEqual(["Counselling for students"]);
    expect(response.sources.find((s) => s.sourceId === "thp_wonderworks")?.cacheUse).toBeUndefined();
  });

  it("another module's live results answer the search's words (2026-11-02: \"flute\" showed graphic designers)", async () => {
    const designer = job({ id: "svc_fl_1", sourceId: "thp_osm", externalId: "u/1", title: "Graphic Design, Logo Design", company: "Dharamveer", applyUrl: "https://www.freelancer.com/u/d" });
    const flautist = job({ id: "svc_fl_2", sourceId: "thp_osm", externalId: "u/2", title: "Flute lessons", company: "Asha", applyUrl: "https://www.freelancer.com/u/a" });
    connector.mockImplementation(async (src: { id: string }) => ({ jobs: src.id === "thp_osm" ? [designer, flautist] : [], warnings: [] }));
    const { response } = await search(req({ query: { text: "flute", locations: [] }, module: "therapists" }), { trigger: "search" });
    expect(response.results.map((o) => o.title)).toEqual(["Flute lessons"]);
  });

  it("a search without words shows the gateway listings a refresh stored", async () => {
    const osm = job({ id: "thp_osm_1", sourceId: "thp_osm", externalId: "node/1", title: "Mind Care Clinic", company: "Mind Care Clinic", applyUrl: "https://www.openstreetmap.org/node/1" });
    connector.mockImplementation(async (src: { id: string }) => ({ jobs: src.id === "thp_osm" ? [osm] : [], warnings: [] }));
    const empty = req({ query: { text: "", locations: [] }, module: "therapists" });
    expect((await search(empty, { trigger: "search" })).response.results).toHaveLength(0);
    expect(connector).not.toHaveBeenCalled(); // a search without words asks no source
    const { refreshGatewayListings } = await import("./warm");
    await refreshGatewayListings(["therapists"]);
    const { response } = await search(empty, { trigger: "search" });
    expect(response.results.map((o) => o.title)).toContain("Mind Care Clinic");
  });

  it("editing a source retires its cached answers", async () => {
    const { answerKey } = await import("./cache");
    expect(answerKey({ id: "greenhouse", updatedAt: "2026-10-01T00:00:00Z" }, "normal", "v1|q=identity|l=")).not.toBe(answerKey({ id: "greenhouse", updatedAt: "2026-10-09T00:00:00Z" }, "normal", "v1|q=identity|l="));
    expect(answerKey({ id: "greenhouse", updatedAt: "x" }, "normal", "v1|q=identity|l=")).toMatch(/^[0-9a-f]{40}$/); // no query text stored
  });

  it("answers over a day old are never served", async () => {
    connector.mockImplementation(only("greenhouse", [job({})]));
    await search(req(), { trigger: "search" });
    const store = jobsLakeStore() as InstanceType<typeof __MemoryStore>;
    for (const e of store.answers.values()) e.fetchedAt = new Date(Date.now() - 25 * 3_600_000).toISOString();
    connector.mockImplementation(async () => {
      throw new Error("down");
    });
    const { response } = await search(req(), { trigger: "search" });
    expect(response.sources.every((s) => !s.cachedAt)).toBe(true);
    expect(response.metadata.cached).toBe(0);
  });

  it("a broken cache store means every source is asked — never a failed search", async () => {
    const broken = new __MemoryStore();
    broken.getCachedAnswers = async () => {
      throw new Error("WorksLake could not read the search cache: relation does not exist");
    };
    broken.putCachedAnswers = async () => {
      throw new Error("WorksLake could not write the search cache: timeout");
    };
    __setJobsLakeStore(broken);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    connector.mockImplementation(only("greenhouse", [job({})]));
    const { response } = await search(req(), { trigger: "search" });
    expect(response.results).toHaveLength(1);
    expect(response.metadata.cached).toBe(0);
    log.mockRestore();
  });
});

describe("WorksLake smart search — broader phrasings searched at once", () => {
  it("asks each source every phrasing, merges and deduplicates, and reports what it searched", async () => {
    connector.mockImplementation(async (src: { id: string }, c: { query: string }) => {
      if (src.id !== "greenhouse") return { jobs: [], warnings: [] };
      if (c.query === "senior director identity access") return { jobs: [], warnings: [] };
      if (c.query === "identity access") return { jobs: [job({}), job({ id: "careers_2", externalId: "gh:acme:2", title: "Head of Identity", applyUrl: "https://boards.greenhouse.io/acme/jobs/2" })], warnings: [] };
      return { jobs: [job({})], warnings: [] }; // "identity": the same posting again
    });
    const { response } = await search(req({ query: { text: "senior director identity access", locations: ["Singapore"], variants: ["identity access", "identity", "Identity Access"] } }), { trigger: "search" });
    const asked = connector.mock.calls.filter((c) => (c[0] as { id: string }).id === "greenhouse").map((c) => (c[1] as { query: string }).query);
    expect(asked.sort()).toEqual(["identity", "identity access", "senior director identity access"]); // the repeat phrasing isn't asked twice
    expect(response.metadata.phrasings).toEqual(["senior director identity access", "identity access", "identity"]);
    expect(response.sources.find((s) => s.sourceId === "greenhouse")).toMatchObject({ outcome: "ok", retrieved: 2 });
    expect(response.results).toHaveLength(2);
    // One run per source per search, however many phrasings it was asked — and it says what was searched.
    const ghRuns = (await jobsLakeStore().listRuns()).filter((r) => r.sourceId === "greenhouse");
    expect(ghRuns).toHaveLength(1);
    expect(ghRuns[0].search).toEqual({ query: "senior director identity access", places: ["Singapore"], phrasings: 3 });
  });

  it("asks a source metered per request (onePhrasing: JSearch) only the search's own words", async () => {
    connector.mockImplementation(async () => ({ jobs: [], warnings: [] }));
    await search(req({ query: { text: "senior director identity access", locations: ["Singapore"], variants: ["identity access", "identity"] } }), { trigger: "search" });
    const asked = connector.mock.calls.filter((c) => (c[0] as { id: string }).id === "jsearch").map((c) => (c[1] as { query: string }).query);
    expect(asked).toEqual(["senior director identity access"]);
  });

  it("a phrasing that fails doesn't fail the source when another phrasing answered", async () => {
    connector.mockImplementation(async (src: { id: string }, c: { query: string }) => {
      if (src.id !== "greenhouse") return { jobs: [], warnings: [] };
      if (c.query === "identity") throw new Error("boards.greenhouse.io responded 429");
      return { jobs: [job({})], warnings: [] };
    });
    const { response } = await search(req({ query: { text: "identity security", locations: [], variants: ["identity"] } }), { trigger: "search" });
    const gh = response.sources.find((s) => s.sourceId === "greenhouse")!;
    expect(gh).toMatchObject({ outcome: "ok", retrieved: 1 });
    expect(gh.message).toBe("1 of 2 phrasings failed: boards.greenhouse.io responded 429");
    expect((await jobsLakeStore().listRuns()).find((r) => r.sourceId === "greenhouse")).toMatchObject({ outcome: "ok" });
  });
});
