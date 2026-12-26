/**
 * Sign-in emails in our own frame, so they follow the branding like every other email (Admin → Settings → Branding).
 *
 * Supabase Auth makes the link and counts the emails; its Send Email Hook hands each one here to be written and sent.
 * The hook signs what it sends (Standard Webhooks) with `AUTH_EMAIL_HOOK_SECRET`; anything unsigned is refused, since a
 * caller could otherwise send mail from our mailbox. Turning the hook off in Supabase brings its own plain emails back.
 *
 * The test site's Supabase hands its emails to the live site too, signed with its own secret (`AUTH_EMAIL_HOOK_SECRET_TEST`):
 * its own address sits behind Vercel's sign-in, which Supabase can't pass. Those are marked as the test site's, link only
 * to it, and have a small daily allowance of their own.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { siteUrl } from "@/lib/siteUrl";
import { EMAIL_COLORS, escapeHtml, renderEmailLayout } from "./email/layout";
import { takeTestSiteEmail } from "./notifications/allowance";
import { sendMail } from "./notify";
import { freshBrand } from "./platform/brand";

const TOLERANCE_S = 300;
export const TEST_SITE = "https://test.works.wonderapps.biz";

/** Whether Supabase Auth sent this: signed with our secret, in the last five minutes. */
export function signedByAuth(headers: Headers, body: string, secret: string | undefined, now = Date.now()): boolean {
  const key = Buffer.from(secret?.replace(/^v1,/, "").replace(/^whsec_/, "") ?? "", "base64");
  const id = headers.get("webhook-id");
  const at = headers.get("webhook-timestamp");
  const given = headers.get("webhook-signature");
  if (key.length < 16 || !id || !at || !given || !(Math.abs(now / 1000 - Number(at)) <= TOLERANCE_S)) return false;
  const expected = createHmac("sha256", key).update(`${id}.${at}.${body}`).digest();
  return given.split(" ").some((one) => {
    const [version, signature] = one.split(",");
    const bytes = Buffer.from(signature ?? "", "base64");
    return version === "v1" && bytes.length === expected.length && timingSafeEqual(bytes, expected);
  });
}

const Payload = z.object({
  user: z.object({ email: z.string(), new_email: z.string().nullish() }),
  email_data: z.object({
    token: z.string().default(""),
    token_hash: z.string().default(""),
    token_hash_new: z.string().default(""),
    redirect_to: z.string().default(""),
    email_action_type: z.string(),
  }),
});
export type AuthEmailPayload = z.infer<typeof Payload>;
export const readAuthEmail = (raw: unknown) => Payload.safeParse(raw);

interface Words {
  subject: string;
  head: string;
  lines: string[];
  button?: string;
  after?: string;
}

const IGNORE = "If you didn't ask for this, you can ignore this email.";
/** Every subject names the app: our apps share one mailbox, and Gmail puts emails from one sender with one subject in a single conversation. `write` adds the time, or a second one there is folded away with its button. */
const WORDS: Record<string, Words> = {
  signup: { subject: "Confirm your email for WonderWorks", head: "Confirm your email address", lines: ["Open the link below to confirm this address and finish signing up to WonderWorks."], button: "Confirm email address", after: IGNORE },
  magiclink: { subject: "Your WonderWorks sign-in link", head: "Your sign-in link", lines: ["Open the link below to sign in to WonderWorks. It works once, for an hour."], button: "Sign in", after: IGNORE },
  recovery: { subject: "Reset your WonderWorks password", head: "Reset your password", lines: ["Open the link below to choose a new WonderWorks password. It works once, for an hour."], button: "Choose a new password", after: IGNORE },
  invite: { subject: "You've been invited to WonderWorks", head: "You've been invited", lines: ["Open the link below to set up your WonderWorks account."], button: "Accept invitation", after: IGNORE },
};
WORDS.email = WORDS.magiclink;

export interface AuthEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** "26 Dec, 12:46:05 PM IST": Supabase Auth sends one address at most one a minute, and seconds tell apart those of two addresses read in one inbox. */
const sentAt = (at = new Date()) => `${at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).replace(/\s?[ap]m$/i, (m) => ` ${m.trim().toUpperCase()}`)} IST`;

function write(origin: string, to: string, w: Words, link: string | null, code?: string): AuthEmail {
  const C = EMAIL_COLORS;
  const p = (s: string) => `<p style="margin:0 0 14px">${escapeHtml(s)}</p>`;
  const bodyHtml = `<div style="font-size:18px;font-weight:700;margin:0 0 12px">${escapeHtml(w.head)}</div>
${w.lines.map(p).join("\n")}
${code ? `<p style="margin:0 0 14px;font-size:24px;font-weight:700;letter-spacing:4px">${escapeHtml(code)}</p>` : ""}${link && w.button ? `<p style="margin:0 0 18px"><a href="${escapeHtml(link)}" style="display:inline-block;background:${C.brand600};color:#ffffff;text-decoration:none;font-weight:600;border-radius:10px;padding:11px 18px">${escapeHtml(w.button)}</a></p>` : ""}
${w.after ? `<p style="margin:0;font-size:13px;color:${C.muted}">${escapeHtml(w.after)}</p>` : ""}`;
  const bodyText = [w.head, "", ...w.lines, ...(code ? ["", code] : []), ...(link && w.button ? ["", `${w.button}: ${link}`] : []), ...(w.after ? ["", w.after] : [])].join("\n");
  const mail = renderEmailLayout({ origin, bodyHtml, bodyText, reason: "You're getting this because this address was used to sign in or sign up to WonderWorks.", settingsLink: false });
  const subject = code ? w.subject : `${w.subject} (${sentAt()})`;
  return { to, subject: origin === TEST_SITE ? `[Test site] ${subject}` : subject, ...mail };
}

/** The page that finishes an emailed link (components/auth/AuthCallback.tsx). */
const CALLBACK = "/auth/callback";

/**
 * Where an emailed link goes: our own page, which hands the token to Supabase Auth. So the link is on the address the
 * email comes from, not on Supabase's, and works in any browser, not only the one that asked. The token is after the
 * `#`, which browsers keep to themselves: it reaches no server log.
 */
function linkTo(origin: string, redirectTo: string, tokenHash: string, type: string): string {
  const asked = URL.canParse(redirectTo) ? new URL(redirectTo) : null;
  // Only ever our own page, whatever the request asked for.
  const url = asked?.origin === origin && asked.pathname === CALLBACK ? asked : new URL(CALLBACK, origin);
  url.hash = new URLSearchParams({ token_hash: tokenHash, type }).toString();
  return url.toString();
}

/** The emails one request needs: one, or for a change of address one to each. Null for a kind we don't write. */
export function authEmails({ user, email_data: d }: AuthEmailPayload, origin: string): AuthEmail[] | null {
  const link = (hash: string) => linkTo(origin, d.redirect_to, hash, d.email_action_type);
  if (d.email_action_type === "reauthentication") return [write(origin, user.email, { subject: `${d.token} is your WonderWorks code`, head: "Your verification code", lines: ["Enter this code to go on. It expires shortly."], after: IGNORE }, null, d.token)];
  if (d.email_action_type === "email_change") {
    if (!user.new_email) return null;
    const words: Words = {
      subject: "Confirm your new WonderWorks sign-in email",
      head: "Change your WonderWorks sign-in email",
      lines: [`Someone signed in to your WonderWorks account asked to change its sign-in email from ${user.email} to ${user.new_email}.`, ...(d.token_hash_new ? ["We sent a link to both addresses. The email changes only once both are opened."] : [])],
      button: "Confirm this change",
      after: "If you didn't ask for this, don't open the link, and reset your password.",
    };
    // Supabase's naming runs backwards: `token_hash_new` is for the current address, `token_hash` for the new one.
    return [...(d.token_hash_new ? [write(origin, user.email, words, link(d.token_hash_new))] : []), write(origin, user.new_email, words, link(d.token_hash))];
  }
  const words = Object.hasOwn(WORDS, d.email_action_type) ? WORDS[d.email_action_type] : null;
  return words && d.token_hash ? [write(origin, user.email, words, link(d.token_hash))] : null;
}

/** Writes and sends what Supabase Auth asked for: the live site's, or the test site's. */
export async function sendAuthEmail(payload: AuthEmailPayload, from: "live" | "test" = "live"): Promise<{ sent: boolean; reason?: string }> {
  // The frame takes the branding's colours as it is written.
  await freshBrand();
  const mails = authEmails(payload, from === "test" ? TEST_SITE : siteUrl().origin);
  if (!mails) return { sent: false, reason: `no email for ${payload.email_data.email_action_type}` };
  if (from === "test" && !(await takeTestSiteEmail(mails.length))) return { sent: false, reason: "the test site's emails for today are used up" };
  const all = await Promise.all(mails.map((m) => sendMail(m)));
  return all.find((r) => !r.sent) ?? { sent: true };
}
