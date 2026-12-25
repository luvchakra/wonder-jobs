import { EMAIL_COLORS, escapeHtml, renderEmailLayout } from "./layout";

/** What Admin → Settings → Platform keys sends when an admin presses Send a test email: the same frame and button as members' emails. */
export function platformTestEmail(origin: string): { subject: string; html: string; text: string } {
  const title = "Your mailbox is working";
  const lines = [
    "This is a test from WonderWorks. If you're reading it, the mailbox saved in Platform keys can send email.",
    "Messages, bookings and reminders go to members from the same mailbox and look like this one.",
  ];
  const link = new URL("/platform/jobs-lake/platform-keys", origin).toString();
  const mail = renderEmailLayout({
    origin,
    bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 8px">${title}</div>${lines.map((l) => `<p style="margin:0 0 16px">${escapeHtml(l)}</p>`).join("")}<p style="margin:0"><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:${EMAIL_COLORS.brand600};color:#ffffff;text-decoration:none;font-weight:600">Open Platform keys</a></p>`,
    bodyText: [title, ...lines, `Open Platform keys: ${link}`].join("\n\n"),
    reason: "You're getting this because you pressed Send a test email in Platform keys.",
    settingsLink: false,
  });
  return { subject: "WonderWorks test email", ...mail };
}
