import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countLearning, finishedLearning, reportLearning } from "./learnTime";

const sent: Record<string, unknown>[] = [];
let page: EventTarget & { hidden: boolean };
beforeEach(() => {
  vi.useFakeTimers();
  sent.length = 0;
  page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("fetch", vi.fn(async (_: string, o: { body: string }) => (sent.push(JSON.parse(o.body)), new Response("{}"))));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const during = (lesson: string, ms: number, most?: number) => {
  const stop = countLearning("c", lesson, false, most);
  vi.advanceTimersByTime(ms);
  stop();
};

describe("time spent on a lesson", () => {
  it("counts only while it runs, and reports once when the lesson changes", () => {
    during("1.1", 20_000);
    vi.advanceTimersByTime(200_000);
    during("1.1", 10_000);
    expect(sent).toEqual([]);
    during("1.2", 5000);
    expect(sent).toMatchObject([{ lesson: "1.1", seconds: 30, open: true, done: false }]);
    finishedLearning("c", "1.2");
    vi.advanceTimersByTime(1000);
    expect(sent[1]).toMatchObject({ lesson: "1.2", seconds: 5, open: true, done: true });
    reportLearning();
    expect(sent).toHaveLength(2);
  });
  it("reports a long lesson now and then, opened once, with no second lost", () => {
    during("2.1", 11 * 60_000);
    reportLearning();
    expect(sent.length).toBeLessThanOrEqual(3);
    expect(sent.map((s) => s.open)).toEqual([true, ...sent.slice(1).map(() => false)]);
    expect(sent.reduce((n, s) => n + (s.seconds as number), 0)).toBe(660);
  });
  it("reports when the page is hidden, and goes on counting behind it", () => {
    const stop = countLearning("c", "2.2");
    vi.advanceTimersByTime(10_000);
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(sent).toMatchObject([{ lesson: "2.2", seconds: 10, open: true }]);
    vi.advanceTimersByTime(20_000);
    stop();
    reportLearning();
    expect(sent[1]).toMatchObject({ seconds: 20, open: false });
  });
  it("stops at the most a lesson may take, and leaves out one opened by mistake", () => {
    during("3.1", 4 * 60_000, 90);
    during("3.2", 1000);
    during("3.3", 0);
    reportLearning();
    expect(sent.map((s) => [s.lesson, s.seconds])).toEqual([["3.1", 90]]);
  });
});
