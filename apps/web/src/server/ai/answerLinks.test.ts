import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { isModuleId } from "@/modules/registry";
import { answerPlaces, coursesAbout } from "./answerLinks";

const page = (href: string) => {
  const path = href.split(/[?#]/)[0];
  const own = /^\/app\/m\/([^/]+)$/.exec(path);
  return own ? isModuleId(own[1]) : existsSync(join(__dirname, "../../app", path, "page.tsx"));
};

describe("the pages an answer may link to", () => {
  it("all exist, each once", () => {
    const places = answerPlaces();
    for (const p of places) expect(page(p.href), p.href).toBe(true);
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
    expect(new Set(places.map((p) => p.href)).size).toBe(places.length);
  });
  it("offers the courses that share the question's words, and only from those given", () => {
    const about = (q: string) => coursesAbout(COURSES, q).map((l) => l.id);
    expect(about("How do I negotiate salary?")[0]).toBe("course-negotiation-basics");
    expect(about("tell me about quantum computing")[0]).toContain("quantum");
    expect(about("what should I do?")).toEqual([]);
    expect(coursesAbout([], "How do I negotiate salary?")).toEqual([]);
    expect(coursesAbout(COURSES, "python").length).toBeLessThanOrEqual(6);
  });
});
