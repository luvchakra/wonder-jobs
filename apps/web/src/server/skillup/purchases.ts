import { COURSE_CURRENCY, couponCode, couponProblem, OWNED, priceNow, priceWith, refundUntil, REFUND_DAYS, type MyPurchase, type SalesReport } from "@/domain/skills/coursePrice";
import { forSale } from "@/domain/skills/courseControl";
import { lessonsOf } from "@/domain/skills/courses";
import type { LearnLog } from "@/domain/skills/learnLog";
import type { Session } from "../auth";
import { recordServerAudit } from "../audit";
import { razorpayConfig, razorpayMode } from "../billing/config";
import { loadBillingKeys } from "../billing/credentials";
import { razorpayCreateOrder, razorpayOrderPayment, razorpayRefund, razorpayRefunded, verifyRazorpayOrder } from "../billing/razorpay";
import { ProviderError } from "../billing/stripe";
import { isAdminSession } from "../jobslake/access";
import { stateStore } from "../state";
import { touchTenant } from "../supabase";
import { courseControl, coursesListedFor } from "./catalogue";
import { alertRefundAsked } from "./refundAlert";
import { afterAnswer, boughtBy, couponUses, ledger, purchases, settleCourseOrder, type PurchaseRow } from "./purchaseStore";

/** Buying one course, and giving the money back. The price always comes from here, never from the browser. */
export class PurchaseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Another press within this time opens the same order, so one course is never paid for twice by accident. */
const REUSE_MS = 24 * 3_600_000;

/** What this member would pay now for a course that's for sale to them, with a coupon if they typed one. */
export async function quote(session: Session, slug: string, code?: string): Promise<{ title: string; amount: number; list: number; currency: string; coupon?: string }> {
  const [listed, control] = await Promise.all([coursesListedFor(session), courseControl().catch(() => null)]);
  if (!listed || !control) throw new PurchaseError("The course couldn't be opened just now. Try again.", 503);
  const course = listed.find((c) => c.slug === slug);
  const set = control.courses[slug];
  if (!course || !forSale(course, set)) throw new PurchaseError("That course isn't for sale.", 404);
  if (!course.locked && !isAdminSession(session)) throw new PurchaseError("This course is already open to you.", 409);
  const typed = couponCode(code);
  const coupon = typed ? control.coupons?.find((c) => c.code === typed) : undefined;
  if (typed) {
    const problem = couponProblem(coupon, slug, coupon?.maxUses ? await couponUses(typed) : 0);
    if (problem) throw new PurchaseError(problem, 400);
  }
  const amount = priceWith(set.pricing, coupon);
  // A coupon that saves nothing today isn't used up.
  const used = coupon && amount < priceNow(set.pricing).amount;
  return { title: course.title, amount, list: set.pricing.price, currency: COURSE_CURRENCY, ...(used ? { coupon: typed } : {}) };
}

export type BuyStart = { state: "owned" } | { state: "pay"; orderId: string; amount: number; currency: string; keyId: string; title: string };

export async function startPurchase(session: Session, slug: string, code?: string, now = new Date()): Promise<BuyStart> {
  const { tenantId } = session;
  const price = await quote(session, slug, code);
  await loadBillingKeys();
  const cfg = razorpayConfig();
  const test = !!cfg && razorpayMode(cfg.keyId) === "test";
  // With test keys no money moves, so only an admin may try it: a member could own a course for nothing.
  if (!cfg || (test && !isAdminSession(session))) throw new PurchaseError("Payments aren't open yet. Try again later.", 503);
  if ((await boughtBy(tenantId)).has(slug)) return { state: "owned" };
  try {
    // An earlier order may have been paid without us hearing of it.
    const open = await purchases().find({ tenant_id: tenantId, course: slug, status: "created" }, { order: "created_at", desc: true, limit: 5 });
    for (const row of open) if ((await settleCourseOrder(row.order_id, now)) === "paid") return { state: "owned" };
    const again = open.find((r) => Number(r.amount) === price.amount && (r.coupon ?? undefined) === price.coupon && r.test === test && now.getTime() - Date.parse(r.created_at) < REUSE_MS);
    if (again) return { state: "pay", orderId: again.order_id, amount: price.amount, currency: price.currency, keyId: cfg.keyId, title: price.title };
    const o = await razorpayCreateOrder(cfg, { amount: price.amount, currency: price.currency, receipt: `wj_course_${now.getTime().toString(36)}`, notes: { tenant_id: tenantId, course: slug } });
    await touchTenant(tenantId);
    await purchases().insert({ order_id: o.id, tenant_id: tenantId, course: slug, list_amount: price.list, amount: price.amount, currency: price.currency, coupon: price.coupon ?? null, test, status: "created", payment_id: null, refund_id: null, refund_reason: null, lessons_opened: null, lessons_total: null, created_at: now.toISOString(), paid_at: null, refund_requested_at: null, refunded_at: null });
    await recordServerAudit(tenantId, { actionId: `course:${o.id}`, actionType: "course_purchase", event: "requested", detail: `${slug} ${price.amount} ${price.currency}` });
    return { state: "pay", orderId: o.id, amount: price.amount, currency: price.currency, keyId: cfg.keyId, title: price.title };
  } catch (e) {
    if (e instanceof ProviderError) throw new PurchaseError("Razorpay couldn't be reached. Nothing was charged; try again.", 502);
    throw e;
  }
}

/** After Razorpay's window reports a payment: its signature is checked, then Razorpay is asked. */
export async function confirmPurchase(session: Session, input: { orderId: string; paymentId: string; signature: string }): Promise<{ paid: boolean }> {
  await loadBillingKeys();
  const cfg = razorpayConfig();
  if (!cfg || !verifyRazorpayOrder(input, cfg.keySecret)) throw new PurchaseError("That payment couldn't be verified.", 400);
  const row = await purchases().one({ order_id: input.orderId, tenant_id: session.tenantId });
  if (!row) throw new PurchaseError("That order isn't yours.", 404);
  try {
    return { paid: (await settleCourseOrder(row.order_id)) === "paid" };
  } catch (e) {
    if (e instanceof ProviderError) return { paid: false };
    throw e;
  }
}

const mine = (r: PurchaseRow, now: Date): MyPurchase => {
  const until = refundUntil(r.paid_at!);
  return { orderId: r.order_id, course: r.course, amount: Number(r.amount), currency: r.currency, status: r.status, paidAt: r.paid_at!, refundUntil: until, canAsk: r.status === "paid" && now.toISOString() < until };
};
export async function myPurchase(session: Session, course: string, now = new Date()): Promise<MyPurchase | null> {
  const rows = await purchases().findIn("status", [...OWNED], { tenant_id: session.tenantId, course }, { order: "paid_at", desc: true });
  const row = rows.find((r) => r.paid_at);
  return row ? mine(row, now) : null;
}

/** The member asks for their money back; an admin answers it. They keep the course until it's refunded. */
export async function askRefund(session: Session, orderId: string, reason: unknown, now = new Date()): Promise<MyPurchase> {
  const row = await purchases().one({ order_id: orderId, tenant_id: session.tenantId });
  if (!row?.paid_at) throw new PurchaseError("That order isn't yours.", 404);
  if (row.status === "refund_requested") return mine(row, now);
  if (row.status !== "paid") throw new PurchaseError("A refund was already answered for this course.", 409);
  if (now.toISOString() >= refundUntil(row.paid_at)) throw new PurchaseError(`Refunds can be asked for within ${REFUND_DAYS} days of buying.`, 409);
  const course = (await coursesListedFor(session))?.find((c) => c.slug === row.course);
  const log = (await stateStore.get(session.tenantId, "wj.learnlog"))?.state as LearnLog | undefined;
  const opened = new Set(Object.values(log?.days ?? {}).flatMap((d) => Object.keys(d.lessons)).filter((k) => k.startsWith(`${row.course}/`)));
  const patch: Partial<PurchaseRow> = { status: "refund_requested", refund_requested_at: now.toISOString(), refund_reason: typeof reason === "string" ? reason.trim().slice(0, 500) || null : null, lessons_opened: opened.size, lessons_total: course ? lessonsOf(course).length : null };
  if (!(await purchases().update({ order_id: orderId, tenant_id: session.tenantId, status: "paid" }, patch))) throw new PurchaseError("That couldn't be sent just now. Try again.", 409);
  await recordServerAudit(session.tenantId, { actionId: `refund:${orderId}`, actionType: "course_refund", event: "requested", detail: row.course });
  afterAnswer(() => alertRefundAsked(row));
  return mine({ ...row, ...patch }, now);
}

/* ---- Admin → Courses → Sales. Platform admins only (the route checks). ---- */

const LISTED = 500;
export async function salesReport(): Promise<SalesReport> {
  const rows = await purchases().findIn("status", [...OWNED, "refunded"], {}, { order: "paid_at", desc: true, limit: LISTED });
  const owned = new Map<string, number>();
  const key = (r: PurchaseRow) => `${r.tenant_id} ${r.course}`;
  for (const r of rows) if (r.status !== "refunded") owned.set(key(r), (owned.get(key(r)) ?? 0) + 1);
  const real = rows.filter((r) => !r.test);
  const sum = (list: PurchaseRow[]) => list.reduce((n, r) => n + Number(r.amount), 0);
  const back = real.filter((r) => r.status === "refunded");
  return {
    // Never whose it is: the order id finds the payment in Razorpay.
    sales: rows.map((r) => ({ orderId: r.order_id, course: r.course, amount: Number(r.amount), list: Number(r.list_amount), currency: r.currency, ...(r.coupon ? { coupon: r.coupon } : {}), test: r.test, status: r.status, ...(r.paid_at ? { paidAt: r.paid_at } : {}), ...(r.refund_reason ? { refundReason: r.refund_reason } : {}), ...(r.lessons_opened !== null ? { opened: r.lessons_opened } : {}), ...(r.lessons_total !== null ? { lessons: r.lessons_total } : {}), ...((owned.get(key(r)) ?? 0) > 1 && r.status !== "refunded" ? { twice: true as const } : {}) })),
    taken: sum(real),
    refunded: sum(back),
    sold: real.length,
  };
}

/** Whether purchases can be kept at all: the table is there and answers. */
export async function purchasesReady(): Promise<boolean> {
  try {
    await purchases().find({ status: "created" }, { limit: 1 });
    return true;
  } catch (e) {
    console.error("[skill-up] purchases unreadable:", e instanceof Error ? e.message : "unknown");
    return false;
  }
}
/** What payments can do now: real money, Razorpay's test mode, or nothing. */
export async function paymentsMode(): Promise<"live" | "test" | null> {
  await loadBillingKeys();
  const cfg = razorpayConfig();
  return cfg ? razorpayMode(cfg.keyId) : null;
}

/**
 * Gives a purchase's money back in full and closes the course to that member. The row is claimed first and Razorpay is
 * sent one key an order, so two presses, or a retry after a lost answer, refund once.
 */
export async function refundPurchase(orderId: string, now = new Date()): Promise<void> {
  const row = await purchases().one({ order_id: orderId });
  if (!row || !row.paid_at || !OWNED.includes(row.status)) throw new PurchaseError("There's nothing to refund on that order.", 409);
  await loadBillingKeys();
  const cfg = razorpayConfig();
  if (!cfg || (razorpayMode(cfg.keyId) === "test") !== row.test) throw new PurchaseError(`This was paid with Razorpay's ${row.test ? "test" : "live"} keys, which aren't the ones connected now.`, 409);
  const before = row.status;
  if (before !== "refunding" && !(await purchases().update({ order_id: orderId, status: before }, { status: "refunding" }))) throw new PurchaseError("That order has just changed. Reload the page.", 409);
  let id: string | null = null;
  try {
    const payment = row.payment_id ?? (await razorpayOrderPayment(cfg, orderId));
    if (!payment) throw new ProviderError("No captured payment", 400);
    // Refunded in Razorpay's own dashboard already, or by a press whose answer was lost.
    if ((await razorpayRefunded(cfg, payment)) < Number(row.amount)) id = (await razorpayRefund(cfg, { paymentId: payment, amount: Number(row.amount), key: `course-refund-${orderId}` })).id;
  } catch (e) {
    // Only a clear refusal puts it back. Anything else may have gone through: it stays "refunding" and can be pressed again.
    const refused = e instanceof ProviderError && e.status >= 400 && e.status < 500 && e.status !== 409 && e.status !== 429;
    if (refused && before !== "refunding") await purchases().update({ order_id: orderId, status: "refunding" }, { status: before });
    await recordServerAudit(row.tenant_id, { actionId: `refund:${orderId}`, actionType: "course_refund", event: "failed", detail: e instanceof ProviderError ? String(e.status) : "error" });
    throw new PurchaseError(refused ? "Razorpay refused the refund. Your Razorpay balance may be too low; check the payment there." : "Razorpay didn't answer. Press Refund again; it never refunds twice.", 502);
  }
  await ledger(row, "refund", id ?? orderId, now.toISOString());
  await purchases().update({ order_id: orderId, status: "refunding" }, { status: "refunded", refund_id: id, refunded_at: now.toISOString() });
  await recordServerAudit(row.tenant_id, { actionId: `refund:${orderId}`, actionType: "course_refund", event: "succeeded", detail: row.course });
}

export async function declineRefund(orderId: string): Promise<void> {
  const row = await purchases().one({ order_id: orderId });
  if (!row || !(await purchases().update({ order_id: orderId, status: "refund_requested" }, { status: "refund_declined" }))) throw new PurchaseError("That request has already been answered.", 409);
  await recordServerAudit(row.tenant_id, { actionId: `refund:${orderId}`, actionType: "course_refund", event: "declined", detail: row.course });
}
