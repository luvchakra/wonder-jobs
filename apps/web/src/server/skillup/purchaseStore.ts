import { after } from "next/server";
import { OWNED, type PurchaseStatus } from "@/domain/skills/coursePrice";
import { recordServerAudit } from "../audit";
import { razorpayConfig } from "../billing/config";
import { loadBillingKeys } from "../billing/credentials";
import { entryFor } from "../billing/ledger";
import { razorpayOrder, razorpayOrderPayment } from "../billing/razorpay";
import { billingStore } from "../billing/store";
import { sha256Hex } from "../crypto";
import { table } from "../db/table";

/**
 * Purchases of single Skill Up courses (`wonderjobs.course_purchases`), and how an order becomes one. As with plans
 * (server/billing/service.ts), nothing the browser says counts: a purchase is paid only when Razorpay itself says the
 * order is, and every payment and refund is in the append-only billing ledger before anything changes.
 */
export type PurchaseRow = {
  order_id: string;
  tenant_id: string;
  course: string;
  list_amount: number;
  amount: number;
  currency: string;
  coupon: string | null;
  test: boolean;
  status: PurchaseStatus;
  payment_id: string | null;
  refund_id: string | null;
  refund_reason: string | null;
  lessons_opened: number | null;
  lessons_total: number | null;
  created_at: string;
  paid_at: string | null;
  refund_requested_at: string | null;
  refunded_at: string | null;
};
export const purchases = () => table<PurchaseRow>("course_purchases");

/** Before migration 0066 nobody has bought anything: that must not stop an account's export or deletion, or the daily check. Any other failure does. */
const NO_TABLE = /course_purchases.*(schema cache|does not exist)/i;
const ifTable = <T>(work: Promise<T>, nothing: T): Promise<T> =>
  work.catch((e) => {
    if (e instanceof Error && NO_TABLE.test(e.message)) return nothing;
    throw e;
  });

/** An order nobody paid is asked about for this long, then closed. */
const OPEN_DAYS = 7;

/** The courses this member has paid for. */
export async function boughtBy(tenantId: string): Promise<Set<string>> {
  const rows = await purchases().findIn("status", [...OWNED], { tenant_id: tenantId });
  return new Set(rows.map((r) => r.course));
}

/** How many purchases have used a coupon. */
export async function couponUses(code: string): Promise<number> {
  return (await purchases().findIn("status", [...OWNED], { coupon: code })).length;
}

export async function ledger(row: PurchaseRow, kind: "payment_succeeded" | "refund", id: string, at: string): Promise<void> {
  const eventId = kind === "refund" ? `order:${row.order_id}:refund` : `order:${row.order_id}:paid`;
  await billingStore().append(entryFor({ provider: "razorpay", eventId, providerType: kind === "refund" ? "refund.created" : "order.paid", kind, tenantId: row.tenant_id, subscriptionId: row.order_id, amount: row.amount, currency: row.currency, occurredAt: at }, sha256Hex(`${eventId}:${id}`), kind === "refund" ? "course_refunded" : "course_paid"));
}

export type Settled = "paid" | "unpaid" | "expired" | "unknown_order" | "mismatch";

/**
 * Brings one order up to date from Razorpay's own record of it. Safe to repeat and to run twice at once: the ledger
 * takes one entry an order, and only a row still open is changed.
 */
export async function settleCourseOrder(orderId: string, now = new Date()): Promise<Settled> {
  const row = await purchases().one({ order_id: orderId });
  if (!row) return "unknown_order";
  if (OWNED.includes(row.status) || row.status === "refunded") return "paid";
  await loadBillingKeys();
  const cfg = razorpayConfig();
  if (!cfg) return "unpaid";
  const o = await razorpayOrder(cfg, orderId);
  if (o.notes.tenant_id !== row.tenant_id || o.notes.course !== row.course || o.amount !== Number(row.amount) || o.currency !== row.currency) {
    console.error(`[skill-up] order ${orderId} doesn't match its purchase`);
    return "mismatch";
  }
  if (o.status === "paid" && o.amountPaid >= o.amount) {
    const payment = await razorpayOrderPayment(cfg, orderId);
    const at = now.toISOString();
    await ledger(row, "payment_succeeded", payment ?? orderId, at);
    const changed = await purchases().update({ order_id: orderId, status: row.status }, { status: "paid", payment_id: payment ?? null, paid_at: at });
    // Only the one that marked it paid sends the receipt, so it goes once however often an order is settled.
    if (changed) {
      await recordServerAudit(row.tenant_id, { actionId: `course:${orderId}`, actionType: "course_purchase", event: "succeeded", detail: `${row.course} ${row.amount} ${row.currency}` });
      // Loaded here: receipt.ts reads the catalogue, which reads this file.
      afterAnswer(() => import("./receipt").then((m) => m.emailReceipt(orderId)));
    }
    return "paid";
  }
  if (row.status === "created" && now.getTime() - Date.parse(row.created_at) > OPEN_DAYS * 86_400_000) {
    await purchases().update({ order_id: orderId, status: "created" }, { status: "expired" });
    return "expired";
  }
  return "unpaid";
}

/** Sends an email once the answer has gone, so a slow mailbox never holds up the member. */
export function afterAnswer(work: () => Promise<void>): void {
  const send = () => work().catch((e) => console.error("[skill-up] email failed:", e instanceof Error ? e.message : "unknown"));
  try {
    after(send);
  } catch {
    void send(); // outside a request
  }
}

/** Daily: every order still open is asked about, so a payment whose confirmation never reached us still opens its course. */
export async function reconcileCourseOrders(now = new Date(), budgetMs = 30_000): Promise<{ checked: number; paid: number; errors: number }> {
  const report = { checked: 0, paid: 0, errors: 0 };
  const started = Date.now();
  for (const row of await ifTable(purchases().find({ status: "created" }, { order: "created_at", limit: 500 }), [])) {
    if (Date.now() - started > budgetMs) break;
    report.checked++;
    try {
      if ((await settleCourseOrder(row.order_id, now)) === "paid") report.paid++;
    } catch {
      report.errors++;
    }
  }
  return report;
}

/* ---- The account's export and erasure. Payments stay in the billing ledger, as the law asks. ---- */

export async function exportPurchases(tenantId: string): Promise<unknown> {
  return (await ifTable(purchases().find({ tenant_id: tenantId }, { order: "created_at" }), [])).map((r) => ({ course: r.course, order: r.order_id, amount: Number(r.amount), currency: r.currency, coupon: r.coupon, status: r.status, orderedAt: r.created_at, paidAt: r.paid_at, refundReason: r.refund_reason, refundedAt: r.refunded_at }));
}
export async function erasePurchases(tenantId: string): Promise<void> {
  await ifTable(purchases().remove({ tenant_id: tenantId }), 0);
}
