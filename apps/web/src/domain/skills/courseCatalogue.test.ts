import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { courseBrief, coursesForFind, coursesForSearch, coursesPicked, INTERESTS, prefsFromProfile, searchCourses, suggestCourses, topicsOf } from "./courseCatalogue";
import { lessonKey, lessonsOf, thumbnailOf, THUMBNAILS } from "./courses";

const by = (slug: string) => COURSES.find((c) => c.slug === slug)!;
const slugs = (q: string) => searchCourses(COURSES, q).map((h) => h.course.slug);
const none = { interests: [] };

describe("course catalogue", () => {
  it("every course names a level and known interests", () => {
    for (const c of COURSES) {
      expect(["beginner", "intermediate", "advanced"]).toContain(c.level);
      expect(c.interests.length).toBeGreaterThan(0);
      for (const i of c.interests) expect(INTERESTS.map((x) => x.id)).toContain(i);
    }
  });

  it("names only thumbnails that exist, for courses that exist", () => {
    for (const slug of THUMBNAILS) {
      expect(by(slug), slug).toBeDefined();
      expect(existsSync(`public${thumbnailOf(slug)}`), slug).toBe(true);
      for (const l of lessonsOf(by(slug))) expect(existsSync(`public${thumbnailOf(slug, l.id)}`), `${slug} ${l.id}`).toBe(true);
    }
  });

  it("finds a course by title, by skill and by the start of a word", () => {
    expect(slugs("iam season 2")[0]).toBe("iam-season-2");
    expect(slugs("SAML")).toEqual(["iam-season-2"]);
    expect(slugs("market")[0]).toBe("ai-for-marketing");
    expect(slugs("hr")[0]).toBe("ai-for-hr");
  });

  it("finds a course by a lesson, and says which", () => {
    const hit = searchCourses(COURSES, "injection").find((h) => h.course.slug === "application-security-basics");
    expect(hit?.lessons.map((l) => l.title)).toContain("Injection");
  });

  it("needs every word, and lists everything for no words", () => {
    expect(slugs("saml pickle")).toEqual([]);
    expect(slugs("  ")).toHaveLength(COURSES.length);
  });

  it("reads experience and interests from the profile, whole words only", () => {
    const p = { yearsExperience: 12, headline: "IAM Lead", careerGoal: "", skills: [{ name: "Saviynt" }], growthAreas: [] };
    expect(prefsFromProfile(p)).toEqual({ experience: "senior", interests: ["identity"] });
    // "Chair" holds "hr"-like letters and "Maintenance" holds "ai": neither is an interest.
    expect(prefsFromProfile({ ...p, yearsExperience: 0, headline: "Maintenance chair", skills: [] })).toEqual(none);
  });

  it("suggests what jobs ask for first, then interests at the right level, each with its reason", () => {
    const s = suggestCourses(COURSES, { prefs: { experience: "senior", interests: ["identity"] }, gaps: ["SIEM"], watched: [] });
    expect(s[0]).toMatchObject({ course: { slug: "security-operations-basics" }, why: "Your jobs ask for SIEM" });
    expect(s[1]).toMatchObject({ course: { slug: "iam-season-3" }, why: "Your interest: Identity and access" });
    expect(s.some((x) => x.course.slug === "ai-for-sales")).toBe(false);
  });

  it("suggests nothing to someone who has said nothing, and never a course already started", () => {
    expect(suggestCourses(COURSES, { prefs: none, gaps: [], watched: [] })).toEqual([]);
    const iam = by("iam-season-1");
    const watched = [lessonKey(iam, lessonsOf(iam)[0])];
    expect(suggestCourses(COURSES, { prefs: { interests: ["identity"] }, gaps: [], watched }).map((x) => x.course.slug)).not.toContain("iam-season-1");
    expect(suggestCourses(COURSES, { prefs: { interests: ["identity"] }, gaps: [], watched: [], skip: ["iam-season-1"] }).map((x) => x.course.slug)).not.toContain("iam-season-1");
  });

  it("offers only topics that have a course", () => {
    expect(topicsOf([by("ai-for-hr")]).map((t) => t.id)).toEqual(["ai", "hr"]);
  });
});

describe("courses for a search on Find", () => {
  const all = COURSES.map(courseBrief);
  const find = (query: string, skills?: string[][], skip?: string[]) => coursesForSearch(all, { query, skills, skip });
  const got = (...a: Parameters<typeof find>) => find(...a).map((h) => h.course.slug);

  it("puts the course the words name first, and at most three", () => {
    expect(got("IAM director in Mumbai")[0]).toBe("iam-season-1");
    expect(got("python developer")[0]).toBe("python-for-data-analysis-season-1");
    expect(got("IAM director")).toHaveLength(3);
    expect(got("marketing manager")[0]).toBe("digital-marketing-basics");
    expect(got("ux designer")[0]).toBe("ux-design-basics");
    expect(got("interior designer")).not.toContain("ux-design-basics");
  });

  it("suggests nothing when no course fits", () => {
    for (const q of ["", "plumber", "civil engineer", "security guard", "barista in Pune"]) expect(got(q), q).toEqual([]);
  });

  it("counts the listings that ask for what a course teaches, and needs two of them", () => {
    const [first] = find("civil engineer", [["AutoCAD", "excel"], ["Excel"], ["Surveying"]]);
    expect(first.course.slug).toBe("spreadsheet-skills");
    expect(first.asked?.listings).toBe(2);
    expect(got("civil engineer", [["Excel"], ["AutoCAD"]])).toEqual([]);
  });

  it("reads a loose word as the field once the listings back it", () => {
    expect(got("security analyst", [["SIEM"], ["SIEM", "SOC"]])[0]).toBe("security-operations-basics");
  });

  it("leaves out the courses to skip", () => {
    expect(got("IAM director", undefined, ["iam-season-1"])).not.toContain("iam-season-1");
  });
});

describe("Find's row, whatever is searched", () => {
  const all = COURSES.map(courseBrief);
  const got = (o: Parameters<typeof coursesForFind>[1]) => coursesForFind(all, o).map((h) => h.course);

  it("reads insurance work as finance", () => {
    expect(got({ query: "reinsurance" })[0].interests).toContain("finance");
  });

  it("takes the field from the listings' titles when the words name none", () => {
    const titles = ["Accounting lead", "Data analyst", "Senior data engineer", "Clerk"];
    expect(coursesForSearch(all, { query: "zurich", titles })[0].course.interests).toContain("data");
    expect(coursesForSearch(all, { query: "zurich", titles: ["Data analyst", "Clerk", "Cook"] })).toEqual([]);
  });

  it("with no words, shows what the place is about, else the member's interests, else the catalogue's first, never one to skip", () => {
    expect(got({ query: "", about: "Teaching" })[0].slug).toBe("ai-for-teachers");
    expect(got({ query: "", interests: ["quantum"] }).every((c) => c.interests.includes("quantum"))).toBe(true);
    expect(got({ query: "", max: 2 }).map((c) => c.slug)).toEqual(all.slice(0, 2).map((c) => c.slug));
    expect(got({ query: "", skip: all.map((c) => c.slug) })).toEqual([]);
  });

  it("never fills a search with the member's interests or the place's own subject", () => {
    for (const query of ["psychology", "sofa", "pastry chef"]) expect(got({ query, about: "Teaching", interests: ["identity"] })).toEqual([]);
  });
});

describe("a model's picks on Find", () => {
  const all = COURSES.map(courseBrief);
  const got = (slugs: string[], o: Partial<Parameters<typeof coursesPicked>[2]> = {}) => coursesPicked(all, slugs, { query: "reinsurance", ...o });

  it("keeps its order and the real count, and drops what isn't listed or is to skip", () => {
    const skills = [["Excel"], ["Excel"]];
    const row = got(["ai-for-finance", "made-up", "spreadsheet-skills", "statistics-for-work"], { skills, skip: ["statistics-for-work"] });
    expect(row.map((x) => x.course.slug)).toEqual(["ai-for-finance", "spreadsheet-skills"]);
    expect(row[1].asked).toMatchObject({ listings: 2 });
    expect(row[0].asked).toBeUndefined();
  });

  it("shows no course when it says none fits, though words would match", () => {
    expect(got([])).toEqual([]);
  });
});
