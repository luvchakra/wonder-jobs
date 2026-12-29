import { describe, expect, it } from "vitest";
import { applyJobFilters } from "./filterExplain";
import { closestJobs, closestReasons } from "./closest";
import { DEFAULT_FILTERS } from "@/store/jobs";
import type { CanonicalJob, JobFilters, JobMatch } from "./types";

const NOW = Date.now();
const DAY = 86_400_000;
const job = (id: string, over: Partial<CanonicalJob> = {}) => ({ id, canonicalKey: id, sourceIds: ["remotive"], duplicateOf: [], title: "Director", company: "Co", location: "Mumbai, India", country: "IN", workMode: "onsite", currency: "INR", postedAt: new Date(NOW - DAY).toISOString(), observedAt: "", description: "", requirements: [], niceToHave: [], skills: [], seniority: "director", industry: "", applyUrl: "https://example.com", applyPath: "employer_site", onEmployerSite: true, repostCount: 0, tags: [], ...over }) as CanonicalJob;
const match = (jobId: string, fit: JobMatch["fit"]) => ({ jobId, score: 30, fit, reasons: [], highlights: [], computedAt: "" }) as JobMatch;

function near(jobs: CanonicalJob[], filters: Partial<JobFilters>, over: { rejected?: Record<string, string>; inPipeline?: Set<string>; asked?: string } = {}) {
  const byId = Object.fromEntries(jobs.map((j) => [j.id, j]));
  const matches = Object.fromEntries(jobs.map((j) => [j.id, match(j.id, "low_fit")]));
  const f = { ...DEFAULT_FILTERS, ...filters };
  const order = jobs.map((j) => j.id);
  const hidden = applyJobFilters(order, byId, matches, over.rejected ?? {}, {}, f, NOW, [], over.inPipeline);
  return { hidden, found: closestJobs({ hidden, order, jobs: byId, matches, rejected: over.rejected ?? {}, saved: {}, filters: f, now: NOW, inPipeline: over.inPipeline, asked: over.asked ?? null }) };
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
  it("keeps to the words, and never lists a job that has none of them", () => {
    const jobs = [job("a"), job("b", { title: "Barista" }), job("c", { title: "Weekend barista trainer", tags: ["coffee"] })];
    const query = "weekend barista latte";
    expect(near(jobs, { query }).found).toBeNull();
    const r = near(jobs, { query }, { asked: query });
    expect(r.found?.visibleIds).toEqual(["c", "b"]);
    expect(closestReasons(r.found!.visibleIds, r.hidden)).toBe("2 with only part of your search");
    expect(near([job("a")], { query }, { asked: query }).found).toBeNull();
  });
  it("takes what the sources were asked, when places were typed among the words", () => {
    const jobs = [job("a"), job("b", { title: "Barista", location: "Pune, India" })];
    expect(near(jobs, { query: "barista in Goa" }, { asked: "barista" }).found?.visibleIds).toEqual(["b"]);
  });
});
