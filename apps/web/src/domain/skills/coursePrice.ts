import { formatMoney } from "@/domain/billing/format";
import type { PaidPlanId } from "@/domain/billing/plans";
import { lessonsOf, type Course } from "./courses";

/**
 * Selling a course on its own (owner, 2026-12-23: "take cue from Udemy to implement the course charging model"): one
 * payment, the course is the member's to keep, a few lessons are free to try, sales and coupons lower the price, and a
 * refund can be asked for within 30 days. Pure rules; the server decides with them, the pages only show them.
 */
export const COURSE_CURRENCY = "INR";
export const REFUND_DAYS = 30;
/** Whole rupees. */
export const PRICE_LIMITS = { min: 1, max: 100_000 } as const;
export const MAX_FREE_LESSONS = 10;
export const MAX_COUPONS = 100;

export interface CoursePricing {
  /** The full price, in paise. */
  price: number;
  /** The price while a sale is on, in paise. */
  sale?: number;
  /** When the sale ends (ISO); without it, it runs until the admin ends it. */
  saleEndsAt?: string;
  /** How many of its first lessons anyone may open. */
  free: number;
  /** Also open, without paying for it, on this plan and higher ones. */
  plan?: PaidPlanId;
}
export interface Coupon {
  code: string;
  /** Percent off the full price. */
  percent: number;
  /** The courses it's for; none named: every course that's for sale. */
  courses?: string[];
  endsAt?: string;
  /** How many purchases may use it. */
  maxUses?: number;
}

/** What a member is told about a course's price. Sent only while the course is for sale to them (or to an admin). */
export interface CourseOffer {
  amount: number;
  /** The full price. */
  list: number;
  currency: string;
  saleEndsAt?: string;
  /** Ids of the lessons open without paying. */
  free: string[];
  /** The plan that also opens it, by its name. */
  plan?: string;
  /** Whether a payment can be taken now. */
  canBuy: boolean;
}

const object = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Whole rupees, as paise. */
const paise = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v % 100 === 0 && v >= PRICE_LIMITS.min * 100 && v <= PRICE_LIMITS.max * 100 ? v : undefined);
const when = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : undefined);
const past = (iso: string | undefined, now: Date) => !!iso && Date.parse(iso) <= now.getTime();

/** Undefined without a proper price: such a course is never sold, and never given away by mistake. */
export function cleanPricing(raw: unknown): CoursePricing | undefined {
  const r = object(raw);
  const price = paise(r.price);
  if (!price) return undefined;
  const sale = paise(r.sale);
  const saleEndsAt = when(r.saleEndsAt);
  const free = typeof r.free === "number" && Number.isInteger(r.free) ? Math.min(MAX_FREE_LESSONS, Math.max(0, r.free)) : 0;
  return { price, ...(sale && sale < price ? { sale, ...(saleEndsAt ? { saleEndsAt } : {}) } : {}), free, ...(r.plan === "pro" || r.plan === "max" ? { plan: r.plan } : {}) };
}

export const couponCode = (v: unknown) => (typeof v === "string" ? v.trim().toUpperCase() : "");
export const COUPON_CODE = /^[A-Z0-9-]{3,24}$/;

export function cleanCoupons(raw: unknown): Coupon[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, Coupon>();
  for (const x of raw.slice(0, MAX_COUPONS)) {
    const r = object(x);
    const code = couponCode(r.code);
    if (!COUPON_CODE.test(code) || typeof r.percent !== "number" || !Number.isInteger(r.percent) || r.percent < 1 || r.percent > 99) continue;
    const courses = Array.isArray(r.courses) ? [...new Set(r.courses.filter((c): c is string => typeof c === "string" && c.length <= 120))] : [];
    const endsAt = when(r.endsAt);
    out.set(code, { code, percent: r.percent, ...(courses.length ? { courses } : {}), ...(endsAt ? { endsAt } : {}), ...(typeof r.maxUses === "number" && Number.isInteger(r.maxUses) && r.maxUses > 0 ? { maxUses: r.maxUses } : {}) });
  }
  return [...out.values()];
}

/** Today's price: the sale's while it runs, else the full one. */
export function priceNow(p: CoursePricing, now = new Date()): { amount: number; list: number; saleEndsAt?: string } {
  if (!p.sale || past(p.saleEndsAt, now)) return { amount: p.price, list: p.price };
  return { amount: p.sale, list: p.price, ...(p.saleEndsAt ? { saleEndsAt: p.saleEndsAt } : {}) };
}

/** With a coupon: its percent off the full price, in whole rupees, or today's price when that is lower. The two never add up. */
export function priceWith(p: CoursePricing, coupon: Coupon | undefined, now = new Date()): number {
  const today = priceNow(p, now).amount;
  if (!coupon) return today;
  return Math.min(today, Math.max(PRICE_LIMITS.min * 100, Math.round((p.price * (100 - coupon.percent)) / 10_000) * 100));
}

/** Why a coupon can't be used on this course; null when it can. `used`: purchases that have already used it. */
export function couponProblem(c: Coupon | undefined, course: string, used: number, now = new Date()): string | null {
  if (!c) return "That coupon isn't valid.";
  if (past(c.endsAt, now)) return "That coupon has expired.";
  if (c.courses && !c.courses.includes(course)) return "That coupon isn't for this course.";
  if (c.maxUses !== undefined && used >= c.maxUses) return "That coupon has been used up.";
  return null;
}

/** The first lessons, open to everyone. Never the whole course. */
export const freeLessons = (course: Pick<Course, "modules">, p: CoursePricing): string[] => {
  const ids = lessonsOf(course).map((l) => l.id);
  return ids.slice(0, Math.min(p.free, ids.length - 1));
};

/** Until when a refund can be asked for. */
export const refundUntil = (paidAt: string) => new Date(Date.parse(paidAt) + REFUND_DAYS * 86_400_000).toISOString();

export const rupees = (amount: number) => formatMoney(amount, COURSE_CURRENCY).replace(/\.00$/, "");
/** "45% off", when there is a saving. */
export const percentOff = (amount: number, list: number) => (amount < list ? Math.round((1 - amount / list) * 100) : 0);

export type PurchaseStatus = "created" | "expired" | "paid" | "refund_requested" | "refund_declined" | "refunding" | "refunded";
/** The course is theirs: paid for, and the money not given back. */
export const OWNED: readonly PurchaseStatus[] = ["paid", "refund_requested", "refund_declined", "refunding"];

/** A member's own purchase, as their pages show it. */
export interface MyPurchase {
  orderId: string;
  course: string;
  amount: number;
  currency: string;
  status: PurchaseStatus;
  paidAt: string;
  refundUntil: string;
  /** A refund can be asked for now. */
  canAsk: boolean;
}

/** A purchase as Admin → Courses → Sales lists it: the order, never the member. */
export interface Sale {
  orderId: string;
  course: string;
  amount: number;
  list: number;
  currency: string;
  coupon?: string;
  test: boolean;
  status: PurchaseStatus;
  paidAt?: string;
  refundReason?: string;
  opened?: number;
  lessons?: number;
  /** The same member has paid for this course more than once. */
  twice?: true;
}
export interface SalesReport {
  sales: Sale[];
  /** Real money only, test payments left out. */
  taken: number;
  refunded: number;
  sold: number;
}
