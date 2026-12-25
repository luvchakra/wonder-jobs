import { describe, expect, it } from "vitest";
import { aiMonth, changed, cleanBudget, cleanLimit, costMicros, holdFor, mostMicros, priceOf, reportOf, settle, type AiBudgetDoc, type AiFeature } from "./budget";

const now = new Date("2026-12-25T10:00:00Z");
const fresh = () => cleanBudget(undefined);
const held = (doc: AiBudgetDoc, f: AiFeature, most: number, at = now) => {
  const h = holdFor(doc, f, most, at);
  if (!h.ok) throw new Error(`refused: ${h.why}`);
  return h;
};
const refused = (doc: AiBudgetDoc, f: AiFeature, most: number, at = now) => {
  const h = holdFor(doc, f, most, at);
  if (h.ok) throw new Error("allowed");
  return h;
};

describe("WonderWorks AI's budget", () => {
  it("starts on, with $5 a month", () => {
    expect(fresh()).toMatchObject({ enabled: true, limitUsd: 5, off: [] });
    expect(cleanBudget({ v: 2, limitUsd: "lots" }).limitUsd).toBe(5);
    expect(cleanLimit(0)).toBe(0);
    for (const bad of [-1, 1001, NaN, Infinity, "5", null]) expect(cleanLimit(bad)).toBeNull();
  });
  it("is one limit for every feature together, and one landing exactly on it is allowed", () => {
    const { doc } = held(fresh(), "drafts", 4_000_000);
    expect(refused(doc, "ask_wonder", 1_000_001).why).toBe("limit");
    expect(held(doc, "ask_wonder", 1_000_000).doc.months["2026-12"]).toMatchObject({ micros: 5_000_000, shared: 5_000_000, calls: 2 });
  });
  it("counts a feature with its own limit apart, both ways", () => {
    const { doc } = held(fresh(), "portfolio", 5_000_000);
    expect(refused(doc, "portfolio", 1).why).toBe("limit");
    expect(doc.months["2026-12"].shared).toBe(0);
    const both = held(doc, "drafts", 5_000_000).doc;
    expect(refused(both, "drafts", 1).alert?.allowance).toBe("shared");
    const more = changed(both, { feature: { id: "portfolio", limitUsd: 6 } });
    expect(holdFor(more, "portfolio", 1_000_000, now).ok).toBe(true);
    expect(holdFor(more, "drafts", 1, now).ok).toBe(false);
    // A feature that shares can't be given one.
    expect(changed(both, { feature: { id: "drafts", limitUsd: 6 } }).limits).toEqual({});
  });
  it("turns everything off, or one feature, and counts what was done without AI", () => {
    expect(refused(changed(fresh(), { enabled: false }), "drafts", 1).why).toBe("off");
    const off = changed(fresh(), { feature: { id: "drafts", on: false } });
    const r = refused(off, "drafts", 1);
    expect(r).toMatchObject({ why: "off", doc: { months: { "2026-12": { free: 1, features: { drafts: { free: 1 } } } } } });
    expect(r.alert).toBeUndefined();
    expect(holdFor(off, "help", 1, now).ok).toBe(true);
    expect(holdFor(changed(off, { feature: { id: "drafts", on: true } }), "drafts", 1, now).ok).toBe(true);
  });
  it("corrects what was set aside to the real cost, and drops a call that wasn't charged", () => {
    const h = held(fresh(), "help", 90_000);
    expect(settle(h.doc, "help", h.day, 90_000, 12_000).months["2026-12"]).toMatchObject({ micros: 12_000, shared: 12_000, calls: 1, features: { help: { micros: 12_000, calls: 1 } } });
    expect(settle(h.doc, "help", h.day, 90_000, null).months["2026-12"]).toMatchObject({ micros: 0, shared: 0, calls: 0 });
  });
  it("starts again on the 1st in India, and settles a call in the month it was made", () => {
    expect(aiMonth(new Date("2026-12-31T18:29:00Z"))).toBe("2026-12");
    const next = new Date("2026-12-31T18:31:00Z");
    expect(aiMonth(next)).toBe("2027-01");
    const h = held(fresh(), "drafts", 5_000_000);
    const later = held(h.doc, "drafts", 1_000, next);
    expect(settle(later.doc, "drafts", h.day, 5_000_000, 10).months).toMatchObject({ "2026-12": { micros: 10 }, "2027-01": { micros: 1_000 } });
  });
  it("tells admins once for a limit in a month, again for a new limit or month, never for $0", () => {
    const first = refused(changed(fresh(), { limitUsd: 1 }), "drafts", 2_000_000);
    expect(first.alert).toEqual({ allowance: "shared", spentMicros: 0, limitUsd: 1 });
    expect(refused(first.doc, "help", 2_000_000).alert).toBeUndefined();
    expect(refused(cleanBudget(JSON.parse(JSON.stringify(first.doc))), "help", 2_000_000).alert).toBeUndefined();
    expect(refused(changed(first.doc, { limitUsd: 1.5 }), "drafts", 2_000_000).alert).toBeDefined();
    expect(refused(first.doc, "drafts", 2_000_000, new Date("2027-01-05T00:00:00Z")).alert).toBeDefined();
    expect(refused(changed(fresh(), { limitUsd: 0 }), "drafts", 1).alert).toBeUndefined();
  });
  it("says since when a limit has refused requests, until it is changed, it would fit again, or the month ends", () => {
    const a = held(fresh(), "drafts", 4_900_000);
    const stop = refused(a.doc, "drafts", 200_000).doc;
    expect(reportOf(stop, now).stoppedAt).toBe(now.toISOString());
    expect(reportOf(held(stop, "help", 10).doc, now).stoppedAt).toBe(now.toISOString());
    expect(reportOf(changed(stop, { limitUsd: 6 }), now).stoppedAt).toBeUndefined();
    expect(reportOf(stop, new Date("2027-01-02T00:00:00Z")).stoppedAt).toBeUndefined();
    // Set aside, but not what it cost.
    expect(reportOf(settle(stop, "drafts", a.day, 4_900_000, 50_000), now).stoppedAt).toBeUndefined();
    expect(reportOf(settle(stop, "drafts", a.day, 4_900_000, 4_850_000), now).stoppedAt).toBe(now.toISOString());
  });
  it("reads the first shape, which was Ask Wonder's alone", () => {
    const d = cleanBudget({ enabled: false, limitUsd: 3, months: { "2026-12": { micros: 900, answers: 2, reads: 1, free: 1 } }, days: { "2026-12-25": { micros: 900, answers: 2, reads: 1, free: 1 } }, rev: "x" });
    expect(d).toMatchObject({ enabled: true, off: ["ask_wonder"], limitUsd: 3, months: { "2026-12": { micros: 900, shared: 900, calls: 3, free: 1, features: { ask_wonder: { micros: 900, calls: 3 } } } } });
    expect(cleanBudget(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
  it("prices every default model, never one it doesn't know, and counts at most what the text could cost", () => {
    for (const m of ["claude-sonnet-5", "gpt-5-mini", "gemini-3.6-flash", "claude-haiku-4-5-20251001"]) expect(priceOf(m)).toBeDefined();
    for (const m of ["gpt-5-mini-pro", "claude-opus-9", "constructor"]) expect(priceOf(m)).toBeUndefined();
    const p = { input: 2, output: 10 };
    expect(costMicros(p, 1_000_000, 100_000)).toBe(3_000_000);
    expect(mostMicros(p, "", "नमस्ते", 100)).toBe(2 * (18 + 500) + 1000);
  });
});
