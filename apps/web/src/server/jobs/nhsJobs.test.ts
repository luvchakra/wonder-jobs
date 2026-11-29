import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nhsSalary, parseNhsJobs, rawFromNhs } from "./providers";

// A page of NHS Jobs' public search_xml answer, recorded 2026-11-29 (descriptions shortened).
const page = readFileSync(new URL("./nhsJobs.sample.xml", import.meta.url), "utf8");

describe("NHS Jobs (WJ-897)", () => {
  it("reads each vacancy: title, employer, place, pay, dates and its own page", () => {
    const v = parseNhsJobs(page);
    expect(v).toHaveLength(2);
    expect(v[0]).toMatchObject({ id: "5439726", title: "Reporting Sonographer with 10% R&R premium listing", employer: "Leeds Teaching Hospitals", type: "Permanent", closeDate: "2026-12-31", url: "https://beta.jobs.nhs.uk/candidate/jobadvert/C9298-26-0508", locations: ["Leeds, LS1 3EX"] });
    const raw = rawFromNhs(v[0]);
    expect(raw).toMatchObject({ externalId: "nhs:5439726", company: "Leeds Teaching Hospitals", location: "Leeds, LS1 3EX, United Kingdom", salaryMin: 49387, salaryMax: 56515, currency: "GBP", applyUrl: v[0].url, industryHint: "Healthcare" });
    expect(Date.parse(String(raw.postedAt))).toBeGreaterThan(0);
  });

  it("pay it can't read stays text only, never guessed", () => {
    expect(nhsSalary("Depending on experience")).toEqual({ min: null, max: null });
    expect(nhsSalary("£31,049 per annum")).toEqual({ min: 31049, max: 31049 });
  });
});
