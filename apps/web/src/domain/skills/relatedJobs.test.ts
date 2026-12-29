import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { INTERESTS } from "./courseCatalogue";
import type { InterestId } from "./courses";
import { pickByTopic, placeRows, topicJobSearch, topicOfCourses, topicsOfTitle } from "./relatedJobs";

describe("a job's subjects, by its title", () => {
  it.each([
    ["Identity & Access Management Consultant", ["identity"]],
    ["Cybersecurity Identity & Access Management (IAM) Manager/Senior Manager", ["cybersecurity", "identity"]],
    ["Senior Cloud Security Engineer", ["cybersecurity"]],
    ["SAP SD (Sales and Distribution) Consultant", ["sap"]],
    ["Front-End Developer (React)", ["development"]],
    ["UI/UX Designer", ["design"]],
    ["Generative AI Engineer", ["ai"]],
    ["Site Reliability Engineer", ["cloud"]],
    ["Data Analyst", ["data"]],
    ["Quantum Algorithms Scientist", ["quantum"]],
    ["Project Manager", ["management"]],
  ] as [string, InterestId[]][])("%s", (title, topics) => expect(topicsOfTitle(title)).toEqual(topics));
  it.each(["Senior Manager, Global Access", "Graphic Designer, Creative Services", "SoC Design Engineer", "Brand Identity Designer", "Security Guard", "Social Security Analyst", "Staff Nurse", "Senior Strategic Account Manager, Cloud Security", "Public Relations Director, Cybersecurity & Threat Intel", "Senior Counsel, Incident Management and Cybersecurity", "Product Marketing, Cybersecurity (Contract)", "Executive Cybersecurity CV Rewrite"])("%s leads from none of the technical ones", (title) => {
    expect(topicsOfTitle(title).filter((t) => !["sales", "marketing", "support", "hr", "communication"].includes(t))).toEqual([]);
  });
  it("an hourly rate isn't human resources", () => {
    expect(topicsOfTitle("Bilingual Content Analyst - Fully Remote | Upto $20/hr Part-time")).toEqual([]);
    expect(topicsOfTitle("HR Manager")).toEqual(["hr"]);
  });
});

describe("each subject's jobs", () => {
  it("keep some for every country, newest first", () => {
    const job = (country: string, day: number) => ({ title: "Data Analyst", country, postedAt: `2026-12-${String(day).padStart(2, "0")}T00:00:00.000Z` });
    const got = pickByTopic([...Array.from({ length: 20 }, (_, i) => job("US", 28 - i)), job("IN", 2), job("IN", 1)], 5).get("data")!;
    expect(got.map((j) => `${j.country}${j.postedAt.slice(8, 10)}`)).toEqual(["US28", "IN02", "US27", "IN01", "US26"]);
  });
});

it("every interest has jobs to look for, and every course heading a subject", () => {
  for (const i of INTERESTS) expect(topicJobSearch(i.id), i.id).toBeTruthy();
  const subjects = Object.fromEntries([...new Set(COURSES.map((c) => c.area))].map((a) => [a, topicOfCourses(COURSES.filter((c) => c.area === a))]));
  expect(subjects).toMatchObject({ Identity: "identity", "AI at work": "ai", Security: "cybersecurity", SAP: "sap", Data: "data", Leadership: "management", Finance: "finance" });
  expect(Object.values(subjects).every(Boolean)).toBe(true);
});

// Owner, 2026-12-29: "after every 2, 3, 4, you can put one … Just keep it few and far in between."
describe("where the rows go", () => {
  const all = () => true;
  const T = INTERESTS.map((i) => i.id);
  it("uneven gaps, no more than the limit, and never a subject twice", () => {
    const rows = placeRows(T.map((t) => [t]), { has: all, gaps: [1, 2, 3, 2, 4], max: 5, own: true });
    expect([...rows.keys()]).toEqual([0, 2, 5, 7, 11]);
    expect(new Set(rows.values()).size).toBe(5);
    const same = placeRows(Array.from({ length: 12 }, () => ["ai" as const]), { has: all, gaps: [1, 2], max: 5, own: true });
    expect([...same.keys()]).toEqual([0]);
  });
  it("one with nothing to show gives its place to the next entry", () => {
    expect([...placeRows([["communication"], ["data"], ["ai"]], { has: (t) => t !== "communication", gaps: [1, 3], max: 5, own: true })]).toEqual([[1, "data"]]);
    expect(placeRows([["ai"]], { has: () => false, gaps: [1], max: 5 }).size).toBe(0);
  });
  it("a single community still gets one; a second short list on the page doesn't", () => {
    const used = new Set<InterestId>();
    expect([...placeRows([["identity"]], { has: all, gaps: [3, 4], max: 2, used })]).toEqual([[0, "identity"]]);
    expect(placeRows([["ai"], ["data"]], { has: all, gaps: [4, 3], max: 2, used }).size).toBe(0);
  });
  it("in a list of communities the row is about one just above it, nearest first", () => {
    expect([...placeRows([["identity"], ["data"], [], ["ai"]], { has: all, gaps: [3, 4], max: 2 })]).toEqual([[2, "data"]]);
  });
});
