import { describe, expect, it } from "vitest";
import { isJobsPage } from "./manifest";

describe("isJobsPage", () => {
  it("is true for Jobs' own pages and what's under them", () => {
    for (const p of ["/app/jobs", "/app/jobs/abc", "/app/saved", "/app/applications", "/app/you"]) expect(isJobsPage(p)).toBe(true);
  });
  it("is false for other modules and shared pages", () => {
    for (const p of ["/app/m/internships", "/app/m/events/saved", "/app/network", "/app/settings", "/app/jobsx", "/app"]) expect(isJobsPage(p)).toBe(false);
  });
});
