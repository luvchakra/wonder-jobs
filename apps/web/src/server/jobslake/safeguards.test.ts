import { describe, expect, it } from "vitest";
import { cleanSafeguards, deletable, DIRECTORY_MODULES, loadSafeguards, overCap, postedTooLongAgo, POSTING_MODULES, retentionCutoff, runSafeguards, saveSafeguards, SAFEGUARD_DEFAULTS, stillToCome, usageLevel, writeCutoff } from "./safeguards";

describe("storage safeguards", () => {
  it("clamps every number to its range and keeps the defaults for anything missing or junk", () => {
    expect(cleanSafeguards(undefined)).toEqual(SAFEGUARD_DEFAULTS);
    expect(cleanSafeguards({ staleDays: 0, alertPercent: 150, limitMb: 8000, gatewayMaxPerSource: Number.NaN, enabled: false })).toMatchObject({ staleDays: 3, alertPercent: 99, limitMb: 8000, gatewayMaxPerSource: 5000, enabled: false });
  });

  it("never removes a listing someone kept: by its id, its id without the module, or a legacy job id", () => {
    const rows = [{ id: "jl_1" }, { id: "internships:jl_2" }, { id: "jl_3", legacy: [{ legacyJobId: "job-9" }] }, { id: "jl_4", legacy: [{ legacyJobId: "x" }] }, { id: "teaching:jl_5" }];
    expect(deletable(rows, new Set(["jl_1", "jl_2", "job-9"]))).toEqual(["jl_4", "teaching:jl_5"]);
  });

  it("counts a source's limit per module, so the rows it feeds a prospect dataset never cost a module its listings (WJ-816)", () => {
    const rows = (source: string, module: string, n: number) => Array.from({ length: n }, () => ({ source_id: source, module }));
    const s = { gatewayMaxPerSource: 5, prospectMaxPerSource: 8 };
    // An OpenStreetMap source with 4 Services listings and the same 4 as businesses: 8 rows, neither part over.
    expect(overCap([...rows("src_osm", "services", 4), ...rows("src_osm", "businesses", 4)], s)).toEqual([]);
    // Each part is trimmed against its own limit, and only by what it is over.
    expect(overCap([...rows("src_a", "services", 7), ...rows("src_a", "businesses", 8), ...rows("src_b", "businesses", 11), ...rows("src_b", "events", 5)], s)).toEqual([
      { source: "src_a", module: "services", over: 2 },
      { source: "src_b", module: "businesses", over: 3 },
    ]);
    expect(SAFEGUARD_DEFAULTS.prospectMaxPerSource).toBe(50000);
  });

  it("measures usage against the limit and alerts past the line", () => {
    expect(usageLevel(350 * 1048576, { limitMb: 500, alertPercent: 70 })).toEqual({ percent: 70, alert: true });
    expect(usageLevel(204 * 1048576, { limitMb: 500, alertPercent: 70 })).toEqual({ percent: 40.8, alert: false });
    expect(usageLevel(204 * 1048576, { limitMb: 8000, alertPercent: 70 }).alert).toBe(false);
  });

  it("saves the admin's settings, and without a database a pass deletes nothing and still records itself", async () => {
    expect(await saveSafeguards({ staleDays: 30, enabled: true })).toMatchObject({ staleDays: 30 });
    const run = await runSafeguards(new Date("2026-11-02T00:00:00Z"));
    expect(run).toMatchObject({ opportunitiesDeleted: 0, gatewayDeleted: 0, dbBytes: null });
    const { settings, lastRun } = await loadSafeguards();
    expect(settings.staleDays).toBe(30);
    expect(lastRun?.at).toBe("2026-11-02T00:00:00.000Z");
  });

  describe("listing retention (owner, 2026-12-12)", () => {
    const NOW = Date.parse("2026-12-12T00:00:00Z");
    const cut = retentionCutoff({ listingMaxAgeWeeks: 4 }, NOW);

    it("defaults to four weeks, set in weeks from 1 to 52", () => {
      expect(SAFEGUARD_DEFAULTS.listingMaxAgeWeeks).toBe(4);
      expect(cut).toBe("2026-11-14T00:00:00.000Z");
      expect(cleanSafeguards({ listingMaxAgeWeeks: 0 }).listingMaxAgeWeeks).toBe(1);
      expect(cleanSafeguards({ listingMaxAgeWeeks: 99 }).listingMaxAgeWeeks).toBe(52);
    });

    it("covers every module with postings, and never a directory module", () => {
      expect(POSTING_MODULES).toEqual(["jobs", "internships", "teaching", "cofounders", "events", "scholarships"]);
      for (const m of DIRECTORY_MODULES) expect(postedTooLongAgo({ module: m, postedAt: "2020-01-01T00:00:00Z" }, cut, NOW)).toBe(false);
    });

    it("removes a posting older than the threshold, keeps a newer or undated one", () => {
      expect(postedTooLongAgo({ module: "jobs", postedAt: "2026-11-01T00:00:00Z" }, cut, NOW)).toBe(true);
      expect(postedTooLongAgo({ module: "internships", postedAt: "2026-11-20T00:00:00Z" }, cut, NOW)).toBe(false);
      expect(postedTooLongAgo({ module: "jobs", postedAt: undefined }, cut, NOW)).toBe(false);
      expect(postedTooLongAgo({ module: "jobs", postedAt: "not a date" }, cut, NOW)).toBe(false);
    });

    it("never removes an event still to come for age", () => {
      expect(stillToCome({ startDate: "2026-12-20" }, NOW)).toBe(true);
      expect(stillToCome({ startDate: "2026-11-01", endDate: "2026-12-12" }, NOW)).toBe(true);
      expect(postedTooLongAgo({ module: "events", postedAt: "2026-10-01T00:00:00Z", attributes: { startDate: "2027-01-10" } }, cut, NOW)).toBe(false);
      expect(postedTooLongAgo({ module: "events", postedAt: "2026-10-01T00:00:00Z", attributes: { startDate: "2026-10-05" } }, cut, NOW)).toBe(true);
    });

    it("gives writers the saved threshold's cutoff, and none while removal is off", async () => {
      await saveSafeguards({ enabled: true, listingMaxAgeWeeks: 2 });
      expect(await writeCutoff(NOW)).toBe("2026-11-28T00:00:00.000Z");
      await saveSafeguards({ enabled: false });
      expect(await writeCutoff(NOW)).toBeNull();
      await saveSafeguards({ enabled: true, listingMaxAgeWeeks: 4 });
    });
  });
});
