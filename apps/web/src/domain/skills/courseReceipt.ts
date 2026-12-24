import { COURSE_CURRENCY, rupees, type PurchaseStatus } from "./coursePrice";
import { formatMoney } from "@/domain/billing/format";

/**
 * The receipt for a course somebody bought: proof of what they paid, for what and when. It is not a GST tax invoice:
 * that needs a registration, a serial number and a tax breakdown WonderWorks doesn't have yet, so it never says it is.
 */
export interface CourseReceipt {
  orderId: string;
  paymentId?: string;
  course: string;
  /** The full price and what was paid, in the currency's smallest unit. */
  list: number;
  amount: number;
  currency: string;
  coupon?: string;
  status: PurchaseStatus;
  paidAt: string;
  refundedAt?: string;
  /** Paid with Razorpay's test keys: no money moved. */
  test: boolean;
}

export const RECEIPT_NOTE = "This is a receipt for your payment. It isn't a tax invoice.";
export const receiptHref = (orderId: string) => `/receipt/${encodeURIComponent(orderId)}`;
export const receiptMoney = (r: Pick<CourseReceipt, "currency">, amount: number) => (r.currency === COURSE_CURRENCY ? rupees(amount) : formatMoney(amount, r.currency));
/** The day in India, where the sale is made, whoever's server or browser writes it. */
export const receiptDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** What was charged, line by line; the last is the total. */
export function receiptLines(r: CourseReceipt): { label: string; amount: string }[] {
  const off = r.list - r.amount;
  return [
    ...(off > 0 ? [{ label: "Full price", amount: receiptMoney(r, r.list) }, { label: r.coupon ? `Coupon ${r.coupon}` : "Sale", amount: `−${receiptMoney(r, off)}` }] : []),
    { label: "Total paid", amount: receiptMoney(r, r.amount) },
  ];
}

/** Where the money stands, when it is anything but simply paid. */
export function receiptStatus(r: CourseReceipt): string | undefined {
  if (r.status === "refunded") return `Refunded in full${r.refundedAt ? ` on ${receiptDay(r.refundedAt)}` : ""}`;
  if (r.status === "refunding") return "Refund on its way";
  return undefined;
}
