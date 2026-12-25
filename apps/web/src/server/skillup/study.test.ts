import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));

import type { StudyPack, StudyQuestion, TestId, TestPaper } from "@/domain/skills/study";
import { stateStore } from "@/server/state";
import { certificateByCode, certificateCode, certificatesOf, saveAnswers, saveAssignment, saveTestRules, startTest, submitTest, studyView } from "./study";

const course = { slug: "c", title: "Course C" };
const make = (prefix: string, n: number): StudyQuestion[] => Array.from({ length: n }, (_, i) => ({ id: `${prefix}-${i + 1}`, lesson: `1.${(i % 4) + 1}`, type: "single", q: `Q ${prefix} ${i}?`, options: [`right ${prefix}${i}`, "w1", "w2", "w3"], answer: [0], why: `SECRET-WHY ${i}` }));
const pack: StudyPack = { version: 1, quizzes: { "1": make("q1", 8) }, assessment: make("a", 20), exam: make("x", 48), terms: [["T", "M"]], assignments: [{ module: 1, title: "A", minutes: 10, brief: "B", steps: ["s"], checks: ["c"], model: ["SECRET-MODEL"] }], sheet: [], files: [] };
let n = 0;
let who = "";
beforeEach(async () => {
  who = `t-${++n}`;
  await saveTestRules({});
});
const right = (p: TestPaper) => Object.fromEntries(p.questions.map((q) => [q.id, [q.options.findIndex((o) => o.startsWith("right"))]]));
const sit = async (test: TestId, ok = true, name?: string, now = new Date()) => {
  const p = await startTest(who, course, pack, test, name, now);
  return submitTest(who, course, pack, p.attempt, ok ? right(p) : {}, now);
};

describe("a course's downloads", () => {
  const files = [
    { name: "workbook.pdf", title: "Workbook", about: "", bytes: 900 },
    { name: "flashcards.pdf", title: "Flashcards", about: "", bytes: 500 },
    { name: "all-resources.zip", title: "Everything", about: "", bytes: 1400 },
  ];
  it("leaves out the printed flashcards, whose terms the page has as cards", async () => {
    const v = await studyView(who, course, { ...pack, files });
    expect(v.files.map((f) => [f.name, f.bytes])).toEqual([["workbook.pdf", 900], ["all-resources.zip", 900]]);
    expect(v.terms).toEqual(pack.terms);
  });
  it("keeps them for a course without its terms on the page, so nothing is lost", async () => {
    expect((await studyView(who, course, { ...pack, terms: [], files })).files).toEqual(files);
  });
});

describe("taking a test", () => {
  it("never sends an answer with the questions, and shows them with the mark", async () => {
    const p = await startTest(who, course, pack, "quiz-1");
    expect(JSON.stringify(p)).not.toMatch(/SECRET|"answer":|accept/);
    const m = await submitTest(who, course, pack, p.attempt, right(p));
    expect(m).toMatchObject({ percent: 100, passed: true, right: 8 });
    expect(m.review[0].options[m.review[0].answer[0]]).toMatch(/^right/);
    await expect(submitTest(who, course, pack, p.attempt, {})).rejects.toThrow(/already handed in/);
  });

  it("keeps saved answers and marks, and carries on with the same paper", async () => {
    const p = await startTest(who, course, pack, "assessment");
    const one = p.questions[3].id;
    await saveAnswers(who, "c", pack, p.attempt, { [one]: [2], "not-asked": [1], [p.questions[4].id]: [99] }, [one, "zzz"]);
    const again = await startTest(who, course, pack, "assessment");
    expect(again).toMatchObject({ attempt: p.attempt, answers: { [one]: [2] }, marked: [one], questions: p.questions });
    expect((await studyView(who, course, pack)).running).toEqual(["assessment"]);
  });

  it("hands in what was saved when the time runs out, and ignores answers sent late", async () => {
    const t0 = new Date("2026-12-23T05:00:00Z");
    const p = await startTest(who, course, pack, "assessment", undefined, t0);
    await saveAnswers(who, "c", pack, p.attempt, right(p), [], new Date(t0.getTime() + 5 * 60_000));
    const late = new Date(t0.getTime() + 40 * 60_000);
    await expect(saveAnswers(who, "c", pack, p.attempt, {}, [], late)).rejects.toThrow(/time is up/);
    const v = await studyView(who, course, pack, late);
    expect(v.results.assessment).toEqual({ best: 100, passed: true, tries: 1 });
    expect(v.running).toEqual([]);

    const q = await startTest(who, course, pack, "assessment", undefined, t0);
    expect((await submitTest(who, course, pack, q.attempt, right(q), late)).percent).toBe(0);
  });
});

describe("what a test leaves for the analytics", () => {
  it("is when and how it went, and which questions were right, in this member's own document", async () => {
    await sit("quiz-1", true, undefined, new Date("2026-12-23T05:00:00Z"));
    await sit("quiz-1", false, undefined, new Date("2026-12-23T06:00:00Z"));
    const doc = (await stateStore.get(who, "wj.study"))!.state as { log: unknown[]; asked: Record<string, unknown> };
    expect(doc.log).toEqual([{ slug: "c", test: "quiz-1", percent: 100, passed: true, at: "2026-12-23T05:00:00.000Z", seconds: 0 }, { slug: "c", test: "quiz-1", percent: 0, passed: false, at: "2026-12-23T06:00:00.000Z", seconds: 0 }]);
    expect(doc.asked["c/quiz-1/q1-1"]).toEqual([2, 1]);
  });
});

describe("the certification exam", () => {
  it("opens after the assessment, never shows answers, and gives a certificate anyone with the link can check", async () => {
    await expect(startTest(who, course, pack, "exam", "Asha Rao")).rejects.toThrow(/assessment first/);
    await sit("assessment");
    await expect(startTest(who, course, pack, "exam", "<x>")).rejects.toThrow(/your name/);
    const p = await startTest(who, course, pack, "exam", "Asha Rao");
    expect(p.questions).toHaveLength(30);
    const m = await submitTest(who, course, pack, p.attempt, right(p));
    expect(m.review).toEqual([]);
    expect(m.certificate).toMatchObject({ name: "Asha Rao", course: "Course C", percent: 100 });
    const code = m.certificate!.code;
    expect(code).not.toContain(who);
    expect(await certificateByCode(code)).toMatchObject({ name: "Asha Rao" });
    expect(await certificatesOf(who)).toHaveLength(1);
    // Always one character off: a fixed ending could, by chance, be the code's own.
    const tampered = `${code[0] === "A" ? "B" : "A"}${code.slice(1)}`;
    for (const bad of ["x", tampered, certificateCode("someone-else", "zz")]) expect(await certificateByCode(bad)).toBeNull();
    await expect(startTest(who, course, pack, "exam", "Asha Rao")).rejects.toThrow(/already passed/);
    // Deleting the account removes the document, and the link with it.
    await stateStore.remove(who, "wj.study");
    expect(await certificateByCode(code)).toBeNull();
  });

  it("counts a try from its start, then makes the member wait", async () => {
    await sit("assessment");
    const t0 = new Date();
    for (let i = 0; i < 3; i++) expect((await sit("exam", false, "Asha", t0)).passed).toBe(false);
    await expect(startTest(who, course, pack, "exam", "Asha", t0)).rejects.toThrow(/used your tries/);
    expect((await startTest(who, course, pack, "exam", "Asha", new Date(t0.getTime() + 25 * 3_600_000))).questions).toHaveLength(30);
  });

  it("follows the admin's rules, but not in the middle of a test", async () => {
    await saveTestRules({ examNeedsAssessment: false, examQuestions: 10, examPass: 100, certificates: false, quizzes: false });
    await expect(startTest(who, course, pack, "quiz-1")).rejects.toThrow(/isn't open/);
    const p = await startTest(who, course, pack, "exam", "Asha");
    expect(p).toMatchObject({ pass: 100 });
    expect(p.questions).toHaveLength(10);
    await saveTestRules({ examPass: 1 });
    const answers = right(p);
    delete answers[p.questions[0].id];
    expect(await submitTest(who, course, pack, p.attempt, answers)).toMatchObject({ percent: 90, passed: false });
    await saveTestRules({ examNeedsAssessment: false, examClosed: ["c"] });
    await expect(startTest(who, course, pack, "exam", "Asha")).rejects.toThrow(/isn't open/);
  });
});

describe("assignments", () => {
  it("shows the model answer only once the member's own is saved", async () => {
    expect(JSON.stringify(await studyView(who, course, pack))).not.toContain("SECRET");
    await expect(saveAssignment(who, "c", pack, 1, "short")).rejects.toThrow(/first/);
    expect((await saveAssignment(who, "c", pack, 1, "My own answer, long enough.")).model).toEqual(["SECRET-MODEL"]);
    expect((await studyView(who, course, pack)).assignments[0]).toMatchObject({ saved: { text: "My own answer, long enough." }, model: ["SECRET-MODEL"] });
  });
});
