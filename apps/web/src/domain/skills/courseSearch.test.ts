import { describe, expect, it } from "vitest";
import { COURSES } from "@/server/skillup/courses";
import { searchCourses, searchSkillUp, wordsOf } from "./courseSearch";
import { lessonsOf, type CourseLesson } from "./courses";

const slugs = (q: string) => searchCourses(COURSES, q).map((h) => h.course.slug);
const titles = (q: string) => searchSkillUp(COURSES, q).lessons.map((h) => h.lesson.title);
const ALL = COURSES.flatMap((course) => lessonsOf(course).map((lesson) => ({ course, lesson })));
const same = (a: string, b: string) => wordsOf(a).join(" ") === wordsOf(b).join(" ");

describe("Skill Up's search: a lesson by its name", () => {
  // Owner, 2026-12-29: "I can't find the video even if I search with the full name."
  it("finds The phase gates, first and as a result of its own, however it's typed", () => {
    for (const q of ["the phase gate", "The Phase Gates", "phase gates", "gates phase", "phase gate video", "teh phase gates", "phase gats", "the phasegates", "quantum phase gates", "lesson 1.1 quantum gates"]) {
      const h = searchSkillUp(COURSES, q);
      expect(h.lessons[0], q).toMatchObject({ course: { slug: "quantum-gates-and-entanglement" }, lesson: { id: "1.1" } });
      expect(h, q).toMatchObject({ lessonsLead: true, closest: false });
    }
    // Nothing that only shares "gates".
    expect(titles("the phase gate")).toEqual(["The phase gates"]);
    expect(slugs("the phase gate")).toEqual(["quantum-gates-and-entanglement"]);
  });

  it("puts every lesson first for its own title, ahead of the courses", () => {
    for (const { lesson } of ALL) {
      const h = searchSkillUp(COURSES, lesson.title);
      expect(same(h.lessons[0]?.lesson.title ?? "", lesson.title), lesson.title).toBe(true);
      expect(h.lessonsLead, lesson.title).toBe(true);
      expect(h.lessons.some((x) => x.lesson === lesson), lesson.title).toBe(true);
    }
  });

  it("still has nearly every lesson in the first three when its title is half typed or misspelt", () => {
    const longest = (w: string[]) => w.reduce((b, x, i) => (x.length > w[b].length ? i : b), 0);
    const wrong = (lesson: CourseLesson, by: (word: string) => string) => {
      const w = wordsOf(lesson.title);
      const at = longest(w);
      return w.map((x, i) => (i === at && x.length > 4 ? by(x) : x)).join(" ");
    };
    const ways: [string, (l: CourseLesson) => string][] = [
      ["its end not typed yet", (l) => l.title.slice(0, -2)],
      ["two letters swapped", (l) => wrong(l, (x) => x.slice(0, 2) + x[3] + x[2] + x.slice(4))],
      ["a letter missing", (l) => wrong(l, (x) => x.slice(0, 3) + x.slice(4))],
      ["the words the other way round", (l) => wordsOf(l.title).reverse().join(" ")],
    ];
    // Every seventh lesson, so the whole catalogue is sampled quickly.
    const some = ALL.filter((_, i) => i % 7 === 0);
    for (const [name, way] of ways) {
      const found = some.filter(({ lesson }) => titles(way(lesson)).slice(0, 3).some((t) => same(t, lesson.title)));
      expect(found.length / some.length, name).toBeGreaterThan(0.98);
    }
  });
});

describe("Skill Up's search: courses", () => {
  it("finds a course by title, by skill and by the start of a word", () => {
    expect(slugs("iam season 2")[0]).toBe("iam-season-2");
    expect(slugs("SAML")).toEqual(["iam-season-2"]);
    expect(slugs("market")).toEqual(expect.arrayContaining(["ai-for-marketing", "digital-marketing-basics", "stock-markets-and-trading-basics"]));
    expect(slugs("hr")[0]).toBe("ai-for-hr");
  });

  // What people type, and the course that should come first; the courses lead when the words name a subject.
  it.each([
    ["quantum", "quantum-computing-basics"],
    ["power bi", "power-bi-basics"],
    ["powerbi", "power-bi-basics"],
    ["cyber security", "cybersecurity-basics"],
    ["cybersecurity", "cybersecurity-basics"],
    ["pyhton", "python-for-data-analysis-season-1"],
    ["k8s", "containers-and-kubernetes-basics"],
    ["iam", "iam-season-1"],
    ["sso", "iam-season-2"],
    ["ux", "ux-design-basics"],
    ["ml", "machine-learning-basics"],
    ["financial modeling", "financial-modelling-basics"],
    ["negotiating", "negotiation-basics"],
    ["cicd", "build-and-release-pipelines"],
    ["node js", "web-apis-with-node-js"],
    ["s4hana", "moving-to-sap-s-4hana"],
    ["excel", "spreadsheet-skills"],
  ])("%s", (q, slug) => {
    const h = searchSkillUp(COURSES, q);
    expect(h.courses.slice(0, 2).map((x) => x.course.slug)).toContain(slug);
    expect(h).toMatchObject({ lessonsLead: false, closest: false });
  });

  it("finds the same for a short form and the words it stands for", () => {
    for (const q of ["sso", "single sign on", "single sign-on"]) {
      expect(slugs(q), q).toEqual(["iam-season-2"]);
      expect(titles(q), q).toEqual(["How single sign-on works"]);
    }
  });

  it("finds a course by a lesson, and says which", () => {
    const hit = searchCourses(COURSES, "injection").find((h) => h.course.slug === "application-security-basics");
    expect(hit?.lessons.map((l) => l.title)).toContain("Injection");
  });
});

describe("Skill Up's search: little or nothing found", () => {
  it("offers the closest few when nothing has every word, and says so", () => {
    expect(slugs("saml pickle")).toEqual([]);
    const h = searchSkillUp(COURSES, "saml pickle");
    expect(h.closest).toBe(true);
    expect(h.courses.map((x) => x.course.slug)).toEqual(["iam-season-2"]);
  });

  it("finds nothing for what Skill Up doesn't teach", () => {
    for (const q of ["yoga", "sofa set", "plumber", "cooking python"]) expect(searchSkillUp(COURSES, q), q).toMatchObject({ lessons: [], courses: [], closest: false });
  });

  it("lists everything for no words, and only what is kept", () => {
    expect(slugs("  ")).toHaveLength(COURSES.length);
    const quantum = searchSkillUp(COURSES, "gates", (c) => c.level === "beginner");
    expect(quantum.courses.every((h) => h.course.level === "beginner") && quantum.lessons.every((h) => h.course.level === "beginner")).toBe(true);
  });
});
