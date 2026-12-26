/**
 * The email that confirms an account was deleted: the person's own record of it, and a warning if someone else did it.
 * Sent only after the deletion succeeded, to the address the account had; nothing is kept to send it later.
 */
import { siteUrl } from "@/lib/siteUrl";
import { escapeHtml, renderEmailLayout } from "@/server/email/layout";
import { sendMail } from "@/server/notify";
import { freshBrand } from "@/server/platform/brand";
import { routeFailed } from "@/server/platform/crash";

export function deletedEmail(origin: string): { subject: string; html: string; text: string } {
  const head = "Your account is deleted";
  const lines = [
    "Your WonderWorks account and its data have been deleted, and this can't be undone.",
    "We keep only what the law requires, such as payment records. The privacy notice below lists it and says for how long.",
    "If you didn't ask for this, contact us straight away.",
  ];
  const contact = { label: "Contact us", href: "/contact" };
  const mail = renderEmailLayout({
    origin,
    bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 12px">${head}</div>\n${lines.map((l) => `<p style="margin:0 0 14px">${escapeHtml(l)}</p>`).join("\n")}`,
    bodyText: [head, "", ...lines].join("\n"),
    reason: "You're getting this because this address belonged to the deleted account. It's the last email about it.",
    settingsLink: false,
    links: [contact],
  });
  return { subject: "Your WonderWorks account is deleted", ...mail };
}

/** Never throws: the account is already gone, whatever happens to its email. */
export async function sendDeletedEmail(to: string): Promise<void> {
  try {
    await freshBrand();
    const r = await sendMail({ to, ...deletedEmail(siteUrl().origin) });
    if (!r.sent) routeFailed("account deletion email not sent", new Error(r.reason ?? "unknown"));
  } catch (e) {
    routeFailed("account deletion email not sent", e);
  }
}
