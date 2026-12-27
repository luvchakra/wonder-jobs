/**
 * Notifies operators when a landing-page contact message comes in. Recipients come from
 * `CONTACT_NOTIFY_EMAILS` (comma-separated); delivery goes through the operator's own mailbox over
 * SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` — e.g. GoDaddy's smtpout.secureserver.net
 * with connect@wonderapps.biz). Without SMTP settings the notification is logged server-side instead
 * of pretending to be delivered — same honesty pattern as the app's other optional integrations.
 */
import nodemailer from "nodemailer";
import { siteUrl } from "@/lib/siteUrl";
import { EMAIL_COLORS, EMAIL_LOGO, escapeHtml, renderEmailLayout } from "@/server/email/layout";
import { brandText, renames } from "@/domain/platform/brand";
import { branded, currentBrand } from "@/lib/brand/current";
import { brandPicture, freshBrand } from "@/server/platform/brand";
import { platformEnv, withPlatformKeys } from "@/server/jobslake/platformKeys";

/** The environment variables read here (process.env in the app; a plain object in tests). */
type Env = Record<string, string | undefined>;

export interface ContactNotifyPayload {
  name: string;
  email: string;
  topic: string;
  message: string;
  page?: string | null;
}

/** Splits, trims, dedupes and validates a comma-separated address list. Invalid entries are dropped, not thrown. */
export function parseEmailList(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const addr = part.trim().toLowerCase();
    if (addr && EMAIL_RE.test(addr)) seen.add(addr);
  }
  return [...seen];
}

export interface NotifyResult {
  attempted: boolean;
  sent: boolean;
  recipients: string[];
  reason?: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  /** The From header: the mailbox itself, under the product's name, unless `CONTACT_FROM_EMAIL` says otherwise. */
  from: string;
}

/**
 * SMTP settings, or null when any required one is missing. By default the deployment's variables, else the ones set on
 * Admin → Settings → Platform keys (owner, 2026-11-06); async callers read the store first (`platformEnv`).
 */
export function smtpConfig(env: Env = withPlatformKeys()): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  const port = Number(env.SMTP_PORT?.trim() || 465);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  // Mailbox providers such as GoDaddy only send as the signed-in mailbox, so that is the default sender.
  return { host, port, user, pass, from: sender(env.CONTACT_FROM_EMAIL?.trim() || `WonderWorks <${user}>`) };
}

/** The sender under the branding's name. The address stays the mailbox's own: the branding's contact address may be one it can't send as. */
function sender(from: string): string {
  const [, name, address] = from.match(/^(.*?)\s*(<[^<>]+>)$/) ?? [];
  if (!name) return from;
  const shown = branded(name);
  // A name with a comma or the like would read as two addresses unless quoted.
  return shown !== name && /[^\p{L}\p{N} ]/u.test(shown) ? `"${shown.replace(/["\\]/g, "")}" ${address}` : `${shown} ${address}`;
}

/**
 * An email's own words under the branding's name, with the logo its heading shows attached. Rendered emails already
 * have the branding's colours and heading (server/email/layout.ts).
 */
async function inBrand<T extends { subject: string; text: string; html?: string }>(mail: T): Promise<T & { attachments?: { filename: string; content: Buffer; contentType: string; cid: string }[] }> {
  const named = { ...mail, subject: branded(mail.subject), text: branded(mail.text), html: mail.html && brandedHtml(mail.html) };
  if (!named.html?.includes(`cid:${EMAIL_LOGO}`)) return named;
  const logo = await brandPicture("logo").catch(() => null);
  if (!logo) return { ...named, html: named.html.replace(new RegExp(`<img src="cid:${EMAIL_LOGO}" alt="([^"]*)"[^>]*>`), "$1") };
  return { ...named, attachments: [{ filename: "logo.png", content: logo, contentType: "image/png", cid: EMAIL_LOGO }] };
}

/** `branded` for markup: the name is escaped, and only the words between tags change, never a link's address. */
export function brandedHtml(html: string): string {
  const b = currentBrand();
  if (!renames(b)) return html;
  const safe = { ...b, name: b.name && escapeHtml(b.name), assistant: b.assistant && escapeHtml(b.assistant) };
  return html.replace(/(^|>)([^<]+)/g, (_m, close: string, words: string) => close + brandText(words, safe));
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1"]);

/** The operator's copy of a contact message, in the branded frame. Every visitor-supplied value is escaped. */
export function renderContactEmail(payload: ContactNotifyPayload, origin: string): { subject: string; html: string; text: string } {
  const C = EMAIL_COLORS;
  const where = payload.page ?? "the landing page";
  const row = (label: string, value: string) => `<tr><td width="70" style="padding:3px 12px 3px 0;color:${C.muted};font-size:13px;vertical-align:top">${label}</td><td style="padding:3px 0;font-size:14px;color:${C.ink}">${value}</td></tr>`;
  const bodyHtml = `<div style="font-size:18px;font-weight:700;margin:0 0 12px">New contact message</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px">${row("From", `${escapeHtml(payload.name)} &lt;<a href="mailto:${escapeHtml(payload.email)}" style="color:${C.brand600}">${escapeHtml(payload.email)}</a>&gt;`)}${row("Topic", escapeHtml(payload.topic))}${row("Page", escapeHtml(where))}</table>
<div style="background:${C.bg};border:1px solid ${C.line};border-left:4px solid ${C.brand500};border-radius:10px;padding:14px 16px;font-size:14px;line-height:1.55;white-space:pre-wrap">${escapeHtml(payload.message).replace(/\r?\n/g, "<br>")}</div>
<div style="font-size:13px;color:${C.muted};margin:14px 0 0">Reply to this email to answer ${escapeHtml(payload.email)}.</div>`;
  const bodyText = `${payload.name} <${payload.email}> wrote via ${where} (topic: ${payload.topic}):\n\n${payload.message}\n\nReply to this email to answer ${payload.email}.`;
  const mail = renderEmailLayout({
    origin,
    bodyHtml,
    bodyText,
    reason: "You're getting this because this address is set to receive WonderWorks contact-form messages.",
    // These recipients come from the server's settings, not an account's notification settings.
    settingsLink: false,
  });
  return { subject: `[WonderWorks contact] ${payload.topic} — ${payload.name}`, ...mail };
}

/**
 * Best-effort notification. Never throws: a failure here must never fail the person's contact
 * submission, which is already safely stored (or logged).
 */
export async function notifyContactRecipients(payload: ContactNotifyPayload, given?: Env, id: "contact-message" | "feedback" | "course-request" = "contact-message"): Promise<NotifyResult> {
  const env = given ?? (await platformEnv());
  // Imported here: teamEmails.ts reads this file's address rules.
  const { teamRecipients } = await import("@/server/platform/teamEmails");
  const { to: recipients } = await teamRecipients(id, parseEmailList(env.CONTACT_NOTIFY_EMAILS));
  if (recipients.length === 0) return { attempted: false, sent: false, recipients: [] };

  const smtp = smtpConfig(env);
  if (!smtp) {
    // No mailbox configured: say so honestly instead of pretending to deliver.
    // Recipients are the operator's own addresses; the sender's name, address and message stay out of the logs.
    console.info("[contact] notification not sent (SMTP_HOST, SMTP_USER and SMTP_PASS not all set)", { recipients: recipients.length, topic: payload.topic });
    return { attempted: true, sent: false, recipients, reason: "no email provider configured" };
  }

  const secure = smtp.port === 465;
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure,
    // Never send the mailbox password in the clear: anything other than implicit TLS must upgrade with
    // STARTTLS. Only a loopback server (local testing) may skip it.
    requireTLS: !secure && !LOOPBACK.has(smtp.host),
    ignoreTLS: !secure && LOOPBACK.has(smtp.host),
    auth: { user: smtp.user, pass: smtp.pass },
    // A contact submission waits on this; give up quickly rather than hold the request.
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 10_000,
  });

  try {
    await freshBrand();
    const mail = await inBrand(renderContactEmail(payload, siteUrl().origin));
    await transport.sendMail({ from: smtp.from, to: recipients, replyTo: payload.email, subject: mail.subject, text: mail.text, html: mail.html, attachments: mail.attachments });
    return { attempted: true, sent: true, recipients };
  } catch (e) {
    // The provider's error (e.g. "535 Authentication failed") says what to fix; it never contains the password.
    console.error("[contact] notification send failed", e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300));
    return { attempted: true, sent: false, recipients, reason: "send failed" };
  } finally {
    transport.close();
  }
}

export interface MailMessage {
  to: string;
  subject: string;
  /** Built with `renderEmailLayout` (server/email/layout.ts), so every email carries the brand frame. */
  html?: string;
  text: string;
  headers?: Record<string, string>;
  /** Where replies go, e.g. the hiring person who made a decision. */
  replyTo?: string;
}

/**
 * Sends one email through the same mailbox as the contact notifications. Never throws; without SMTP
 * settings nothing is sent and the result says so.
 */
export async function sendMail(msg: MailMessage, given?: Env): Promise<{ sent: boolean; reason?: string }> {
  await freshBrand();
  const smtp = smtpConfig(given ?? (await platformEnv()));
  if (!smtp) return { sent: false, reason: "no email provider configured" };
  const secure = smtp.port === 465;
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure,
    requireTLS: !secure && !LOOPBACK.has(smtp.host),
    ignoreTLS: !secure && LOOPBACK.has(smtp.host),
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
  });
  try {
    const mail = await inBrand(msg);
    await transport.sendMail({ from: smtp.from, to: mail.to, replyTo: mail.replyTo, subject: mail.subject, text: mail.text, html: mail.html, headers: mail.headers, attachments: mail.attachments });
    return { sent: true };
  } catch (e) {
    console.error("[mail] send failed", e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300));
    return { sent: false, reason: "send failed" };
  } finally {
    transport.close();
  }
}
