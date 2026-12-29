import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { lessonKey, lessonsOf } from "./courses";
import { MAX_PATH, moveInPath, myLearning, nextOnPath, pathProgress, placeIn, resumeLesson, togglePath } from "./learningPath";

const by = (slug: string) => COURSES.find((c) => c.slug === slug)!;
const [a, b, c] = [by("iam-season-1"), by("ai-for-hr"), by("cloud-security-foundations")];
const all = (x: typeof a) => lessonsOf(x).map((l) => lessonKey(x, l));
const slugs = (x: { slug: string }[]) => x.map((y) => y.slug);

describe("learning path", () => {
  it("is empty for a member who has added and opened nothing", () => {
    expect(myLearning(COURSES, { path: [], last: {}, watched: [] })).toEqual({ taking: [], done: [], path: [], next: undefined });
  });

  it("counts a course as taken from the first lesson opened, the latest first", () => {
    const m = myLearning(COURSES, { path: [], last: { [a.slug]: { lesson: "1.1", at: "2026-12-20T10:00:00Z" }, [b.slug]: { lesson: "1.1", at: "2026-12-22T10:00:00Z" } }, watched: [all(c)[0]] });
    expect(slugs(m.taking)).toEqual([b.slug, a.slug, c.slug]);
  });

  it("keeps the member's order, leaves out courses that aren't open, and moves on from a finished one", () => {
    const m = myLearning(COURSES, { path: [b.slug, "gone", a.slug], last: { [b.slug]: { lesson: "1.1", at: "2026-12-22T10:00:00Z" } }, watched: all(b) });
    expect(m.path).toEqual([b, a]);
    expect(m.done).toEqual([b]);
    expect(m.taking).toEqual([]);
    expect(m.next).toBe(a);
  });

  it("leaves a paused course out of what's being taken and what plays next", () => {
    const m = myLearning(COURSES, { path: [a.slug, b.slug], last: { [a.slug]: { lesson: "1.1", at: "2026-12-22T10:00:00Z" } }, watched: [], paused: [a.slug] });
    expect(m.taking).toEqual([]);
    expect(m.next).toBe(b);
    expect(m.path).toEqual([a, b]);
  });

  it("plays on in order, comes back for a skipped course, and stops when nothing is left", () => {
    expect(nextOnPath([a, b, c], { watched: [] }, a.slug)).toBe(b);
    expect(nextOnPath([a, b, c], { watched: [], paused: [b.slug] }, a.slug)).toBe(c);
    expect(nextOnPath([a, b, c], { watched: [] }, c.slug)).toBe(a);
    expect(nextOnPath([a, b], { watched: all(b) }, a.slug)).toBeUndefined();
  });

  it("adds up the whole path", () => {
    const total = lessonsOf(a).length + lessonsOf(b).length;
    expect(pathProgress([a, b], all(b))).toMatchObject({ watched: lessonsOf(b).length, total });
    expect(pathProgress([b], all(b)).minutesLeft).toBe(0);
  });

  it("carries on at the lesson left part-way, then the next one, then any skipped", () => {
    const l = lessonsOf(a);
    const at = (lesson: string) => ({ lesson, at: "2026-12-22T10:00:00Z" });
    expect(resumeLesson(a, undefined, [])).toBe(l[0]);
    expect(resumeLesson(a, at(l[2].id), [])).toBe(l[2]);
    expect(resumeLesson(a, at(l[2].id), [all(a)[2]])).toBe(l[3]);
    expect(resumeLesson(a, at(l[l.length - 1].id), all(a).slice(1))).toBe(l[0]);
    expect(resumeLesson(a, at(l[0].id), all(a))).toBeUndefined();
  });

  it("carries on inside the video left part-way, also one watched before", () => {
    const l = lessonsOf(a);
    const left = (lesson: string, seconds?: number) => ({ lesson, at: "2026-12-29T10:00:00Z", seconds });
    expect(placeIn(l[2], left(l[2].id, 42))).toBe(42);
    expect(resumeLesson(a, left(l[2].id, 42), [])).toBe(l[2]);
    expect(resumeLesson(a, left(l[2].id, 42), all(a))).toBe(l[2]);
    // Another lesson, its first seconds, its very end, or a video shorter than that now: from the beginning.
    expect(placeIn(l[1], left(l[2].id, 42))).toBe(0);
    expect(placeIn(l[2], left(l[2].id, 3))).toBe(0);
    expect(placeIn(l[2], left(l[2].id, l[2].seconds))).toBe(0);
    expect(placeIn({ ...l[2], seconds: 30 }, left(l[2].id, 42))).toBe(0);
    expect(placeIn(l[2], undefined)).toBe(0);
    // Watched to its end, the next one follows; a lesson that's gone starts the course's first unfinished one.
    expect(resumeLesson(a, left(l[2].id), [all(a)[2]])).toBe(l[3]);
    expect(resumeLesson(a, left("9.9", 42), [])).toBe(l[0]);
  });

  it("adds at the end, takes off, and stops at the cap", () => {
    expect(togglePath(["x"], "y")).toEqual(["x", "y"]);
    expect(togglePath(["x", "y"], "x")).toEqual(["y"]);
    expect(togglePath(Array.from({ length: MAX_PATH }, (_, i) => `c${i}`), "y")).toHaveLength(MAX_PATH);
  });

  it("moves a course past its visible neighbour, and nowhere at either end", () => {
    expect(moveInPath(["x", "gone", "y"], ["x", "y"], "y", -1)).toEqual(["y", "gone", "x"]);
    expect(moveInPath(["x", "y"], ["x", "y"], "x", -1)).toEqual(["x", "y"]);
    expect(moveInPath(["x", "y"], ["x", "y"], "y", 1)).toEqual(["x", "y"]);
  });
});
