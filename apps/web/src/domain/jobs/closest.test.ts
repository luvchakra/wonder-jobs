import { describe, expect, it } from "vitest";
import { applyJobFilters } from "./filterExplain";
import { closestJobs, closestReasons } from "./closest";
import { DEFAULT_FILTERS } from "@/store/jobs";
import type { CanonicalJob, JobFilters, JobMatch } from "./types";

const NOW = Date.now();
const DAY = 86_400_000;
const job = (id: string, over: Partial<CanonicalJob> = {}) => ({ id, canonicalKey: id, sourceIds: ["remotive"], duplicateOf: [], title: "Director", company: "Co", location: "Mumbai, India", country: "IN", workMode: "onsite", currency: "INR", postedAt: new Date(NOW - DAY).toISOString(), observedAt: "", description: "", requirements: [], niceToHave: [], skills: [], seniority: "director", industry: "", applyUrl: "https://example.com", applyPath: "employer_site", onEmployerSite: true, repostCount: 0, tags: [], ...over }) as CanonicalJob;
const match = (jobId: string, fit: JobMatch["fit"]) => ({ jobId, score: 30, fit, reasons: [], highlights: [], computedAt: "" }) as JobMatch;

function near(jobs: CanonicalJob[], filters: Partial<JobFilters>, over: { rejected?: Record<string, string>; inPipeline?: Set<string>; wordsSearched?: boolean } = {}) {
  const byId = Object.fromEntries(jobs.map((j) => [j.id, j]));
  const matches = Object.fromEntries(jobs.map((j) => [j.id, match(j.id, "low_fit")]));
  const f = { ...DEFAULT_FILTERS, ...filters };
  const order = jobs.map((j) => j.id);
  const hidden = applyJobFilters(order, byId, matches, over.rejected ?? {}, {}, f, NOW, [], over.inPipeline);
  return { hidden, found: closestJobs({ hidden, order, jobs: byId, matches, rejected: over.rejected ?? {}, saved: {}, filters: f, now: NOW, inPipeline: over.inPipeline, wordsSearched: over.wordsSearched ?? false }) };
}

describe("the closest jobs when Refine would hide every one", () => {
  it("lists them all with why: below the minimum fit, too old, elsewhere", () => {
    const r = near([job("a"), job("b"), job("old", { postedAt: new Date(NOW - 30 * DAY).toISOString() }), job("far", { location: "Austin, United States" })], { minFit: "strong", locations: ["Mumbai"] });
    expect(r.found?.visibleIds).toEqual(["a", "b", "old", "far"]);
    expect(closestReasons(r.found!.visibleIds, r.hidden)).toBe("3 below your minimum fit, 1 posted more than 2 weeks ago");
  });
  it("stays out of the way when some jobs do meet Refine", () => {
    expect(near([job("a"), job("b", { location: "Austin" })], { locations: ["Mumbai"] }).found).toBeNull();
  });
  it("never brings back jobs marked not for me, the other mode's, or Pipeline jobs hidden on purpose", () => {
    const jobs = [job("no"), job("gig", { title: "Part-time Director", jobType: "part_time" } as Partial<CanonicalJob>), job("mine")];
    expect(near(jobs, { minFit: "strong", hideInPipeline: true }, { rejected: { no: "x" }, inPipeline: new Set(["mine"]) }).found).toBeNull();
  });
  it("keeps to the words, unless every source was already asked for them", () => {
    const jobs = [job("a")];
    expect(near(jobs, { query: "barista weekend" }).found).toBeNull();
    expect(near(jobs, { query: "barista weekend" }, { wordsSearched: true }).found?.visibleIds).toEqual(["a"]);
  });
});
