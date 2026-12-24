import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { COURSE_SERIES, courseSeries, placeOf, seriesOf } from "./courseSeries";
import type { Course } from "./courses";

const of = (slug: string) => COURSES.find((c) => c.slug === slug)!;
const tabsOf = (slug: string, courses: readonly Course[] = COURSES) => courseSeries(of(slug), courses)?.tabs.map((t) => `${t.label}: ${t.course.slug}`);

describe("courses on one topic", () => {
  it("go together whatever the first one is called", () => {
    expect(tabsOf("ai-governance-season-2")).toEqual(["Basic: ai-governance-foundations", "Intermediate: ai-governance-season-2", "Advanced: ai-governance-season-3"]);
    expect(tabsOf("security-operations-basics")).toHaveLength(3);
    expect(tabsOf("prompt-writing-for-work")).toEqual(["Basic: prompt-writing-for-work", "Intermediate: advanced-prompt-writing"]);
    expect(tabsOf("quantum-gates-and-entanglement")).toEqual(["Basic: quantum-computing-basics", "Programming: quantum-programming", "Intermediate: quantum-gates-and-entanglement"]);
  });
  it("a second course at the same level is named by what it covers", () => {
    expect(courseSeries(of("ai-app-security"), COURSES)?.tabs.map((t) => t.label)).toEqual(["Intermediate", "Agents and tools", "Advanced"]);
    expect(courseSeries(of("application-security-basics"), COURSES)?.tabs.map((t) => t.label)).toEqual(["Intermediate", "Advanced", "Architecture"]);
  });
  it("no two tabs of a series read the same, even after an admin changes a level", () => {
    for (const c of COURSES) {
      const labels = courseSeries(c, COURSES)?.tabs.map((t) => t.label) ?? [];
      expect(new Set(labels).size, c.slug).toBe(labels.length);
      // Each is a real name, not a number added to tell two apart: name it in `tabs`.
      expect(labels.filter((l) => /\d$/.test(l)), `${c.slug}: name it in COURSE_SERIES tabs`).toEqual([]);
    }
    const changed = COURSES.map((c) => (c.slug === "iam-season-2" ? { ...c, level: "beginner" as const } : c));
    expect(tabsOf("iam-season-1", changed)).toEqual(["Basic: iam-season-1", "Basic 2: iam-season-2", "Advanced: iam-season-3"]);
  });
  it("shows only the courses this member sees, and one left alone is a course like any other", () => {
    const seen = COURSES.filter((c) => c.slug !== "iam-season-2");
    expect(tabsOf("iam-season-1", seen)).toEqual(["Basic: iam-season-1", "Advanced: iam-season-3"]);
    expect(courseSeries(of("iam-season-1"), [of("iam-season-1"), of("sap-basics")])).toBeUndefined();
    expect(courseSeries(of("sap-basics"), COURSES)).toBeUndefined();
  });
  it("a new course joins by its slug, and a series not listed gets a name but no picture", () => {
    const later: Course = { ...of("iam-season-3"), slug: "ai-governance-season-4", title: "AI Governance Season 4" };
    expect(seriesOf(later, [...COURSES, later]).map((c) => c.slug)).toEqual(["ai-governance-foundations", "ai-governance-season-2", "ai-governance-season-3", "ai-governance-season-4"]);
    const next: Course = { ...of("investing-basics"), slug: "investing-season-2", title: "Investing Season 2", level: "intermediate" };
    const s = courseSeries(next, [...COURSES, next]);
    expect(s).toMatchObject({ id: "investing", name: "Investing", tabs: [{ label: "Basic" }, { label: "Intermediate" }] });
    expect(s?.cover).toBeUndefined();
  });
  it("every series listed has its courses, a name of its own and both sizes of its cover", () => {
    for (const s of COURSE_SERIES) {
      const own = COURSES.filter((c) => placeOf(c.slug).id === s.id);
      expect(own.length, s.id).toBeGreaterThan(1);
      const slugs = own.map((c) => c.slug);
      for (const slug of [...(s.courses ?? []), ...Object.keys(s.tabs ?? {})]) expect(slugs, slug).toContain(slug);
      const cover = courseSeries(own[0], COURSES)!.cover!;
      for (const file of [cover.wide, cover.phone]) expect(existsSync(`public${file}`), file).toBe(true);
    }
    expect(new Set(COURSE_SERIES.map((s) => s.name)).size).toBe(COURSE_SERIES.length);
  });
});
