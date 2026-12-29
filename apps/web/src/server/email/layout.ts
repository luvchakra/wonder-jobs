/**
 * The one frame every WonderWorks email goes through, as quiet as the landing page (owner, 2026-11-07: "make it simple
 * like landing page"): the WonderWorks name at the top, the email's own content in one plain column, and a small footer
 * saying why the person got it. No coloured bar, no card. Table layout with inline styles only (Gmail, Outlook and
 * Apple Mail drop stylesheets, flexbox and SVG), max 560px wide, and a plain-text twin of everything.
 *
 * The name, logo and colours are the branding's (Admin → Settings → Branding). An uploaded logo travels inside the
 * email (`EMAIL_LOGO`), never as a link to our site: nothing is fetched when it's opened, so there is no remote image
 * for a mail app to hold back or question. The built-in branding has no picture at all.
 *
 * No linked images and nothing hidden (owner, 2026-12-25: Gmail marked an email "suspicious" and hid its images). Google's
 * sender guidelines say hidden HTML can send mail to spam (support.google.com/mail/answer/81126), so there is no hidden
 * preview line: the inbox preview is the email's own first words. The name is live text, which dark mode can recolour.
 */

import { brandColors, brandName, type BrandConfig } from "@/domain/platform/brand";
import { branded, currentBrand } from "@/lib/brand/current";

/** The app's own tokens (globals.css `--wj-*`), copied because mail clients can't read CSS variables. */
export const EMAIL_COLORS = {
  get brand50(): string {
    return brandColors(currentBrand())?.scale[50] ?? "#f1efff";
  },
  get brand500(): string {
    return brandColors(currentBrand())?.scale[500] ?? "#6d4cf5";
  },
  get brand600(): string {
    return brandColors(currentBrand())?.scale[600] ?? "#5b3ae0";
  },
  ink: "#14142b",
  ink2: "#3f4160",
  muted: "#6b6d8a",
  line: "#e6e7f2",
  bg: "#f6f6fb",
  surface: "#ffffff",
} as const;

/** `--wj-gradient-brand`; Outlook ignores gradients and shows `brand500` instead. */
export function emailGradient(): string {
  const c = brandColors(currentBrand());
  return c ? `linear-gradient(135deg,${c.scale[500]} 0%,${c.second} 100%)` : "linear-gradient(135deg,#6d4cf5 0%,#7c5cff 55%,#a66bff 100%)";
}

/** The attached logo's id; `src="cid:…"` shows the attachment in place. server/notify.ts attaches it. */
export const EMAIL_LOGO = "brand-logo";
const LOGO_HEIGHT = 28;

/** What heads an email: the uploaded logo with the name as its text, else the name. */
function heading(b: BrandConfig): string {
  const name = escapeHtml(brandName(b));
  if (b.logo && !b.plainEmails) {
    const width = Math.min(260, Math.round((b.logo.w / b.logo.h) * LOGO_HEIGHT));
    return `<img src="cid:${EMAIL_LOGO}" alt="${name}" width="${width}" style="display:block;border:0;width:${width}px;height:auto">`;
  }
  return b.name ? name : `Wonder<span style="color:${EMAIL_COLORS.brand500}">Works</span>`;
}
export const EMAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export interface EmailLink {
  label: string;
  /** Absolute, or a path resolved against `origin`. */
  href: string;
}

export interface EmailLayoutInput {
  /** The site's absolute origin (`siteUrl().origin`); the header and footer links are built from it. */
  origin: string;
  /** The email's own content, already escaped. */
  bodyHtml: string;
  /** The same content as plain text. */
  bodyText: string;
  /** One line: why this person got this email. Plain text. */
  reason: string;
  /** Link to the account's notification settings. Off for emails those settings don't control. */
  settingsLink?: boolean;
  /** Extra footer links the email already has, e.g. its unsubscribe link. */
  links?: EmailLink[];
  /**
   * Sent for a company (career-site applications): its name heads the email in place of the WonderWorks name,
   * and the footer says WonderWorks handles the application for it.
   */
  brand?: { name: string; home: string };
}

/** Wraps an email's content in the brand frame; returns the HTML and its plain-text alternative. */
export function renderEmailLayout(input: EmailLayoutInput): { html: string; text: string } {
  const C = EMAIL_COLORS;
  const product = brandName(currentBrand());
  const abs = (href: string) => new URL(href, input.origin).toString();
  const links: EmailLink[] = [
    ...(input.settingsLink === false ? [] : [{ label: "Notification settings", href: "/app/settings/notifications" }]),
    { label: "Privacy", href: "/privacy" },
    ...(input.links ?? []),
  ].map((l) => ({ label: l.label, href: abs(l.href) }));
  const home = input.brand ? abs(input.brand.home) : abs("/");
  const sender = input.brand ? `${input.brand.name} · applications handled by ${product}` : product;
  const name = input.brand ? escapeHtml(input.brand.name) : heading(currentBrand());
  const header = `<a href="${escapeHtml(home)}" style="text-decoration:none;font-size:20px;font-weight:700;letter-spacing:-0.2px;color:${C.ink}">${name}</a>`;

  const linkHtml = links.map((l) => `<a href="${escapeHtml(l.href)}" style="color:${C.muted};text-decoration:underline">${escapeHtml(l.label)}</a>`).join(` &nbsp;·&nbsp; `);

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(input.brand?.name ?? product)}</title></head>
<body style="margin:0;padding:0;background:${C.surface};font-family:${EMAIL_FONT};color:${C.ink};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.surface}" style="background:${C.surface}"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px">
<tr><td style="padding:0 0 28px">
${header}
</td></tr>
<tr><td style="font-size:15px;line-height:1.6;color:${C.ink}">
${input.bodyHtml}
</td></tr>
<tr><td style="padding:32px 0 0"><div style="border-top:1px solid ${C.line};padding-top:16px;font-size:12px;line-height:1.6;color:${C.muted}">
<div style="margin:0 0 6px">${escapeHtml(branded(input.reason))}</div>
<div>${linkHtml}</div>
${input.brand ? `<div style="margin-top:6px">${escapeHtml(sender)}</div>` : ""}
</div></td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [input.bodyText.trim(), "", "—", sender, branded(input.reason), ...links.map((l) => `${l.label}: ${l.href}`)].join("\n");
  return { html, text };
}
