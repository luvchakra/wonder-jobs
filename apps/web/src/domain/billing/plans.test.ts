import { describe, expect, it } from "vitest";
import { DEFAULT_LAUNCH_GIFT, DEFAULT_PLANS, freeUntilDay, launchGiftLine, launchGiftUntil, draftQuota, mergePlansConfig, planAtLeast, planForRef, planThatAllows, scheduleAllowance } from "./plans";

describe("mergePlansConfig", () => {
  it("keeps every default the stored copy doesn't override, and ignores garbage", () => {
    const cfg = mergePlansConfig({ plans: { pro: { priceMinor: 39_900, roles: "lots" } }, priceRefs: { max: { stripe: "price_max" } }, junk: 1 });
    expect(cfg.plans.pro.priceMinor).toBe(39_900);
    expect(cfg.plans.pro.roles).toBe(DEFAULT_PLANS.plans.pro.roles);
    expect(cfg.plans.free).toEqual(DEFAULT_PLANS.plans.free);
    expect(cfg.priceRefs).toEqual({ pro: {}, max: { stripe: "price_max" } });
  });
  it("falls back to the defaults entirely for a non-object", () => {
    expect(mergePlansConfig("nope").plans).toEqual(DEFAULT_PLANS.plans);
  });
});

describe("planForRef", () => {
  const cfg = mergePlansConfig({ priceRefs: { pro: { stripe: "price_pro" }, max: { stripe: "price_max", razorpay: "plan_max" } } });
  it("maps a mapped id to its plan and anything else to Pro — never to the top tier by accident", () => {
    expect(planForRef("price_max", cfg)).toBe("max");
    expect(planForRef("plan_max", cfg)).toBe("max");
    expect(planForRef("price_pro", cfg)).toBe("pro");
    expect(planForRef("price_unknown", cfg)).toBe("pro");
    expect(planForRef(undefined, cfg)).toBe("pro");
  });
});

describe("draftQuota and plan order", () => {
  it("allows up to the limit and counts what's left", () => {
    expect(draftQuota(5, 4)).toEqual({ allowed: true, remaining: 1, limit: 5 });
    expect(draftQuota(5, 5)).toEqual({ allowed: false, remaining: 0, limit: 5 });
  });
  it("orders plans", () => {
    expect(planAtLeast("max", "pro")).toBe(true);
    expect(planAtLeast("free", "pro")).toBe(false);
    expect(planThatAllows(DEFAULT_PLANS, (l) => l.atsReport)).toBe("max");
    expect(planThatAllows(DEFAULT_PLANS, (l) => l.applyWithWonder)).toBe("pro");
  });
});

describe("scheduleAllowance", () => {
  it("lets Free keep one weekly search and names the plan a second or a daily one needs", () => {
    expect(scheduleAllowance("free", DEFAULT_PLANS, 0, "weekly")).toEqual({ ok: true });
    expect(scheduleAllowance("free", DEFAULT_PLANS, 1, "weekly")).toMatchObject({ ok: false, needs: "pro" });
    expect(scheduleAllowance("free", DEFAULT_PLANS, 0, "daily")).toMatchObject({ ok: false, needs: "pro" });
    expect(scheduleAllowance("pro", DEFAULT_PLANS, 0, "keep_watch")).toMatchObject({ ok: false, needs: "max" });
    expect(scheduleAllowance("max", DEFAULT_PLANS, 9, "keep_watch")).toEqual({ ok: true });
    expect(scheduleAllowance("max", DEFAULT_PLANS, 10, "daily")).toMatchObject({ ok: false, needs: null });
  });
  it("never limits a manual (saved) search", () => {
    expect(scheduleAllowance("free", DEFAULT_PLANS, 5, "manual")).toEqual({ ok: true });
  });
});

describe("plan highlights — extra feature lines an operator adds", () => {
  it("keeps valid lines and drops a bad list, leaving the default (none)", () => {
    const ok = mergePlansConfig({ plans: { pro: { highlights: ["Priority support", "Early access to new features"] } } });
    expect(ok.plans.pro.highlights).toEqual(["Priority support", "Early access to new features"]);
    expect(ok.plans.free.highlights).toEqual([]);
    const tooLong = mergePlansConfig({ plans: { pro: { highlights: ["x".repeat(91)] } } });
    expect(tooLong.plans.pro.highlights).toEqual([]);
    const tooMany = mergePlansConfig({ plans: { pro: { highlights: Array.from({ length: 11 }, (_, i) => `Line ${i}`) } } });
    expect(tooMany.plans.pro.highlights).toEqual([]);
  });
});

describe("planBadgeLabel", () => {
  it("names every plan by its own label — Max is not Free", async () => {
    const { planBadgeLabel } = await import("./plans");
    expect(planBadgeLabel("free")).toBe("Free plan");
    expect(planBadgeLabel("pro")).toBe("Pro");
    expect(planBadgeLabel("max")).toBe("Max");
    expect(planBadgeLabel("max", { max: { label: "Max+" } })).toBe("Max+");
  });
});

describe("scheduled searches count across every module (2026-11-02)", () => {
  it("lets other modules' oldest schedules run in the room Jobs' leave", async () => {
    const { allowedModuleSchedules } = await import("./plans");
    const s = (id: string, createdAt: string, enabled = true) => ({ id, createdAt, enabled });
    const list = [s("new", "2026-11-02"), s("old", "2026-10-01"), s("off", "2026-09-01", false), s("mid", "2026-10-15")];
    expect([...allowedModuleSchedules({ scheduledSearches: 3 }, 1, list)]).toEqual(["old", "mid"]);
    expect([...allowedModuleSchedules({ scheduledSearches: 1 }, 1, list)]).toEqual([]);
    expect([...allowedModuleSchedules({ scheduledSearches: 10 }, 0, list)]).toEqual(["old", "mid", "new"]);
  });

  it("every limit is shown, grouped as every module or Jobs", async () => {
    const { PLAN_FEATURES, DEFAULT_PLANS } = await import("./plans");
    const keys = Object.keys(DEFAULT_PLANS.plans.free).filter((k) => !["label", "tagline", "priceMinor", "currency", "highlights"].includes(k));
    expect(PLAN_FEATURES.map((f) => f.key).sort()).toEqual(keys.sort());
    expect(PLAN_FEATURES.filter((f) => f.scope === "every").map((f) => f.key)).toEqual(["scheduledSearches", "dailySearches", "aiDraftsPerMonth"]);
  });
});

describe("launch gift (owner, 2026-11-28)", () => {
  const gift = { on: true, plan: "max" as const, days: 30, since: "2026-11-28", freeUntil: "" };
  const now = new Date("2026-12-10T00:00:00Z");
  it("runs a month from sign-up, or from the gift's start for older accounts", () => {
    expect(launchGiftUntil(gift, "2026-12-05T10:00:00Z", now)).toBe("2027-01-04T10:00:00.000Z");
    expect(launchGiftUntil(gift, "2025-01-01T00:00:00Z", now)).toBe("2026-12-28T00:00:00.000Z");
    // Unknown creation date: from the gift's start, never an endless "from now".
    expect(launchGiftUntil(gift, undefined, now)).toBe("2026-12-28T00:00:00.000Z");
  });
  it("is free for every account until the free-for-everyone day, India time, and longer when its own days end later", () => {
    const all = { ...gift, freeUntil: "2027-03-31" };
    expect(launchGiftUntil(all, "2025-01-01T00:00:00Z", now)).toBe("2027-03-31T18:29:59.000Z");
    expect(launchGiftUntil(all, undefined, now)).toBe("2027-03-31T18:29:59.000Z");
    expect(launchGiftUntil(all, "2027-03-20T00:00:00Z", now)).toBe("2027-04-19T00:00:00.000Z");
    expect(launchGiftUntil(all, "2025-01-01T00:00:00Z", new Date("2027-03-31T18:30:00Z"))).toBeNull();
    expect(launchGiftUntil({ ...all, on: false }, undefined, now)).toBeNull();
  });
  it("ends, and is nothing when switched off", () => {
    expect(launchGiftUntil(gift, "2026-11-01T00:00:00Z", new Date("2026-12-29T00:00:00Z"))).toBeNull();
    expect(launchGiftUntil({ ...gift, on: false }, "2026-12-05T00:00:00Z", now)).toBeNull();
  });
  it("is kept field by field from the stored config, defaults on", () => {
    expect(mergePlansConfig({}).launchGift).toEqual(DEFAULT_LAUNCH_GIFT);
    expect(mergePlansConfig({ launchGift: { on: false, days: 0, plan: "gold" } }).launchGift).toEqual({ ...DEFAULT_LAUNCH_GIFT, on: false });
    expect(mergePlansConfig({ launchGift: { freeUntil: "2027-02-31" } }).launchGift?.freeUntil).toBe("2027-03-31");
    expect(mergePlansConfig({ launchGift: { freeUntil: "" } }).launchGift?.freeUntil).toBe("");
    expect(freeUntilDay(mergePlansConfig({}), now)).toBe("31 March 2027");
    expect(freeUntilDay(mergePlansConfig({}), new Date("2027-03-31T18:29:00Z"))).toBe("31 March 2027");
    expect(freeUntilDay(mergePlansConfig({}), new Date("2027-03-31T18:30:00Z"))).toBeNull();
    expect(freeUntilDay(mergePlansConfig({ launchGift: { on: false } }), now)).toBeNull();
    expect(freeUntilDay(mergePlansConfig({ launchGift: { freeUntil: "" } }), now)).toBeNull();
    expect(launchGiftLine(mergePlansConfig({}))).toBe("Launch gift: your first month of Max is free. No card needed.");
    expect(launchGiftLine(mergePlansConfig({ launchGift: { on: false } }))).toBeNull();
  });
});
