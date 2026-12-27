import { EMAIL_COLORS, escapeHtml, renderEmailLayout } from "@/server/email/layout";
import { platformEnv } from "@/server/jobslake/platformKeys";
import { parseEmailList, sendMail } from "@/server/notify";
import { siteUrl } from "@/lib/siteUrl";
import { teamRecipients, type TeamEmailId } from "./teamEmails";

export interface TeamMail {
  /** Which email this is, so the owner can redirect it (teamEmails.ts). */
  id: TeamEmailId;
  subject: string;
  head: string;
  facts: [string, string][];
  /** A page of the admin. */
  link: { path: string; label: string };
  /** How often it can come. */
  reason: string;
}

/** An email to whoever runs the platform: the team addresses (Admin → Platform keys), else the platform admins; the owner's choice in the WonderApps portal wins. "off" when they switched it off. */
export async function mailTeam(m: TeamMail): Promise<"sent" | "off" | "failed"> {
  const env = await platformEnv();
  const team = parseEmailList(env.CONTACT_NOTIFY_EMAILS);
  const { to, off } = await teamRecipients(m.id, team.length ? team : parseEmailList(env.JOBSLAKE_ADMIN_EMAILS));
  if (off) return "off";
  const origin = siteUrl().origin;
  const url = `${origin}${m.link.path}`;
  const C = EMAIL_COLORS;
  const mail = renderEmailLayout({
    origin,
    bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 12px">${escapeHtml(m.head)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px">${m.facts.map(([k, v]) => `<tr><td width="60" style="padding:3px 12px 3px 0;color:${C.muted};font-size:13px;vertical-align:top">${escapeHtml(k)}</td><td style="padding:3px 0;font-size:14px;word-break:break-word">${escapeHtml(v)}</td></tr>`).join("")}</table>
<div style="font-size:14px"><a href="${escapeHtml(url)}" style="color:${C.brand600}">${escapeHtml(m.link.label)}</a></div>`,
    bodyText: `${m.head}\n\n${m.facts.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${m.link.label}: ${url}`,
    reason: `You're getting this because this address is set to receive WonderWorks admin reports. ${m.reason}`,
    settingsLink: false,
  });
  let sent = false;
  for (const one of to) if ((await sendMail({ to: one, subject: `[WonderWorks] ${m.subject}`.slice(0, 150), ...mail }, env)).sent) sent = true;
  return sent ? "sent" : "failed";
}
