import { describe, expect, it } from "vitest";
import { courseFor, courseMinutes, lessonsOf, type Course } from "@/domain/skills/courses";
import { COURSES, coursesFor } from "./courses";

const course = (status: Course["status"]): Course => ({ slug: status, title: "T", summary: "S", skills: ["IAM", "Identity & Access Management"], status, modules: [{ title: "M", lessons: [{ id: "1.1", title: "L", goal: "G", seconds: 90, youtubeId: null }] }] });

describe("WonderWorks courses", () => {
  it("shows a draft only to a platform admin", () => {
    const all = [course("draft"), course("live")];
    expect(coursesFor(false, all).map((c) => c.slug)).toEqual(["live"]);
    expect(coursesFor(true, all).map((c) => c.slug)).toEqual(["draft", "live"]);
  });

  it("links a course to the skills it teaches by exact name only", () => {
    const all = [course("live")];
    expect(courseFor(all, "iam")?.slug).toBe("live");
    expect(courseFor(all, "Identity & Access Management (IAM)")?.slug).toBe("live");
    expect(courseFor(all, "Miami")).toBeUndefined();
    expect(courseFor(all, "Security")).toBeUndefined();
    expect(courseFor(all, "")).toBeUndefined();
  });

  it("has well-formed lessons, one video each, and every video in place before a course goes live", () => {
    expect(new Set(COURSES.map((c) => c.slug)).size).toBe(COURSES.length);
    for (const c of COURSES) {
      const lessons = lessonsOf(c);
      expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
      const ids = lessons.map((l) => l.youtubeId).filter((v): v is string => !!v);
      for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(new Set(ids).size).toBe(ids.length);
      if (c.status === "live") expect(ids).toHaveLength(lessons.length);
      expect(courseMinutes(c)).toBeGreaterThan(0);
    }
  });
});
