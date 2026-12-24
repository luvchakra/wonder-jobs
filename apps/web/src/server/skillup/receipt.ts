import { OWNED } from "@/domain/skills/coursePrice";
import { withSetting } from "@/domain/skills/courseControl";
import { receiptDay, receiptHref, receiptLines, RECEIPT_NOTE, type CourseReceipt } from "@/domain/skills/courseReceipt";
import { siteUrl } from "@/lib/siteUrl";
import { accountEmail } from "../accountEmail";
import { recordServerAudit } from "../audit";
import type { Session } from "../auth";
import { EMAIL_COLORS, escapeHtml, renderEmailLayout } from "../email/layout";
import { sendMail } from "../notify";
import { courseControl } from "./catalogue";
import { COURSES } from "./courses";
import { purchases, type PurchaseRow } from "./purchaseStore";

/** A course's title as the admin worded it; its slug when it's no longer in the catalogue. */
export async function titleOf(slug: string): Promise<string> {
  const own = COURSES.find((c) => c.slug === slug);
  return own ? withSetting(own, (await courseControl().catch(() => null))?.courses[slug]).title : slug;
}

/** The receipt for a paid course order: a page only its buyer can open, and one email when the payment is confirmed. */
async function receiptOf(row: PurchaseRow): Promise<CourseReceipt | null> {
  if (!row.paid_at || !(OWNED.includes(row.status) || row.status === "refunded")) return null;
  return {
    orderId: row.order_id,
    ...(row.payment_id ? { paymentId: row.payment_id } : {}),
    course: await titleOf(row.course),
    list: Number(row.list_amount),
    amount: Number(row.amount),
    currency: row.currency,
    ...(row.coupon ? { coupon: row.coupon } : {}),
    status: row.status,
    paidAt: row.paid_at,
    ...(row.refunded_at ? { refundedAt: row.refunded_at } : {}),
    test: row.test,
  };
}

/** This member's own receipt; null for anyone else's order, or one that was never paid. */
export async function myReceipt(session: Session, orderId: string): Promise<CourseReceipt | null> {
  const row = await purchases().one({ order_id: orderId, tenant_id: session.tenantId });
  return row ? receiptOf(row) : null;
}

export function receiptEmail(r: CourseReceipt, firstName?: string): { subject: string; html: string; text: string } {
  const C = EMAIL_COLORS;
  const origin = siteUrl().origin;
  const link = new URL(receiptHref(r.orderId), origin).toString();
  const hi = firstName ? `Hi ${firstName},` : "Hi,";
  const said = `Your payment went through, and ${r.course} is yours to keep.`;
  const test = r.test ? "Test payment: no money moved." : "";
  const rows = [
    { label: "Course", amount: r.course },
    { label: "Paid on", amount: receiptDay(r.paidAt) },
    ...receiptLines(r),
    { label: "Order", amount: r.orderId },
    ...(r.paymentId ? [{ label: "Payment", amount: r.paymentId }] : []),
  ];
  const mail = renderEmailLayout({
    origin,
    preheader: `${r.course}, ${receiptDay(r.paidAt)}`,
    bodyHtml: `<p style="margin:0 0 10px">${escapeHtml(hi)}</p><p style="margin:0 0 16px">${escapeHtml(said)}</p>${test ? `<p style="margin:0 0 16px;font-weight:700">${test}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid ${C.line}">${rows.map((x) => `<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.muted};vertical-align:top">${escapeHtml(x.label)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid ${C.line};font-size:14px;word-break:break-word${x.label === "Total paid" ? ";font-weight:700" : ""}">${escapeHtml(x.amount)}</td></tr>`).join("")}</table>
<p style="margin:0 0 16px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:${C.brand600};color:#ffffff;text-decoration:none;font-weight:600">Open receipt</a></p><p style="margin:0;font-size:13px;color:${C.muted}">${escapeHtml(RECEIPT_NOTE)}</p>`,
    bodyText: [hi, said, test, rows.map((x) => `${x.label}: ${x.amount}`).join("\n"), `Open receipt: ${link}`, RECEIPT_NOTE].filter(Boolean).join("\n\n"),
    reason: "You're getting this because you bought a course on WonderWorks.",
    settingsLink: false,
  });
  return { subject: `${r.test ? "Test payment: " : ""}Your receipt for ${r.course}`, ...mail };
}

/**
 * Emails the buyer their receipt. Called once, by whichever settle marked the order paid. Never throws: the course is
 * open and the receipt is on its page whether or not the email goes.
 */
export async function emailReceipt(orderId: string): Promise<void> {
  try {
    const row = await purchases().one({ order_id: orderId });
    const receipt = row && (await receiptOf(row));
    const to = row && (await accountEmail(row.tenant_id));
    if (!row || !receipt || !to) return;
    const r = await sendMail({ to: to.email, ...receiptEmail(receipt, to.name) });
    await recordServerAudit(row.tenant_id, { actionId: `receipt:${orderId}`, actionType: "course_receipt", event: r.sent ? "succeeded" : "failed", detail: r.reason });
  } catch (e) {
    console.error("[skill-up] receipt email failed:", e instanceof Error ? e.message : "unknown");
  }
}
