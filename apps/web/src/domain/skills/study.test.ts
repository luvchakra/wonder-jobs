import { describe, expect, it } from "vitest";
import { certificateName, cleanRules, draw, earned, examStanding, markPaper, RULES_DEFAULT, type StudyQuestion } from "./study";

const base = { lesson: "1.1", q: "?", why: "Because." };
const single: StudyQuestion = { ...base, id: "s", type: "single", options: ["a", "b", "c", "d"], answer: [2] };
const multi: StudyQuestion = { ...base, id: "m", type: "multi", options: ["a", "b", "c", "d", "e"], answer: [0, 3] };
const match: StudyQuestion = { ...base, id: "t", type: "match", left: ["x", "y", "z", "w"], options: ["1", "2", "3", "4"], answer: [3, 0, 1, 2] };
const order: StudyQuestion = { ...base, id: "o", type: "order", options: ["b", "a", "c", "d"], answer: [1, 0, 2, 3] };
const fill: StudyQuestion = { ...base, id: "f", type: "fill", options: [], answer: [], accept: ["1,200", "twelve hundred", "LEFT JOIN"] };
const rules = { pass: 70, penalty: 0, partMarks: false };

describe("marking", () => {
  it("gives a full mark only for the whole right answer", () => {
    expect(earned(single, [2], false)).toBe(1);
    expect(earned(single, [1], false)).toBe(0);
    expect(earned(multi, [3, 0], false)).toBe(1);
    expect(earned(multi, [0], false)).toBe(0);
    expect(earned(multi, [0, 3, 4], false)).toBe(0);
    expect(earned(match, [3, 0, 1, 2], false)).toBe(1);
    expect(earned(match, [3, 0, 1, -1], false)).toBe(0);
    expect(earned(order, [1, 0, 2, 3], false)).toBe(1);
    expect(earned(order, [0, 1, 2, 3], false)).toBe(0);
  });
  it("reads a typed answer as a person would", () => {
    for (const s of ["1200", " 1,200. ", "Rs 1200", "₹1,200/-", "Twelve-hundred", "left  join", "`LEFT JOIN`"]) expect(earned(fill, s, false)).toBe(1);
    for (const s of ["120", "12", "right join", "", "  "]) expect(earned(fill, s, false)).toBe(0);
    // 150 and 150.0 stay different: a Python question asks for the exact output.
    expect(earned({ ...fill, accept: ["150.0"] }, "150", false)).toBe(0);
  });
  it("gives part marks when the rules say so, and choosing everything earns nothing", () => {
    expect(earned(multi, [0], true)).toBe(0.5);
    expect(earned(multi, [0, 1], true)).toBe(0);
    expect(earned(multi, [0, 1, 2, 3, 4], true)).toBe(0);
    expect(earned(match, [3, 0, -1, -1], true)).toBe(0.5);
    expect(earned(single, [1], true)).toBe(0);
  });
  it("takes the penalty off for a wrong answer, never for an empty one, and never goes below zero", () => {
    const r = { ...rules, penalty: 25 };
    expect(markPaper([{ q: single, given: [2] }, { q: single, given: [1] }, { q: single, given: null }, { q: single, given: null }], r)).toMatchObject({ percent: 18, right: 1, wrong: 1, empty: 2, passed: false });
    expect(markPaper([{ q: single, given: [1] }], r).percent).toBe(0);
  });
  it("never rounds a near miss up to a pass", () => {
    const of = (right: number, total: number) => markPaper(Array.from({ length: total }, (_, i) => ({ q: single, given: [i < right ? 2 : 0] })), rules);
    expect(of(16, 23)).toMatchObject({ percent: 69, passed: false });
    expect(of(21, 30)).toMatchObject({ percent: 70, passed: true });
    expect(markPaper([], rules)).toMatchObject({ percent: 0, passed: false });
  });
});

describe("the exam", () => {
  it("draws from every lesson evenly, with no question twice", () => {
    const bank = Array.from({ length: 48 }, (_, i) => ({ ...single, id: `x${i}`, lesson: `${1 + Math.floor(i / 24)}.${1 + (Math.floor(i / 6) % 4)}` }));
    const got = draw(bank, 30);
    expect(new Set(got.map((q) => q.id)).size).toBe(30);
    const per = Object.values(Object.groupBy(got, (q) => q.lesson)).map((l) => l!.length);
    expect(per).toHaveLength(8);
    expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
    expect(draw(bank.slice(0, 4), 30)).toHaveLength(4);
  });
  it("counts recent tries and says when the next one opens", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    const at = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
    const e = (tries: string[]) => examStanding({ open: true, tries, rules: RULES_DEFAULT, now });
    expect(e([at(30), at(2)])).toEqual({ open: true, triesLeft: 2, nextAt: null });
    expect(e([at(20), at(10), at(1)])).toEqual({ open: true, triesLeft: 0, nextAt: "2026-12-23T16:00:00.000Z" });
  });
});

describe("rules and names", () => {
  it("keeps every rule usable whatever was sent", () => {
    expect(cleanRules(undefined)).toEqual(RULES_DEFAULT);
    expect(cleanRules({ examPass: 400, examTries: 0, examMinutes: 60.4, exam: "no", examTypes: [], examClosed: ["a-b", "../x", 3], nonsense: 1 })).toEqual({ ...RULES_DEFAULT, examPass: 100, examTries: 1, examMinutes: 60, examClosed: ["a-b"] });
    expect(cleanRules({ examTypes: ["fill", "single", "essay"] }).examTypes).toEqual(["single", "fill"]);
  });
  it("accepts names in any script and refuses anything else", () => {
    expect(certificateName("  Asha   Rao ")).toBe("Asha Rao");
    expect(certificateName("कुणाल चक्रवर्ती")).toBe("कुणाल चक्रवर्ती");
    expect(certificateName("Seán O’Neill-Smith Jr.")).toBeTruthy();
    for (const bad of ["", "A", "<b>x</b>", "http://x.y", 5, "x".repeat(81)]) expect(certificateName(bad)).toBeNull();
  });
});
