/** A company's name and website, as an Owner types them. Shared by the form and the server. */
export interface CompanyFields {
  name: string;
  website?: string;
}

/** "wonderhome.com" → "https://wonderhome.com"; a full address stays as is; empty stays empty. */
export function normalizeWebsite(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (!v || /^https?:\/\//i.test(v)) return v;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v) ? `https://${v}` : v;
}

/** What's wrong with the details, or null when they can be saved. */
export function companyProblem(c: CompanyFields): string | null {
  const name = c.name.trim();
  if (name.length < 2 || name.length > 120) return "Give the company a name (2 to 120 characters).";
  const website = normalizeWebsite(c.website);
  if (website && (!/^https?:\/\/\S+\.\S+/i.test(website) || website.length > 300)) return "Add the company's website, like wonderhome.com.";
  return null;
}

/** Personal and throwaway email providers: an address there says nothing about which company someone works for. */
const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "ymail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me", "zoho.com", "zohomail.com", "yandex.com",
  "gmx.com", "gmx.net", "mail.com", "rediffmail.com", "tutanota.com", "fastmail.com", "hey.com", "duck.com",
  "rocketmail.com", "email.com", "usa.com", "inbox.com", "lycos.com", "tuta.com", "tuta.io", "tutamail.com", "mailfence.com", "posteo.de", "mailbox.org", "runbox.com", "web.de", "t-online.de", "freenet.de",
  "orange.fr", "free.fr", "laposte.net", "libero.it", "mail.ru", "bk.ru", "list.ru", "inbox.ru", "ya.ru", "qq.com", "foxmail.com", "163.com", "126.com", "sina.com", "naver.com", "daum.net", "hanmail.net",
  "comcast.net", "verizon.net", "att.net", "sbcglobal.net", "btinternet.com", "indiatimes.com", "sify.com", "passmail.net", "simplelogin.com", "mozmail.com",
  "mailinator.com", "guerrillamail.com", "sharklasers.com", "10minutemail.com", "temp-mail.org", "tempmail.com", "yopmail.com", "maildrop.cc", "getnada.com", "dispostable.com", "trashmail.com", "throwawaymail.com",
  "mailnesia.com", "mintemail.com", "fakeinbox.com", "mohmal.com", "emailondeck.com", "moakt.com", "mail.tm", "mail.gw", "33mail.com", "spamgourmet.com",
]);
/** The same providers under a country's own ending: yahoo.fr, hotmail.co.uk, live.in. */
const FREE_FAMILY = /(^|\.)(yahoo|ymail|hotmail|outlook|live|msn|gmx|yandex|yopmail|mailinator|guerrillamail)\.(com?\.)?[a-z]{2,3}$/;
/** An ending many organisations share (co.in, ac.uk), not one company's own domain. */
const SHARED_SUFFIX = /^(com?|org|net|ac|edu|gov|gob|nic|res|firm|gen|ind|ltd|plc|sch|or|ne|go|web)\.[a-z]{2}$/;
/** Whether a domain can stand for one company: not a mail provider's, nor a subdomain of one, nor a shared ending. */
function companyDomain(d: string): boolean {
  const parts = d.split(".");
  return !FREE_FAMILY.test(d) && !SHARED_SUFFIX.test(d) && !parts.some((_, i) => FREE_MAIL.has(parts.slice(i).join(".")));
}

/** The website's host without "www.", or null when there's no usable website. */
export function websiteDomain(website: string | undefined | null): string | null {
  try {
    const host = new URL(normalizeWebsite(website ?? "")).hostname.toLowerCase();
    return host.includes(".") ? host.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

/**
 * Whether a signed-in email proves the person works at the company: its domain is the website's, or one is
 * a subdomain of the other (jobs.acme.com and acme.com), and it isn't a personal email provider.
 */
export function workEmailMatches(email: string | undefined | null, website: string | undefined | null): boolean {
  const site = websiteDomain(website);
  const domain = (email ?? "").trim().toLowerCase().split("@")[1];
  if (!site || !domain || !companyDomain(domain) || !companyDomain(site)) return false;
  return domain === site || domain.endsWith(`.${site}`) || site.endsWith(`.${domain}`);
}
