import { beforeEach, expect, it, vi } from "vitest";
import type { CanonicalOpportunity } from "@/domain/jobslake/protocol";
import { __MemoryStore, __setJobsLakeStore, jobsLakeStore } from "@/server/jobslake/store";

const closed = new Set<string>();
const hidden = new Set<string>();
const banned = { domains: new Set<string>(), names: new Set<string>() };
let open: { id: string }[] = [];
vi.mock("@/server/moderation", () => ({ hiddenListingIds: async () => hidden }));
vi.mock("@/server/jobs/origin", () => ({ boardRef: (u: string) => u, closedRefs: async (r: string[]) => new Set(r.filter((x) => closed.has(x))) }));
vi.mock("@/server/jobs/providers", async (real) => ({ ...(await real<object>()), SOURCE_FETCHERS: { employers: { fetch: async () => open } } }));
vi.mock("@/server/jobslake/companies", async (real) => ({ ...(await real<object>()), bannedCompanies: async () => banned }));
const { relatedJobs } = await import("./relatedJobs");

const NOW = Date.parse("2026-12-29T09:00:00.000Z");
const at = new Date(NOW - 3_600_000).toISOString();
const opp = (id: string, title: string, o: Partial<CanonicalOpportunity> & { source?: string } = {}): CanonicalOpportunity =>
  ({
    id,
    protocolVersion: "1.0",
    employer: { name: `Co ${id}` },
    title,
    normalizedTitle: title.toLowerCase(),
    locations: ["Pune, India"],
    country: "IN",
    workplaceType: "onsite",
    description: "A long description nobody needs in a small card.",
    requirements: [],
    niceToHave: [],
    skills: [],
    enrichment: { seniority: "mid", industry: "", tags: [] },
    postedAt: at,
    canonicalApplyUrl: `https://jobs.example.com/${id}`,
    applyPath: "employer_site",
    sourceRecords: [{ sourceId: o.source ?? "careers", sourceName: "S", provider: "P", category: "ats", accessStrategy: "structured", sourceJobId: id, url: `https://jobs.example.com/${id}`, observedAt: at, legacyJobId: `job_${id}`, legacySourceId: o.source ?? "careers", canonical: true }],
    provenance: [{ field: "title", sourceId: "careers", observedAt: at, confidence: "high" }],
    quality: { requiredFieldsPresent: true, validApplyUrl: true, compensationDisclosed: false, employerVerified: true, sourceCount: 1 },
    freshness: { postedAt: at, lastObservedAt: at, ageDays: 0 },
    ...o,
  }) as CanonicalOpportunity;

beforeEach(() => {
  __setJobsLakeStore(new __MemoryStore());
  closed.clear();
  hidden.clear();
  banned.names.clear();
  open = [];
});

it("gives each subject its own jobs, as short cards, and no subject without any", async () => {
  await jobsLakeStore().upsertOpportunities([opp("a", "IAM Analyst"), opp("b", "Staff Nurse"), opp("c", "SAP Consultant", { workplaceType: "remote", locations: ["Not specified"] })]);
  const got = await relatedJobs(NOW);
  expect(got).toEqual({ identity: [{ id: "job_a", title: "IAM Analyst", company: "Co a", place: "Pune, India", country: "IN" }], sap: [{ id: "job_c", title: "SAP Consultant", company: "Co c", place: "", country: "IN", remote: true }] });
});

it("leaves out what Find never shows: closed, hidden, too old, not seen this week, and another module's", async () => {
  const old = new Date(NOW - 400 * 86_400_000).toISOString();
  await jobsLakeStore().upsertOpportunities([opp("ok", "Data Analyst"), opp("closed", "Data Analyst"), opp("hidden", "Data Analyst"), opp("old", "Data Analyst", { postedAt: old }), opp("gone", "Data Analyst", { freshness: { postedAt: at, lastObservedAt: new Date(NOW - 9 * 86_400_000).toISOString(), ageDays: 0 } })]);
  await jobsLakeStore().upsertOpportunities([opp("intern", "Data Analyst Intern")], "internships");
  closed.add("https://jobs.example.com/closed");
  hidden.add("job_hidden");
  expect((await relatedJobs(NOW)).data?.map((j) => j.id)).toEqual(["job_ok"]);
});

it("leaves out one-off freelance projects", async () => {
  await jobsLakeStore().upsertOpportunities([opp("gig", "Data Analyst", { source: "freelancer" }), opp("job", "Data Analyst")]);
  expect((await relatedJobs(NOW)).data?.map((j) => j.id)).toEqual(["job_job"]);
});

it("a job posted on WonderWorks shows only while its company keeps it open", async () => {
  await jobsLakeStore().upsertOpportunities([opp("x", "Data Analyst", { source: "employers" }), opp("y", "Data Analyst", { source: "employers" })]);
  open = [{ id: "job_y" }];
  expect((await relatedJobs(NOW)).data?.map((j) => j.id)).toEqual(["job_y"]);
});

it("the same job in many cities is one card, and a subject has no more than 24", async () => {
  await jobsLakeStore().upsertOpportunities([...Array.from({ length: 5 }, (_, i) => opp(`s${i}`, "Data Engineer", { employer: { name: "One" } })), ...Array.from({ length: 60 }, (_, i) => opp(`m${i}`, "Project Manager"))]);
  const got = await relatedJobs(NOW);
  expect(got.data).toHaveLength(1);
  expect(got.management).toHaveLength(24);
});
