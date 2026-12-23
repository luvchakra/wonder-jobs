import { describe, expect, it } from "vitest";
import { cleanCoupons, cleanPricing, couponProblem, freeLessons, percentOff, priceNow, priceWith, rupees } from "./coursePrice";
import { accessOf, cleanSetting, mayOpen, withSetting } from "./courseControl";
import type { Course } from "./courses";

const now = new Date("2026-12-23T10:00:00Z");
const later = "2026-12-30T00:00:00.000Z";
const before = "2026-12-20T00:00:00.000Z";

describe("a course's price", () => {
  it("is whole rupees; a sale must be lower, and ends on its date", () => {
    for (const price of [0, -100, 49_950, 1e9, "499", undefined]) expect(cleanPricing({ price })).toBeUndefined();
    const p = cleanPricing({ price: 79_900, sale: 39_900, saleEndsAt: later, free: 99, plan: "gold" })!;
    expect(p).toEqual({ price: 79_900, sale: 39_900, saleEndsAt: later, free: 10 });
    expect(priceNow(p, now)).toEqual({ amount: 39_900, list: 79_900, saleEndsAt: later });
    expect(priceNow(p, new Date(later))).toEqual({ amount: 79_900, list: 79_900 });
    expect(cleanPricing({ price: 79_900, sale: 79_900 })!.sale).toBeUndefined();
    expect(percentOff(39_900, 79_900)).toBe(50);
    expect(rupees(149_900)).toBe("₹1,499");
  });

  it("takes a coupon off the full price, never on top of a sale, and never below a rupee", () => {
    const p = cleanPricing({ price: 79_900, sale: 39_900 })!;
    expect(priceWith(p, { code: "TEN", percent: 10 }, now)).toBe(39_900);
    expect(priceWith(p, { code: "BIG", percent: 75 }, now)).toBe(20_000);
    expect(priceWith({ price: 100, free: 0 }, { code: "MOST", percent: 99 }, now)).toBe(100);
  });

  it("refuses a coupon that is unknown, over, for another course or used up", () => {
    const [c] = cleanCoupons([{ code: " new-year ", percent: 50, courses: ["a"], endsAt: later, maxUses: 2 }, { code: "x", percent: 5 }, { code: "FREE", percent: 100 }]);
    expect(c.code).toBe("NEW-YEAR");
    expect(cleanCoupons([{ code: "x", percent: 5 }, { code: "FREE", percent: 100 }])).toEqual([]);
    expect(couponProblem(c, "a", 1, now)).toBeNull();
    expect(couponProblem(undefined, "a", 0, now)).toMatch(/valid/);
    expect(couponProblem({ ...c, endsAt: before }, "a", 0, now)).toMatch(/expired/);
    expect(couponProblem(c, "b", 0, now)).toMatch(/this course/);
    expect(couponProblem(c, "a", 2, now)).toMatch(/used up/);
  });

  it("never leaves the whole course free, and hides a course whose price can't be read", () => {
    const course = { slug: "c", status: "live", modules: [{ title: "M", lessons: ["1.1", "1.2", "1.3"].map((id) => ({ id, title: id, goal: "", seconds: 60 })) }] } as unknown as Course;
    expect(freeLessons(course, { price: 100, free: 2 })).toEqual(["1.1", "1.2"]);
    expect(freeLessons(course, { price: 100, free: 9 })).toEqual(["1.1", "1.2"]);
    const broken = cleanSetting({ access: "buy", pricing: { price: "lots" } });
    expect(accessOf(course, broken)).toBe("hidden");
    const set = cleanSetting({ access: "buy", pricing: { price: 49_900, plan: "max" } });
    expect(mayOpen(course, set, { plans: [] })).toBe(false);
    expect(mayOpen(course, set, { plans: ["pro"] })).toBe(false);
    expect(mayOpen(course, set, { plans: ["pro", "max"] })).toBe(true);
    // Bought is kept, whatever is set for it later.
    expect(mayOpen(course, { access: "hidden" }, { plans: [], bought: new Set(["c"]) })).toBe(true);
  });
});

describe("the FREE drawn on a course's thumbnail", () => {
  it("is marked to be covered when the course is for sale or on a paid plan, and only then", () => {
    const course = { slug: "x", title: "X", modules: [] } as unknown as Course;
    for (const access of ["buy", "plan"] as const) expect(withSetting(course, { access }).charged).toBe(true);
    for (const access of ["everyone", "people", "hidden"] as const) expect(withSetting(course, { access }).charged).toBeUndefined();
  });
});
