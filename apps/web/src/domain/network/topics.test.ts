import { describe, expect, it } from "vitest";
import { communityFit, communityTopics, topicsIn } from "./topics";

const c = (name: string, about = "", module = "") => ({ name, about, module });

describe("a community's topics", () => {
  it("the one its owner chose wins, then its name, then its description", () => {
    expect(communityTopics(c("Identity people", "", "quantum"))).toEqual(["quantum"]);
    expect(communityTopics(c("Okta admins", "We also talk marketing"))).toEqual(["identity"]);
    expect(communityTopics(c("Friday club", "Qiskit practice"))).toEqual(["quantum"]);
    expect(communityTopics(c("Teachers of physics", "", "teaching"))).toEqual([]);
  });
  it("a loose word alone names no topic", () => {
    expect(topicsIn("civil engineer")).toEqual([]);
    expect(topicsIn("Python developer")).toContain("development");
  });
});

describe("how well a community fits", () => {
  it("by the words searched, or the topic both share; nothing in common is 0", () => {
    const iam = c("Identity people", "IAM practitioners");
    expect(communityFit(iam, { q: "senior IAM jobs" })).toBeGreaterThan(communityFit(iam, { q: "okta" }));
    expect(communityFit(iam, { q: "okta" })).toBeGreaterThan(0);
    expect(communityFit(iam, { topics: ["identity"] })).toBeGreaterThan(0);
    expect(communityFit(iam, { q: "pastry chef" })).toBe(0);
    expect(communityFit(iam, {})).toBe(0);
  });
  it("a search's module counts only for a community about that module", () => {
    expect(communityFit(c("Physics tutors", "", "teaching"), { module: "teaching" })).toBeGreaterThan(0);
    expect(communityFit(c("Physics tutors"), { module: "teaching" })).toBe(0);
  });
});
