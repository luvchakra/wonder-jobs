import { describe, expect, it } from "vitest";
import { NOTHING_LEARNED, skillUpAnalytics, type ListedCourse, type MemberLearning } from "./analytics";
import { addToLog, type LearnLog } from "./learnLog";
import { skillUpTotals } from "./totals";

const NOW = new Date("2026-12-23T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const course = (slug: string, over: Partial<ListedCourse> = {}): ListedCourse => ({ slug, title: slug.toUpperCase(), area: "Area", summary: "", level: "beginner", interests: ["ai"], skills: [`${slug} skill`], status: "live", open: true, modules: [{ title: "M", lessons: ["1.1", "1.2", "1.3", "1.4"].map((id) => ({ id, title: `L${id}`, goal: "", seconds: 60, file: id })) }], ...over });
const member = (o: Partial<MemberLearning> = {}): MemberLearning => ({ ...NOTHING_LEARNED, ...o });
const learned = (when: Date, log?: LearnLog) => addToLog(log, { key: "a/1.1", seconds: 60, open: true, done: true, touch: true, audio: false }, when);
const totals = (members: MemberLearning[], o: Partial<Parameters<typeof skillUpTotals>[0]> = {}) => skillUpTotals({ courses: [course("a")], members, accounts: members.length, ratings: new Map(), requests: [], at: NOW, ...o });

describe("Skill Up's totals for the dashboard", () => {
  it("holds a period before only once that one is fully recorded, and no shares of time in it", () => {
    const t = totals([member({ days: learned(NOW, learned(ago(1))).days }), member({ days: learned(ago(15)).days })]);
    expect(t.periods.map((p) => [p.days, p.span])).toEqual([[7, "now"], [7, "before"], [30, "now"], [90, "now"]]);
    expect(t.periods[0]).toEqual({ days: 7, span: "now", learners: 1, came_back: 1, opens: 2, lessons_finished: 2, minutes: 2, tests: 0, certificates: 0, touch_pct: 100, audio_pct: 0 });
    expect(t.periods[1]).toMatchObject({ learners: 0, touch_pct: null, audio_pct: null });
  });

  it("has a row for every day since the first one recorded, at most 90, and none before anything is", () => {
    const t = totals([member({ days: learned(NOW, learned(ago(3))).days })]);
    expect(t.recorded_from).toBe("2026-12-20");
    expect(t.by_day.map((d) => [d.day, d.learners, d.minutes])).toEqual([["2026-12-20", 1, 1], ["2026-12-21", 0, 0], ["2026-12-22", 0, 0], ["2026-12-23", 1, 1]]);
    const long = totals([member({ days: learned(ago(200)).days })]).by_day;
    expect([long.length, long[0].day, long.at(-1)!.day]).toEqual([90, "2026-09-25", "2026-12-23"]);
    expect(totals([member()])).toMatchObject({ recorded_from: null, by_day: [], periods: [{ touch_pct: null }, {}, {}] });
  });

  it("names the lesson people leave at only when enough of them did, and counts everyone who stopped", () => {
    const left = (lesson: string) => member({ watched: ["a/1.1"], last: { a: { lesson, at: ago(10).toISOString() } } });
    const three = totals([left("1.2"), left("1.2"), left("1.2"), left("1.3")], { ratings: new Map([["a", { count: 2, average: 4.5 }]]) });
    expect(three.courses).toEqual([{ slug: "a", title: "A", topic: "Area", level: "Beginner", format: "Video", open: true, lessons: 4, learners: 4, finished: 0, minutes: 0, waiting: 0, stopped: 4, stop_lesson: "1.2 L1.2", stop_count: 3, exam_tried: 0, exam_passed: 0, certificates: 0, ratings: 2, stars: 4.5 }]);
    expect(totals([left("1.2"), left("1.2")]).courses[0]).toMatchObject({ stopped: 2, stop_lesson: null, stop_count: null, ratings: 0, stars: null });
  });

  it("names a saved skill only when three members saved it and it can't be an address or a number", () => {
    const saved = ["Falconry", "asha@b.com", "see a/b", "call 98765", "x".repeat(61)];
    const by = (n: number, extra: string[] = []) => Array.from({ length: n }, () => member({ saved: [...saved, ...extra] }));
    expect(totals(by(2)).wanted).toEqual([]);
    const t = totals([...by(3), member({ saved: ["Only mine"] })]);
    expect(t.wanted).toEqual([{ name: "Falconry", members: 3 }]);
    // Admin's page names it as something to improve; here that finding is left out, whatever the count.
    expect(skillUpAnalytics([course("a")], by(2), 2, 30, NOW).improve.some((f) => f.text.includes("Falconry"))).toBe(true);
    for (const x of [t, totals(by(2))]) expect(JSON.stringify(x.findings)).not.toMatch(/Falconry|asha@/);
  });

  it("numbers each period's findings in their order", () => {
    const done = member({ watched: ["1.1", "1.2", "1.3", "1.4"].map((l) => `a/${l}`), days: learned(NOW, learned(ago(1))).days });
    const members = Array.from({ length: 5 }, () => done);
    const t = totals(members);
    const page = skillUpAnalytics([course("a")], members, 5, 30, NOW);
    expect(t.findings.filter((f) => f.days === 30 && f.side === "working")).toEqual(page.working.map((f, i) => ({ days: 30, side: "working", place: i + 1, text: f.text, detail: f.detail })));
    expect(page.working.length).toBeGreaterThan(1);
  });

  it("counts requests by topic, with one row for those without one or with one that no longer exists", () => {
    const t = totals([member({ interests: ["ai"] }), member({ interests: ["ai"] })], { requests: ["ai", "finance", null, "gone"] });
    expect(t.topics).toEqual([{ topic: "AI and automation", interested: 2, courses: 1, requests: 1 }, { topic: "Finance", interested: 0, courses: 0, requests: 1 }, { topic: "No topic chosen", interested: 0, courses: 0, requests: 2 }]);
  });
});
