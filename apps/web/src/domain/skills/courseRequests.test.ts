import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { COVERS_MAX, readRequest, similarCourses, topicKey } from "./courseRequests";

const found = (topic: string, covers?: string) => similarCourses(COURSES, { topic, covers }, 5);
const same = (topic: string) => found(topic).filter((s) => s.same).map((s) => s.course.title);

describe("courses that already cover a request", () => {
  it("finds one however it's asked for", () => {
    for (const topic of ["Kubernetes", "a course on kubernetes for beginners", "k8s", "I want to learn Kubernetes"]) expect(same(topic), topic).toContain("Kubernetes in Practice");
    for (const topic of ["ML", "machine learning"]) expect(same(topic)[0], topic).toBe("Machine Learning Basics");
    expect(same("Python for data analysis")[0]).toBe("Python for Data Analysis Season 1");
    expect(same("Terraform")).toEqual(["Infrastructure as Code"]);
  });
  it("says nothing for something Skill Up doesn't have, or for words that name no subject", () => {
    for (const topic of ["Rust programming", "Photoshop", "French language", "C++", "the basics of", "", "py"]) expect(found(topic), topic).toEqual([]);
  });
  it("calls a course that covers only part of it close, not the same", () => {
    const hits = found("quantum machine learning");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((s) => !s.same)).toBe(true);
  });
  it("uses skills named in the details", () => {
    expect(found("Get better at my job", "Docker, Kubernetes and containers").map((s) => s.course.title)).toContain("Containers and Kubernetes Basics");
  });
});

describe("a request", () => {
  it("needs a topic and what to cover, and drops a choice that isn't offered", () => {
    expect(readRequest({ topic: " ", covers: "Charts and filters" })).toMatchObject({ problem: { field: "topic" } });
    expect(readRequest({ topic: "Tableau", covers: "x" })).toMatchObject({ problem: { field: "covers" } });
    expect(readRequest({ topic: "Tableau", covers: "x".repeat(COVERS_MAX + 1) })).toMatchObject({ problem: { field: "covers" } });
    expect(readRequest({ topic: " Tableau  dashboards ", covers: "Charts and filters", level: "expert", field: "data", goal: "job", format: null })).toEqual({ input: { topic: "Tableau dashboards", covers: "Charts and filters", field: "data", goal: "job" } });
  });
  it("counts the same topic in other words as one", () => {
    expect(topicKey("Learn Tableau dashboards")).toBe(topicKey("tableau dashboard basics"));
    expect(topicKey("Tableau")).not.toBe(topicKey("Photoshop"));
  });
});
