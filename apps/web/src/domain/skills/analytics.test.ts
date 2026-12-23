import { describe, expect, it } from "vitest";
import { courseAnalytics, NOTHING_LEARNED, readPeriod, skillUpAnalytics, type ListedCourse, type MemberLearning } from "./analytics";
import { addToLog, dayOf, KEEP_DAYS, type LearnLog } from "./learnLog";

const NOW = new Date("2026-12-23T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const course = (slug: string, over: Partial<ListedCourse> = {}): ListedCourse => ({ slug, title: slug.toUpperCase(), area: "AI", summary: "", level: "beginner", interests: ["ai"], skills: [`${slug} skill`], status: "live", open: true, modules: [{ title: "M", lessons: ["1.1", "1.2", "1.3", "1.4"].map((id) => ({ id, title: `L${id}`, goal: "", seconds: 60, file: id })) }], ...over });
const member = (o: Partial<MemberLearning> = {}): MemberLearning => ({ ...NOTHING_LEARNED, ...o });
const seen = (slug: string, n: number) => ["1.1", "1.2", "1.3", "1.4"].slice(0, n).map((l) => `${slug}/${l}`);
const learned = (when: Date, key: string, seconds = 60, log?: LearnLog) => addToLog(log, { key, seconds, open: true, done: true, touch: true, audio: false }, when);

describe("the learning log", () => {
  it("adds up a day, in India's time, and lets days over a year old go", () => {
    expect(dayOf(new Date("2026-12-23T19:00:00Z"))).toBe("2026-12-24");
    let log = learned(NOW, "a/1.1", 100);
    log = addToLog(log, { key: "a/1.1", seconds: 50.4, open: false, done: false, touch: false, audio: true }, NOW);
    expect(log.days["2026-12-23"]).toEqual({ lessons: { "a/1.1": [1, 150, 1] }, touch: 100, audio: 50 });
    const later = learned(new Date(NOW.getTime() + KEEP_DAYS * 86_400_000), "a/1.2", 10, log);
    expect(Object.keys(later.days)).toEqual(["2027-12-23"]);
  });
  it("never takes more than one report could hold, or less than nothing", () => {
    expect(learned(NOW, "a/1.1", 1e9).days["2026-12-23"].lessons["a/1.1"][1]).toBe(900);
    expect(learned(NOW, "a/1.1", -5).days["2026-12-23"].lessons["a/1.1"][1]).toBe(0);
  });
});

describe("Skill Up's figures", () => {
  it("counts a period and the one before it, only once that one is fully recorded", () => {
    const members = [member({ days: learned(NOW, "a/1.1", 120, learned(ago(1), "a/1.1")).days }), member({ days: learned(ago(8), "a/1.2").days, certificates: [{ slug: "a", at: ago(9).toISOString() }] })];
    const v = skillUpAnalytics([course("a")], members, 10, 7, NOW);
    expect(v.now).toMatchObject({ learners: 1, returning: 1, opens: 2, finished: 2, minutes: 3, certificates: 0 });
    expect(v.before).toBeNull();
    const longer = skillUpAnalytics([course("a")], [...members, member({ days: learned(ago(20), "a/1.1").days })], 10, 7, NOW);
    expect(longer.before).toMatchObject({ learners: 1, certificates: 1 });
    expect(v.chart).toHaveLength(7);
    expect(v.chart.at(-1)).toMatchObject({ from: "2026-12-23", to: "2026-12-23", learners: 1, minutes: 2 });
    const quarter = skillUpAnalytics([course("a")], members, 10, 90, NOW).chart;
    expect([quarter.length, quarter.at(-1)!.to]).toEqual([13, "2026-12-23"]);
    expect(v.touch).toBe(1);
  });

  it("says how a course does from what was finished before the log began too", () => {
    const members = [...Array.from({ length: 4 }, () => member({ watched: seen("a", 4) })), member({ watched: seen("a", 2) }), member({ path: ["a"] }), member({ paused: ["a"], last: { a: { lesson: "1.1", at: ago(1).toISOString() } } })];
    const v = skillUpAnalytics([course("a"), course("b")], members, 9, 30, NOW);
    expect(v.courses[0]).toMatchObject({ learners: 6, finished: 4, onPath: 1, waiting: 1, paused: 1, health: "working" });
    expect(v.courses[0].completion).toBeCloseTo(4 / 6);
    expect(v.courses[1]).toMatchObject({ learners: 0, completion: null, health: "unopened" });
    expect(v.funnel.map((f) => f.count)).toEqual([9, 6, 5, 4, 0]);
    expect(v.working[0]).toMatchObject({ slug: "a", text: "67% of learners finish A" });
    expect(v.improve.map((f) => f.text)).toEqual(["1 open course hasn't been started by anyone"]);
  });

  it("finds the lesson people leave at, but not from people who opened it this week", () => {
    const left = (days: number) => member({ watched: seen("a", 1), last: { a: { lesson: "1.2", at: ago(days).toISOString() } } });
    const v = skillUpAnalytics([course("a")], Array.from({ length: 6 }, () => left(10)), 6, 30, NOW);
    expect(v.improve[0]).toMatchObject({ slug: "a", text: "Learners leave A at lesson 1.2" });
    const c = courseAnalytics(course("a"), [...Array.from({ length: 6 }, () => left(10)), left(2)], null, NOW);
    expect(c.leaving).toBe("1.2");
    expect(c.lessons.map((l) => [l.reached, l.finished, l.stopped])).toEqual([[7, 7, 0], [7, 0, 6], [0, 0, 0], [0, 0, 0]]);
  });

  it("judges nothing from fewer than five learners", () => {
    const v = skillUpAnalytics([course("a")], Array.from({ length: 4 }, () => member({ watched: seen("a", 1), last: { a: { lesson: "1.1", at: ago(30).toISOString() } } })), 4, 30, NOW);
    expect(v.courses[0].health).toBe("early");
    expect([v.working, v.improve]).toEqual([[], []]);
  });

  it("points at a test most fail and the questions behind it", () => {
    const fail = member({ watched: seen("a", 4), results: { a: { exam: { best: 40, passed: false, tries: 2 } } }, asked: { "a/exam/x1": [1, 0], "a/exam/x2": [1, 1] }, log: [{ slug: "a", test: "exam", percent: 40, passed: false, at: NOW.toISOString(), seconds: 600 }] });
    const members = Array.from({ length: 5 }, () => fail);
    const v = skillUpAnalytics([course("a")], members, 5, 30, NOW);
    expect(v.courses[0]).toMatchObject({ health: "improve", exam: { tried: 5, passed: 0, average: 0.4 } });
    expect(v.improve.map((f) => f.text)).toEqual(["Most learners fail the exam of A", "1 question in A is mostly answered wrong"]);
    expect(v.now.tests).toBe(5);
    const q = { id: "x1", lesson: "1.3", type: "single" as const, q: "Which?", options: ["a"], answer: [0], why: "SECRET" };
    const c = courseAnalytics(course("a"), members, { version: 1, quizzes: {}, assessment: [], exam: [q], terms: [], assignments: [], sheet: [], files: [] }, NOW);
    expect(c.questions).toEqual([{ test: "Certification exam", asked: 5, right: 0, question: "Which?", lesson: "1.3" }]);
    expect(c.tests).toMatchObject([{ test: "exam", tried: 5, minutes: 10 }]);
  });

  it("lists skills with no course only when two or more members saved them", () => {
    const v = skillUpAnalytics([course("a")], [member({ saved: ["Kubernetes", "a skill", "My own secret"] }), member({ saved: ["kubernetes", "a skill"] })], 2, 30, NOW);
    expect(v.wanted).toEqual([{ key: "Kubernetes", count: 2 }]);
  });

  it("takes only the periods offered", () => {
    expect([readPeriod("7"), readPeriod("9999"), readPeriod(null)]).toEqual([7, 30, 30]);
  });
});
