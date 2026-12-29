import { VISITOR_SEARCH_DAYS } from "@/domain/growth/visitorFind";

/**
 * Privacy facts shared by the privacy notice (/privacy), the in-app "Your data" card and the server
 * (consent records, retention purge). One source, so what the notice says is what the code does.
 */

/**
 * Bump when the privacy notice changes materially. Members agree once, when they first sign in (owner, 2026-12-26:
 * "reduce the number of acceptance prompts"): a new version is told to them in a small card (`PRIVACY_NOTICE_CHANGE`)
 * that doesn't stop them.
 */
export const PRIVACY_NOTICE_VERSION = "2026-12-29.2";

/** What the version above changed, in one line, for members who agreed to an earlier one. Rewrite it with every bump. */
export const PRIVACY_NOTICE_CHANGE = "What you send in Feedback / complaints is now shared, without your name or email, with WonderApps, which runs WonderWorks. Our team can now see a private list of members: name, email, company, account details and counts of what you use, never what you write. When someone creates an account, we now save what kind of place they came from, such as a search engine or one of our links; nothing is saved for accounts that already exist. Also this month: everyone is now on the Network. Unless you've chosen otherwise, other members can find you and see your name, photo, headline, city and skills. You can hide parts or leave under Network, My profile.";

/**
 * The oldest version whose acceptance still counts. Raise it, to the new version, only when a change needs everyone's
 * agreement again (a new purpose the law asks consent for): that stops every member until they agree.
 */
export const PRIVACY_NOTICE_ACCEPTED_FROM = "2026-10-02";

/** The first version saying every member is on the Network: nobody is findable there before they were told. */
export const NETWORK_NOTICE_VERSION = "2026-12-26";

/** The candidate types this exact phrase to delete their account; a stray click or a forged request can't. */
export const ERASE_PHRASE = "DELETE MY ACCOUNT";

/**
 * Minimum age to use WonderWorks: 16, so students can look for part-time work, internships and scholarships (owner,
 * 2026-12-03). Under ADULT_AGE (DPDP Act s.9's children) they confirm a parent or guardian agrees. The owner
 * decided this confirmation is enough and needs no legal review (2026-12-03).
 */
export const MINIMUM_AGE = 16;
export const ADULT_AGE = 18;

export interface RetentionRule {
  data: string;
  period: string;
  /** Days, when enforced automatically by the daily job. */
  days?: number;
  basis: string;
}

/** How long the email of an account deleted while suspended stays refused (owner's decision, WJ-1491). */
export const SUSPENDED_EMAIL_DAYS = 365;

export const RETENTION: RetentionRule[] = [
  { data: "Network profile", period: "Until you leave the network or delete your account", basis: "Legitimate interest — letting members find and connect with each other" },
  { data: "Account, Career Profile, jobs, applications, run history, settings", period: "Until you delete your account", basis: "Contract — providing the service you asked for" },
  { data: "What kind of place you came from when you created your account, the name of our link if you used one, and the first page you opened. Our team sees totals, never who", period: "Until you delete your account", basis: "Legitimate interest — seeing which of our posts and pages help people find us" },
  { data: "Skill Up activity (lessons you open and finish, time spent, test results, courses you share and shared links you open). Our team sees totals, never who", period: "Until you delete your account; daily activity older than a year goes as you use Skill Up", basis: "Legitimate interest — improving the courses" },
  { data: "Résumé files you upload (PDF or Word, encrypted)", period: "Until you delete the file or your account", basis: "Contract — attaching your own résumé when you apply" },
  { data: "Encrypted AI provider keys", period: "Until you remove the key or delete your account", basis: "Contract" },
  { data: "Action audit (what Wonder did on your behalf, and when)", period: "Until you delete your account; rows can't be edited", basis: "Legitimate interest — accountability and security" },
  { data: "Searches made without an account: the words and places, and how many times they were searched that day, never who searched. For Therapists, only that a search was made", period: "180 days, then deleted automatically", days: VISITOR_SEARCH_DAYS, basis: "Legitimate interest — seeing what people look for, and keeping the free service running" },
  { data: "Contact-form messages and feedback you send", period: "24 months, then deleted automatically", days: 730, basis: "Legitimate interest — answering you and improving the app" },
  { data: "If your account is deleted while suspended for breaking our rules: a one-way code of its email (not the email itself), so it can't be used to sign up again", period: "12 months after deletion, then deleted automatically", days: SUSPENDED_EMAIL_DAYS, basis: "Legitimate interest — keeping members safe from people suspended for misuse" },
  { data: "Notice acknowledgements and consents", period: "Until you delete your account", basis: "Legal obligation — proof of notice and consent" },
  { data: "Billing ledger (payment events: amounts, currency, dates, provider reference ids and your account id — no card or bank details, no profile data)", period: "At least 8 years (the legal minimum), including after account deletion; it isn't deleted automatically after that yet", basis: "Legal obligation — tax and accounting records (Companies Act 2013 s.128, CGST Act s.36)" },
  { data: "Record that an export or erasure was requested (a one-way hash, not your id)", period: "At least 8 years; not yet deleted automatically", basis: "Legal obligation — demonstrating compliance" },
];

export const CONTACT_MESSAGE_RETENTION_DAYS = RETENTION.find((r) => r.data.startsWith("Contact-form"))!.days!;

/** Who the candidate can complain to. From the environment; never invented. */
export function grievanceContact(env: Record<string, string | undefined> = { name: process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER_NAME, email: process.env.NEXT_PUBLIC_PRIVACY_EMAIL }): { name?: string; email?: string } {
  return { name: env.name?.trim() || undefined, email: env.email?.trim() || undefined };
}

/** Everyone who processes personal data for WonderWorks, and what for. Shown on /privacy by type of service, not by name (owner, 2026-12-23). */
export const SUB_PROCESSORS: { name: string; purpose: string; data: string }[] = [
  { name: "Database and sign-in provider", purpose: "Authentication and database", data: "Account, everything you store in the app, including résumé files you upload (encrypted before they reach it)" },
  { name: "Hosting provider", purpose: "Hosting (Mumbai region)", data: "Requests in transit, short-lived server logs" },
  { name: "AI provider", purpose: "AI drafting — only the provider you chose, or the one behind WonderWorks AI", data: "The Career Profile details and job posting a draft needs, only when you run that feature; the questions on a form the browser helper is filling that our own rules don't recognise, never your answers; the text of a résumé, only when you ask it to read one; a question you ask in Ask Wonder" },
  { name: "Payment provider (India)", purpose: "Payments in India (when you subscribe)", data: "Payment details you enter on the provider's page; your account id as a reference" },
  { name: "Payment provider (international)", purpose: "International payments (when you subscribe)", data: "Payment details you enter on the provider's page; your email and account id as a reference" },
  { name: "Email provider", purpose: "Our email (wonderapps.biz): forwarding contact-form messages and feedback to our team", data: "Name, email and message you send us" },
  { name: "WonderApps, which runs WonderWorks", purpose: "Dealing with what you send in Feedback / complaints, sometimes with the help of an AI tool", data: "Your message, its kind and when you sent it, without your name or email address. Stored in India and removed after 12 months, or sooner if you delete your account" },
  { name: "Your browser's push service (Google, Apple, Mozilla)", purpose: "Delivering notifications you turned on", data: "An encrypted notification; no profile data" },
  { name: "Job sources (Greenhouse, Lever, Ashby, Adzuna and others)", purpose: "Finding postings", data: "Search terms only — never your identity" },
];
