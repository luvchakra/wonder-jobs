import { describe, expect, it } from "vitest";
import { courseFor, courseMinutes, courseProgress, lessonsOf, type Course } from "@/domain/skills/courses";
import { COURSES, coursesFor } from "./courses";

const lesson = (id: string) => ({ id, title: `L${id}`, goal: "G", seconds: 90, file: `${id.replace(".", "-")}-l` });
const course = (slug: string, status: Course["status"] = "live", skills = ["IAM", "Identity & Access Management"]): Course => ({ slug, title: slug, area: "A", summary: "S", level: "beginner", interests: ["identity"], skills, status, modules: [{ title: "M", lessons: [lesson("1.1"), lesson("1.2")] }] });

describe("WonderWorks courses", () => {
  it("shows a draft only to a platform admin", () => {
    const all = [course("d", "draft"), course("l")];
    expect(coursesFor(false, true, all).map((c) => c.slug)).toEqual(["l"]);
    expect(coursesFor(true, true, all).map((c) => c.slug)).toEqual(["d", "l"]);
  });

  it("offers members nothing until the video storage is set up, since no lesson would play", () => {
    expect(coursesFor(false, false, [course("l")])).toEqual([]);
    expect(coursesFor(true, false, [course("l")])).toHaveLength(1);
  });

  it("offers a live written course without the video storage, and a draft one never", () => {
    const written = (slug: string, status: Course["status"]): Course => ({ ...course(slug, status), modules: [{ title: "M", lessons: [{ id: "1.1", title: "L", goal: "G", seconds: 90, written: true }] }] });
    expect(coursesFor(false, false, [written("w", "live"), written("d", "draft"), course("l")]).map((c) => c.slug)).toEqual(["w"]);
  });

  it("links a course to the skills it teaches by exact name only", () => {
    const all = [course("l")];
    expect(courseFor(all, "iam")?.slug).toBe("l");
    expect(courseFor(all, "Identity & Access Management (IAM)")?.slug).toBe("l");
    expect(courseFor(all, "Miami")).toBeUndefined();
    expect(courseFor(all, "Security")).toBeUndefined();
    expect(courseFor(all, "")).toBeUndefined();
  });

  it("counts progress per course, and ignores another course's lessons", () => {
    const c = course("a");
    expect(courseProgress(c, ["b/1.1"])).toMatchObject({ watched: 0, total: 2, next: { id: "1.1" } });
    expect(courseProgress(c, ["a/1.1"])).toMatchObject({ watched: 1, next: { id: "1.2" } });
    expect(courseProgress(c, ["a/1.1", "a/1.2"]).next).toBeUndefined();
  });

  it("has well-formed courses: unique, with a bucket-safe name and a length for every lesson", () => {
    expect(new Set(COURSES.map((c) => c.slug)).size).toBe(COURSES.length);
    for (const c of COURSES) {
      expect(c.slug).toMatch(/^[a-z0-9-]+$/);
      const lessons = lessonsOf(c);
      expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
      for (const l of lessons) {
        // A lesson is either a video or to read, never both or neither.
        expect(!!l.file).toBe(!l.written);
        if (l.file) {
          expect(l.file).toMatch(/^\d-\d-[a-z0-9-]+$/);
          expect(l.file.startsWith(l.id.replace(".", "-"))).toBe(true);
        }
        expect(l.seconds).toBeGreaterThan(30);
      }
      expect(courseMinutes(c)).toBeGreaterThan(0);
    }
  });
});
