import { rupees } from "@/domain/skills/coursePrice";
import { siteUrl } from "@/lib/siteUrl";
import { recordServerAudit } from "../audit";
import { EMAIL_COLORS, escapeHtml, renderEmailLayout } from "../email/layout";
import { platformEnv } from "../jobslake/platformKeys";
import { parseEmailList, sendMail } from "../notify";
import { crashAlertsOn } from "../platform/crash";
import { teamRecipients } from "../platform/teamEmails";
import { titleOf } from "./receipt";
import type { PurchaseRow } from "./purchaseStore";

/**
 * Tells the admins that a buyer asked for a refund, which waits for one of them to answer it. It names the course and
 * the amount, never the buyer or their reason: Sales & coupons shows the request. Called once a request, by the press
 * that changed the order. Never throws, and only the live site sends.
 */
export async function alertRefundAsked(row: Pick<PurchaseRow, "order_id" | "tenant_id" | "course" | "amount" | "test">): Promise<void> {
  if (!crashAlertsOn()) return;
  try {
    const env = await platformEnv();
    const admins = parseEmailList(env.JOBSLAKE_ADMIN_EMAILS);
    const { to, off } = await teamRecipients("refund-asked", admins.length ? admins : parseEmailList(env.CONTACT_NOTIFY_EMAILS));
    if (off) return;
    const origin = siteUrl().origin;
    const link = `${origin}/platform/jobs-lake/course-sales`;
    const line = `Someone who bought ${await titleOf(row.course)} for ${rupees(Number(row.amount))} asked for their money back.${row.test ? " It was a test payment, so no money moved." : ""}`;
    const next = "They keep the course until you refund or decline it.";
    const mail = renderEmailLayout({
      origin,
      bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 12px">A refund to answer</div>
<div style="font-size:14px;margin:0 0 8px">${escapeHtml(line)}</div><div style="font-size:14px;margin:0 0 14px">${next}</div>
<div style="font-size:14px"><a href="${escapeHtml(link)}" style="color:${EMAIL_COLORS.brand600}">Open Sales &amp; coupons</a></div>`,
      bodyText: `A refund to answer\n\n${line}\n\n${next}\n\nOpen Sales & coupons: ${link}`,
      reason: "You're getting this because this address is set to receive WonderWorks admin alerts.",
      settingsLink: false,
    });
    let sent = false;
    for (const one of to) if ((await sendMail({ to: one, subject: "[WonderWorks] A course refund was asked for", ...mail }, env)).sent) sent = true;
    await recordServerAudit(row.tenant_id, { actionId: `refund:${row.order_id}`, actionType: "course_refund_alert", event: sent ? "succeeded" : "failed" });
  } catch (e) {
    console.error("[skill-up] refund alert failed:", e instanceof Error ? e.message : "unknown");
  }
}
