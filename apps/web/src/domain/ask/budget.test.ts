import { describe, expect, it } from "vitest";
import { askMonth, cleanBudget, cleanLimit, costMicros, countFree, holdFor, mostMicros, priceOf, reportOf, settle } from "./budget";

const now = new Date("2026-12-25T10:00:00Z");
const fresh = () => cleanBudget(undefined);

describe("Ask Wonder's AI budget", () => {
  it("starts on, with $5 a month", () => {
    expect(fresh()).toMatchObject({ enabled: true, limitUsd: 5 });
    expect(cleanBudget({ limitUsd: "lots" }).limitUsd).toBe(5);
    expect(cleanLimit(0)).toBe(0);
    for (const bad of [-1, 1001, NaN, Infinity, "5", null]) expect(cleanLimit(bad)).toBeNull();
  });
  it("refuses a call that could pass the limit, and allows one that lands exactly on it", () => {
    const h = holdFor(fresh(), "answer", 4_000_000, now);
    if (!h.ok) throw new Error("refused");
    expect(holdFor(h.doc, "answer", 1_000_001, now)).toEqual({ ok: false, why: "limit" });
    expect(holdFor(h.doc, "answer", 1_000_000, now).ok).toBe(true);
    expect(holdFor({ ...fresh(), enabled: false }, "answer", 1, now)).toEqual({ ok: false, why: "off" });
    expect(holdFor({ ...fresh(), limitUsd: 0 }, "answer", 1, now)).toEqual({ ok: false, why: "limit" });
  });
  it("corrects what was set aside to the real cost, and drops a call that wasn't charged", () => {
    const h = holdFor(fresh(), "answer", 90_000, now);
    if (!h.ok) throw new Error("refused");
    expect(settle(h.doc, "answer", h.day, 90_000, 12_000).months["2026-12"]).toMatchObject({ micros: 12_000, answers: 1 });
    expect(settle(h.doc, "answer", h.day, 90_000, null).months["2026-12"]).toMatchObject({ micros: 0, answers: 0 });
  });
  it("starts again on the 1st in India, and settles a call in the month it was made", () => {
    expect(askMonth(new Date("2026-12-31T18:29:00Z"))).toBe("2026-12");
    const next = new Date("2026-12-31T18:31:00Z");
    expect(askMonth(next)).toBe("2027-01");
    const h = holdFor(fresh(), "answer", 5_000_000, now);
    if (!h.ok) throw new Error("refused");
    const later = holdFor(h.doc, "answer", 1_000, next);
    if (!later.ok) throw new Error("refused");
    expect(settle(later.doc, "answer", h.day, 5_000_000, 10).months).toMatchObject({ "2026-12": { micros: 10 }, "2027-01": { micros: 1_000 } });
  });
  it("says when the limit was reached until a call fits again", () => {
    const stopped = countFree(fresh(), "limit", now);
    expect(reportOf(stopped, now)).toMatchObject({ stoppedAt: now.toISOString(), thisMonth: { free: 1 } });
    expect(reportOf(stopped, new Date("2027-01-02T00:00:00Z")).stoppedAt).toBeUndefined();
    const h = holdFor(stopped, "answer", 1, now);
    expect(h.ok && h.doc.stoppedAt).toBeUndefined();
    const read = holdFor(stopped, "read", 1, now);
    expect(read.ok && read.doc.stoppedAt).toBeTruthy();
  });
  it("prices every default model, never one it doesn't know, and counts at most what the text could cost", () => {
    for (const m of ["claude-sonnet-5", "gpt-5-mini", "gemini-3.6-flash", "claude-haiku-4-5-20251001"]) expect(priceOf(m)).toBeDefined();
    for (const m of ["gpt-5-mini-pro", "claude-opus-9", "constructor"]) expect(priceOf(m)).toBeUndefined();
    const p = { input: 2, output: 10 };
    expect(costMicros(p, 1_000_000, 100_000)).toBe(3_000_000);
    expect(mostMicros(p, "", "नमस्ते", 100)).toBe(2 * (18 + 500) + 1000);
  });
});
