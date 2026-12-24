import { describe, expect, it } from "vitest";
import { EMPTY_DNA, type CareerDNA } from "@/domain/career/types";
import type { JobSource } from "@/domain/jobs/types";
import type { Workflow, WorkflowRun } from "@/domain/workflow/types";
import { autoSearchDecision, blockerInPlaceOfList, catalogSearchRun, checkedWiderQuery, jobsReadiness, latestSearchRun, mayWidenAfter, onlyLevel, profileVocabulary, widenSearch, type ReadinessInput, emptyListCopy } from "./readiness";

const source = (over: Partial<JobSource> = {}): JobSource => ({ id: "remotive", name: "Remotive", integrated: true, enabled: true, reliability: "high", color: "#000", short: "R", ...over });
const iamDna: CareerDNA = {
  ...EMPTY_DNA,
  headline: "Target: Senior Director / SVP — IAM & AI Transformation | Digital Identity, Cyber Risk & AI Governance",
  careerGoal: "identity and access management",
  seniority: "director",
  preferredLocations: ["Mumbai"],
  skills: ["AI", "Strategy", "Roadmap", "Platform", "Security"].map((name) => ({ name, level: 4 as const })),
};
const input = (over: Partial<ReadinessInput> = {}): ReadinessInput => ({ dna: iamDna, roles: [], sources: [source()], resumeFileIds: [], scheduledWorkflows: [], ...over });
const wf = (query: string, over: Partial<Workflow["config"]> = {}): Workflow => ({ id: "wf_1", name: "Daily Job Discovery", description: "", version: 1, stageKeys: [], createdAt: "", updatedAt: "", config: { careerGoal: "", automationLevel: "assist", provider: { provider: "anthropic", model: "", billing: "platform" }, sourceIds: [], searchCriteria: { query, locations: [], workModes: [] }, minMatchThreshold: 70, maxResults: 50, notify: "never", ...over } } as Workflow);

describe("the readiness ladder: the one thing between the candidate and relevant jobs", () => {
  it("an empty profile asks for a CV (and knows when one is already uploaded)", () => {
    expect(jobsReadiness(input({ dna: EMPTY_DNA })).blocker).toEqual({ kind: "profile", hasResume: false, resumeFileId: undefined });
    expect(jobsReadiness(input({ dna: EMPTY_DNA, resumeFileIds: ["rf_1"] })).blocker).toEqual({ kind: "profile", hasResume: true, resumeFileId: "rf_1" });
  });

  it("a profile with no role wanted searches without words — the latest listings, ranked by fit — instead of asking (owner, 2026-11-01)", () => {
    const dna: CareerDNA = { ...EMPTY_DNA, skills: [{ name: "SQL", level: 4 }], history: { experience: [{ id: "e", employer: "Acme", title: "Data Analyst", startDate: "2021-01", current: true, bullets: [], provenance: "USER_PROVIDED" }] } } as unknown as CareerDNA;
    expect(jobsReadiness(input({ dna })).blocker).toBeUndefined();
    expect(jobsReadiness(input({ dna })).query).toBe("");
    expect(jobsReadiness(input({ dna: { ...EMPTY_DNA, headline: "Senior Director" } })).blocker).toBeUndefined();
    expect(jobsReadiness(input({ dna: { ...EMPTY_DNA, headline: "Senior Director" } })).query).toBe("");
    // No profile at all still asks for one.
    expect(jobsReadiness(input({ dna: EMPTY_DNA })).blocker?.kind).toBe("profile");
  });

  it("searches the role the candidate wants, not the role they hold — the reported case: “Role you want” set to “director” still searched the headline “iam sme practice lead”", () => {
    const dna: CareerDNA = { ...iamDna, headline: "IAM SME, Practice Lead, Cyber Risk Service Professional", careerGoal: "IAM Director" };
    expect(jobsReadiness(input({ dna })).query).toBe("iam director");
    // A level alone is searched as written too (owner, 2026-10-24): saving “director” searches “director”.
    const levelOnly = jobsReadiness(input({ dna: { ...dna, careerGoal: "director" } }));
    expect(levelOnly.blocker).toBeUndefined();
    expect(levelOnly.query).toBe("director");
    // Nothing wanted: no words (the latest listings), never the role held today.
    expect(jobsReadiness(input({ dna: { ...dna, careerGoal: "" } })).query).toBe("");
  });

  it("no searchable source says which need setup and which are off", () => {
    const r = jobsReadiness(input({ sources: [source({ name: "Adzuna", available: false }), source({ name: "Jobicy", enabled: false })] }));
    expect(r.blocker).toEqual({ kind: "sources", needsSetup: ["Adzuna"], off: ["Jobicy"] });
  });

  it("a ready profile searches its own words, in its own locations", () => {
    const r = jobsReadiness(input());
    expect(r.blocker).toBeUndefined();
    // "Role you want" (the field) is what's searched, as written — the level held today isn't added to it.
    expect(r.query).toBe("identity access management");
    expect(r.locations).toEqual(["Mumbai"]);
    expect(r.field).toContain("identity");
  });
});

describe("relevance notes — what weakens the match, each with one fix", () => {
  it("flags the reported case: a daily search for “product manager” on an IAM director's account", () => {
    const r = jobsReadiness(input({ scheduledWorkflows: [wf("product manager")] }));
    expect(r.notes).toContainEqual({ kind: "stale_schedule", workflowId: "wf_1", name: "Daily Job Discovery", query: "product manager", suggested: "identity access management" });
  });

  it("leaves a saved search in the candidate's field alone, including a spelled-out one, and a role's own search", () => {
    expect(jobsReadiness(input({ scheduledWorkflows: [wf("identity and access management director")] })).notes.some((n) => n.kind === "stale_schedule")).toBe(false);
    expect(jobsReadiness(input({ scheduledWorkflows: [wf("iam lead")] })).notes.some((n) => n.kind === "stale_schedule")).toBe(false);
    expect(jobsReadiness(input({ scheduledWorkflows: [wf("data analyst", { role: { id: "r", title: "Data Analyst" } })] })).notes.some((n) => n.kind === "stale_schedule")).toBe(false);
  });

  it("notices a profile whose skills are all generic, and points at the CV to read specific ones from", () => {
    const r = jobsReadiness(input({ resumeFileIds: ["rf_1"] }));
    expect(r.notes).toContainEqual({ kind: "generic_skills", skills: ["AI", "Strategy", "Roadmap", "Platform", "Security"], resumeFileId: "rf_1" });
    const specific = { ...iamDna, skills: [...iamDna.skills, ...["SailPoint", "CyberArk", "Okta"].map((name) => ({ name, level: 4 as const }))] };
    expect(jobsReadiness(input({ dna: specific })).notes.some((n) => n.kind === "generic_skills")).toBe(false);
  });

  it("notices a role that is only a level, and a profile with no location (offering their own)", () => {
    const roles = [{ id: "r1", title: "Senior Director", query: "", goal: "", createdAt: "", updatedAt: "" }];
    expect(jobsReadiness(input({ roles })).notes).toContainEqual({ kind: "role_without_field", roleId: "r1", title: "Senior Director" });
    const dna = { ...iamDna, preferredLocations: [], history: { contact: { location: "Mumbai, India" } } } as unknown as CareerDNA;
    expect(jobsReadiness(input({ dna })).notes).toContainEqual({ kind: "no_location", suggested: "Mumbai, India" });
  });

  it("shows no notes while something blocks the search", () => {
    expect(jobsReadiness(input({ dna: EMPTY_DNA, scheduledWorkflows: [wf("product manager")] })).notes).toEqual([]);
  });

  it("reads a level-only query as no role", () => {
    expect(onlyLevel("senior director")).toBe(true);
    expect(onlyLevel("senior director iam")).toBe(false);
  });
});

const run = (over: Partial<WorkflowRun> = {}): WorkflowRun => ({ id: "run_1", status: "COMPLETED", createdAt: "2026-10-03T06:00:00.000Z", completedAt: "2026-10-03T06:01:00.000Z", stages: [{ key: "search" }], config: { searchCriteria: { query: "senior director identity access", locations: ["Mumbai"], workModes: [] } }, ...over }) as unknown as WorkflowRun;

describe("searching on open, without a button", () => {
  const ready = jobsReadiness(input());
  it("searches on opening only for an account that has never searched", () => {
    expect(autoSearchDecision({ readiness: ready, mode: "user", activeRun: false })).toEqual({ run: true, reason: "first" });
  });

  it("never searches on opening once there's a search — changed profile, empty list, old results or a schedule's run alike", () => {
    // Each of these used to start a search on opening; a schedule's run (different words) chained into one every few minutes.
    for (const last of [run({ config: { searchCriteria: { query: "product manager" } } } as never), run(), run({ completedAt: "2026-10-02T18:00:00.000Z" }), run({ trigger: "schedule", config: { searchCriteria: { query: "senior director svp iam" } } } as never), run({ status: "FAILED" })]) {
      expect(autoSearchDecision({ readiness: ready, mode: "user", activeRun: false, last })).toEqual({ run: false, reason: "searched" });
    }
  });

  it("doesn't search when blocked, already searching, or signed out", () => {
    expect(autoSearchDecision({ readiness: jobsReadiness(input({ dna: EMPTY_DNA })), mode: "user", activeRun: false }).reason).toBe("blocked");
    expect(autoSearchDecision({ readiness: ready, mode: "user", activeRun: true }).reason).toBe("active");
    expect(autoSearchDecision({ readiness: ready, mode: "local", activeRun: false }).reason).toBe("signed_out");
  });

  it("picks the latest run that searched", () => {
    expect(latestSearchRun([run({ id: "a", createdAt: "2026-10-01T00:00:00Z" }), run({ id: "b", createdAt: "2026-10-02T00:00:00Z" }), run({ id: "c", createdAt: "2026-10-03T00:00:00Z", stages: [{ key: "prepare" }] } as never)])?.id).toBe("b");
  });
});

describe("widening a search that found nothing", () => {
  it("lets go of the location first, then the level words, then stops", () => {
    expect(widenSearch("senior director svp iam", ["Mumbai"])).toEqual({ query: "senior director svp iam", locations: [], dropped: "the location (Mumbai)" });
    expect(widenSearch("senior director svp iam", [])).toEqual({ query: "iam", locations: [], dropped: "the level words" });
    expect(widenSearch("iam", [])).toBeNull();
  });

  it("widens only while the empty search is still the latest and nothing is searching: a newer search wins", () => {
    const barista = run({ id: "barista", createdAt: "2026-10-03T06:00:00.000Z" });
    const designer = run({ id: "designer", createdAt: "2026-10-03T06:00:05.000Z" });
    expect(mayWidenAfter([barista], "barista", false)).toBe(true);
    expect(mayWidenAfter([barista], "barista", true)).toBe(false);
    expect(mayWidenAfter([barista, designer], "barista", false)).toBe(false);
    expect(mayWidenAfter([barista, designer], "barista", true)).toBe(false);
  });
});

describe("the search behind the jobs on screen", () => {
  const profile = run({ id: "profile", createdAt: "2026-10-03T06:00:00.000Z" });
  const words = run({ id: "words", createdAt: "2026-10-03T07:00:00.000Z", config: { origin: "words", searchCriteria: { query: "Singapore", locations: ["Singapore"], workModes: [] } } } as never);

  it("is the typed search while its results are shown, and the profile's search once the words are cleared", () => {
    expect(catalogSearchRun([profile, words], "Singapore")?.id).toBe("words");
    expect(catalogSearchRun([profile, words], "")?.id).toBe("profile");
  });

  it("stays the latest search when it is still running or failed, so its status is what's shown", () => {
    expect(catalogSearchRun([profile, { ...words, status: "RUNNING" } as WorkflowRun], "")?.id).toBe("words");
    expect(catalogSearchRun([profile, { ...words, status: "FAILED" } as WorkflowRun], "")?.id).toBe("words");
    expect(catalogSearchRun([words], "")?.id).toBe("words");
  });

  it("skips a search the candidate stopped: the list went back to the one before", () => {
    expect(catalogSearchRun([profile, { ...words, status: "STOPPED" } as WorkflowRun], "")?.id).toBe("profile");
    expect(catalogSearchRun([{ ...words, status: "STOPPED" } as WorkflowRun], "")?.id).toBe("words");
  });
});

describe("checkedWiderQuery", () => {
  const dna = { ...EMPTY_DNA, careerGoal: "IAM SME practice", headline: "Identity and access management leader", skills: [{ name: "Okta" }] } as unknown as CareerDNA;
  const vocab = profileVocabulary(dna, "senior iam sme practice");

  it("keeps an AI title made only of the candidate's own words", () => {
    expect(checkedWiderQuery("Identity and Access Management", "senior iam sme practice", vocab)).toBe("Identity and Access Management");
  });

  it("refuses a role the candidate never named, the same query, or nothing", () => {
    expect(checkedWiderQuery("Product Manager", "senior iam sme practice", vocab)).toBeNull();
    expect(checkedWiderQuery("Identity security architect", "senior iam sme practice", vocab)).toBeNull();
    expect(checkedWiderQuery("Senior IAM SME practice", "senior iam sme practice", vocab)).toBeNull();
    expect(checkedWiderQuery("", "senior iam sme practice", vocab)).toBeNull();
    expect(checkedWiderQuery(null, "senior iam sme practice", vocab)).toBeNull();
  });
});

describe("an empty profile never hides the jobs a search found", () => {
  const profile = { kind: "profile", hasResume: false } as const;
  const none = { searching: false, listed: 0, awaitingWords: false };
  it("asks for a CV only while there is nothing to show", () => {
    expect(blockerInPlaceOfList({ blocker: profile, ...none })).toBe(profile);
    expect(blockerInPlaceOfList({ blocker: profile, ...none, listed: 300 })).toBeUndefined();
    expect(blockerInPlaceOfList({ blocker: profile, ...none, searching: true })).toBeUndefined();
    expect(blockerInPlaceOfList({ blocker: profile, ...none, awaitingWords: true })).toBeUndefined();
  });
  it("still asks for a job source when none is on", () => {
    expect(blockerInPlaceOfList({ blocker: { kind: "sources", needsSetup: [], off: ["Jobicy"] }, ...none, listed: 5 })?.kind).toBe("sources");
  });
});

describe("what an empty Find list says", () => {
  const title = (status: string, jobsRetained: number, jobsDiscovered = 0) => emptyListCopy({ status, summary: { jobsRetained, jobsDiscovered } } as never).title;
  it("never says “No jobs yet” after a search that found jobs or didn't finish", () => {
    expect(title("COMPLETED", 762)).toMatch(/aren’t listed here any more/);
    expect(title("COMPLETED_WITH_WARNINGS", 0, 3)).toMatch(/aren’t listed here any more/);
    expect(title("FAILED", 0, 134)).toBe("Your last search didn’t finish");
    expect(title("STOPPED", 0)).toBe("Your last search didn’t finish");
  });
  it("says it where nothing was found or searched", () => {
    expect(title("COMPLETED", 0)).toBe("No jobs yet");
    expect(emptyListCopy(undefined).title).toBe("No jobs yet");
  });
});
