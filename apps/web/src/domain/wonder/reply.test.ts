import { describe, expect, it } from "vitest";
import type { Application } from "@/domain/applications/types";
import type { CanonicalJob, JobMatch } from "@/domain/jobs/types";
import { DEFAULT_FILTERS } from "@/store/jobs";
import { parseWonderIntent } from "./intent";
import { ownReply, type ReplyContext } from "./reply";

const NOW = Date.parse("2026-12-25T10:00:00Z");
const at = (days: number) => new Date(NOW + days * 86_400_000).toISOString();
const job = (id: string, over: Partial<CanonicalJob> = {}) => ({ id, title: `Role ${id}`, company: "Acme", skills: [], postedAt: at(-1), ...over }) as unknown as CanonicalJob;
const app = (id: string, jobId: string, over: Partial<Application> = {}): Application => ({ id, jobId, status: "submitted", createdAt: at(-5), artifacts: [], events: [], followUps: [], submissionKey: id, ...over });
const strong = (jobId: string) => ({ jobId, score: 80, fit: "strong" }) as unknown as JobMatch;
const ctx = (over: Partial<ReplyContext> = {}): ReplyContext => ({ dna: { skills: [], careerGoal: "", headline: "PM" }, learning: false, scheduled: false, jobsOrder: [], jobs: {}, matches: {}, rejected: {}, saved: {}, filters: DEFAULT_FILTERS, applications: {}, now: NOW, ...over });
const ask = (q: string, c = ctx()) => ownReply(q, c, parseWonderIntent(q));

describe("Ask Wonder's answers from the member's own data", () => {
  it("what to focus on: what is due first, then strong matches and saved jobs", () => {
    const r = ask(
      "What should I focus on today?",
      ctx({
        jobsOrder: ["a", "b", "c"],
        jobs: { a: job("a"), b: job("b"), c: job("c") },
        matches: { b: strong("b") },
        saved: { c: at(-1) },
        applications: { x: app("x", "a", { followUps: [{ id: "f", dueAt: at(1), done: false, kind: "interview" } as Application["followUps"][number]] }) },
      }),
    )!;
    expect(r.items.map((i) => [i.label, i.href])).toEqual([
      ["Role a · Acme", "/app/applications/x/interview"],
      ["Review 1 new strong match", "/app/jobs?fit=strong"],
      ["Apply to 1 saved job", "/app/saved"],
    ]);
    expect(r.items[0].hint).toMatch(/^Interview coming up, /);
  });
  it("says when nothing is waiting, and suggests only what is true of them", () => {
    const r = ask("What should I focus on today?")!;
    expect(r.text).toMatch(/^Nothing is waiting for you today\..*\n- You have no applications yet\.\n- There are no new/);
    expect(r.items.map((i) => i.id)).toEqual(["skills", "run", "schedule"]);
    const done = ask("What should I focus on today?", ctx({ dna: { skills: [{ name: "SQL", level: 3 }], careerGoal: "PM", headline: "" }, scheduled: true, learning: true }))!;
    expect(done.items.map((i) => i.id)).toEqual(["run", "learn"]);
  });
  it("how applications are going: each with where it stands", () => {
    const r = ask("How are my applications going?", ctx({ jobs: { a: job("a") }, applications: { x: app("x", "a"), y: app("y", "gone", { status: "rejected" }) } }))!;
    expect(r.text).toBe("You have 1 application active with employers.");
    expect(r.items).toEqual([{ id: "x", label: "Role a · Acme", hint: "Submitted", href: "/app/applications/x" }]);
    expect(ask("How are my applications going?")!.text).toBe("You have no applications under way yet.");
  });
  it("missing skills: says it can't tell with no matches, rather than none", () => {
    expect(ask("What skills am I missing?")!.text).toMatch(/^I can't tell yet/);
    const r = ask("What skills am I missing?", ctx({ jobs: { a: job("a", { skills: ["C++"] }) }, matches: { a: strong("a") } }))!;
    expect(r.items).toEqual([{ id: "C++", label: "C++", hint: "Asked for by 1 job", href: "/app/skill-up?q=C%2B%2B" }]);
  });
  it("has nothing to say about a job it doesn't have, so the question is answered another way", () => {
    expect(ask("explain machine learning")).toBeNull();
    expect(ask("why can't I find a job")).toBeNull();
    expect(ask("Why didn't you show the Razorpay role?")!.button?.href).toMatch(/^\/app\/jobs\?search=/);
  });
  it("never acts: a request to schedule or prepare is one button to the place it is done", () => {
    expect(ask("Search for backend roles weekly")).toMatchObject({ items: [], button: { label: "Set it up", href: "/app/automation/scheduled/new?often=weekly&q=backend%20roles" } });
  });
});
