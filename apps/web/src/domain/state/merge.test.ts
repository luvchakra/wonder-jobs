import { describe, expect, it } from "vitest";
import { mergeDocs, mergeState, sameJson } from "./merge";

type Any = Record<string, unknown>;
const m = (store: string, base: unknown, mine: unknown, theirs: unknown, prefer?: "mine" | "defaults") => mergeState(store, base, mine, theirs, prefer) as Any;

describe("two devices' changes to one document (WJ-1300)", () => {
  it("keeps different profile fields changed on each, and entries added, edited and removed on each", () => {
    const base = { dna: { name: "Sam", headline: "Engineer", preferredLocations: ["Pune", "Delhi"], history: { experience: [{ id: "e1", title: "Dev", company: "A" }, { id: "e2", title: "Intern", company: "B" }] }, updatedAt: "2026-01-01" } };
    const mine = { dna: { ...base.dna, headline: "Staff engineer", preferredLocations: ["Pune", "Delhi", "Mumbai"], history: { experience: [{ id: "e1", title: "Lead dev", company: "A" }, { id: "e2", title: "Intern", company: "B" }] }, updatedAt: "2026-01-02" } };
    const theirs = { dna: { ...base.dna, name: "Sam Rao", preferredLocations: ["Pune", "Goa"], history: { experience: [{ id: "e3", title: "CTO", company: "C" }, { id: "e1", title: "Dev", company: "A Ltd" }] }, updatedAt: "2026-01-03" } };
    expect(m("wj.career", base, mine, theirs)).toEqual({
      dna: { name: "Sam Rao", headline: "Staff engineer", preferredLocations: ["Pune", "Mumbai", "Goa"], history: { experience: [{ id: "e3", title: "CTO", company: "C" }, { id: "e1", title: "Lead dev", company: "A Ltd" }] }, updatedAt: "2026-01-03" },
    });
  });

  it("the same value changed on both: the one being saved stands; removed on one and changed on the other: kept", () => {
    const base = { dna: { headline: "a" }, roles: [{ id: "r1", title: "x" }] };
    expect(m("wj.career", base, { dna: { headline: "b" }, roles: [] }, { dna: { headline: "c" }, roles: [{ id: "r1", title: "y" }] })).toEqual({ dna: { headline: "b" }, roles: [{ id: "r1", title: "y" }] });
  });

  it("a removed optional value stays removed, and a reordered list keeps its new order", () => {
    const base = { baseResume: { kind: "upload", id: "f" }, learningPath: ["a", "b", "c"], onboarded: true };
    expect(m("wj.career", base, { learningPath: ["c", "a", "b"], onboarded: true }, { ...base, learningPath: ["a", "b", "c", "d"] })).toEqual({ learningPath: ["c", "d", "a", "b"], onboarded: true });
    expect(m("wj.career", base, { ...base, onboarded: false }, { ...base, learningPath: ["b", "a", "c"] })).toMatchObject({ learningPath: ["b", "a", "c"], onboarded: false });
  });

  it("saved jobs: a save and an unsave on each side both count, and every saved job keeps its details", () => {
    const job = (id: string) => ({ id, title: id });
    const base = { jobs: { a: job("a"), b: job("b") }, matches: { a: { score: 1 } }, order: ["a", "b"], saved: { a: "1" }, searchedFor: "" };
    // This device ran a new search and saved from it; the other saved b and let a go.
    const mine = { jobs: { a: job("a"), n: job("n") }, matches: {}, order: ["n"], saved: { a: "1", n: "2" }, searchedFor: "new" };
    const theirs = { ...base, saved: { b: "2" } };
    expect(m("wj.jobs", base, mine, theirs)).toEqual({ jobs: { n: job("n"), b: job("b") }, matches: {}, order: ["n"], saved: { n: "2", b: "2" }, searchedFor: "new" });
  });

  it("applications: a status moved on one and a note added on the other; a later decision wins; Never submit always wins", () => {
    const ev = (id: string, at: string) => ({ id, at, title: id });
    const base = { applications: { x: { id: "x", jobId: "j", status: "preparing", events: [ev("e0", "1")], artifacts: [] } } };
    const app = base.applications.x;
    const mine = { applications: { x: { ...app, status: "submitted", appliedAt: "2", events: [ev("e0", "1"), ev("e1", "2")], autoSubmit: "on" } } };
    const theirs = { applications: { x: { ...app, nextAction: "Call", events: [ev("e0", "1"), ev("e2", "3")], autoSubmit: "off" } } };
    const x = (m("wj.applications", base, mine, theirs).applications as Any).x as { events: { id: string }[] };
    expect(x).toMatchObject({ status: "submitted", appliedAt: "2", nextAction: "Call", autoSubmit: "off" });
    expect(x.events.map((e) => e.id).sort()).toEqual(["e0", "e1", "e2"]);
    const withdrawn = { applications: { x: { ...app, status: "withdrawn", events: [ev("e0", "1"), ev("e3", "9")] } } };
    expect(((m("wj.applications", base, mine, withdrawn).applications as Any).x as Any).status).toBe("withdrawn");
  });

  it("the same job started on both devices is one application, unless both hold work", () => {
    const app = (id: string, createdAt: string, more = {}) => ({ id, jobId: "j", status: "saved", createdAt, events: [], artifacts: [], followUps: [], ...more });
    const base = { applications: {} };
    const written = app("b", "2", { artifacts: [{ id: "r", type: "resume", versions: [] }] });
    expect(m("wj.applications", base, { applications: { a: app("a", "1") } }, { applications: { b: written } })).toEqual({ applications: { b: written } });
    const both = m("wj.applications", base, { applications: { a: app("a", "1", { artifacts: [{ id: "q", type: "resume", versions: [] }] }) } }, { applications: { b: written } });
    expect(Object.keys(both.applications as Any).sort()).toEqual(["a", "b"]);
  });

  it("permissions: the stricter of two different answers stands; one device's own change is taken as it is", () => {
    const base = { policy: { easy_apply: "ask", final_submit: "off", web: "off" }, defaultLevel: "guided" };
    const mine = { policy: { easy_apply: "automatic", final_submit: "off", web: "ask" }, defaultLevel: "guided" };
    const theirs = { policy: { easy_apply: "off", final_submit: "off", web: "off" }, defaultLevel: "autonomous" };
    expect(m("wj.automation", base, mine, theirs)).toEqual({ policy: { easy_apply: "off", final_submit: "off", web: "ask" }, defaultLevel: "autonomous" });
  });

  it("an action one device sent stays sent", () => {
    const a = { id: "a", idempotencyKey: "k", status: "confirmed", history: [] };
    const merged = m("wj.actions", { actions: { a } }, { actions: { a: { ...a, status: "cancelled" } } }, { actions: { a: { ...a, status: "succeeded", executedAt: "5" } } });
    expect((merged.actions as Any).a).toMatchObject({ status: "succeeded", executedAt: "5" });
  });

  it("a module's saves and responses: a listing one device let go of keeps its card where the other still needs it", () => {
    const base = { saved: { l: "1" }, responses: {}, items: { l: { id: "l", title: "L" } }, recentSearches: ["x"] };
    const mine = { saved: {}, responses: {}, items: {}, recentSearches: ["y", "x"] };
    const theirs = { ...base, responses: { l: { stage: "applied", at: "2" } }, recentSearches: ["z", "x"] };
    expect(m("wj.m.events", base, mine, theirs)).toEqual({ saved: {}, responses: { l: { stage: "applied", at: "2" } }, items: { l: { id: "l", title: "L" } }, recentSearches: ["y", "z", "x"] });
  });

  it("with no shared start: both sides' entries stay, a blank never replaces a value, and a page's defaults never replace the account's", () => {
    const account = { dna: { name: "Sam", seniority: "senior", skills: [{ name: "Go", level: 3 }] }, onboarded: true };
    expect(m("wj.career", null, { dna: { name: "", seniority: "lead", skills: [{ name: "Rust", level: 1 }] }, onboarded: false }, account)).toMatchObject({ dna: { name: "Sam", seniority: "lead" }, onboarded: true });
    const blind = m("wj.career", null, { dna: { name: "", seniority: "mid", skills: [{ name: "Rust", level: 1 }] }, onboarded: false }, account, "defaults") as { dna: { seniority: string; skills: { name: string }[] } };
    expect(blind.dna.seniority).toBe("senior");
    expect(blind.dna.skills.map((s) => s.name).sort()).toEqual(["Go", "Rust"]);
    expect(m("wj.automation", null, { policy: { easy_apply: "ask" } }, { policy: { easy_apply: "automatic" } }, "defaults")).toEqual({ policy: { easy_apply: "automatic" } });
  });

  it("the newer app version's shape stands when the two copies were saved by different ones", () => {
    expect(mergeDocs("wj.ui", null, { state: { a: 1 }, version: 1 }, { state: { b: 1 }, version: 2 })).toEqual({ state: { b: 1 }, version: 2 });
  });

  it("compares by value, whatever the key order", () => {
    expect(sameJson({ a: 1, b: [{ c: 2, d: undefined }] }, { b: [{ c: 2 }], a: 1 })).toBe(true);
    expect(sameJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameJson([1, 2], [2, 1])).toBe(false);
  });
});
