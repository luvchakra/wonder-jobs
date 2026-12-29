/**
 * Which emails the app sends to its owner and admins, and who gets each (owner, 2026-12-27: "if I update the email
 * address there, the recipient should change"). The WonderApps portal lists them on its Email page, where the owner
 * changes an address or switches an email off.
 *
 * - `teamRecipients` asks the portal just before each send. Any other answer than a clean list (no key, an error, a
 *   malformed body, nothing within 4 seconds) means the app's own setting is used, so an alert never waits on the
 *   portal being up. Only a well-formed empty list means "switched off".
 * - `listTeamEmails` tells the portal what there is to list, once a release and once a day.
 *
 * Only emails to the owner and admins are here, never a member's. The portal is sent an email's id and nothing else: no
 * subject, name or words of anyone. What it answers is only an address to send to; it never decides who is an admin
 * (server/jobslake/access.ts reads JOBSLAKE_ADMIN_EMAILS alone).
 *
 * The key, PORTAL_EMAIL_KEY, is a secret of the live deployment. The collection runner on GitHub doesn't hold it and
 * asks the site instead (/api/team-emails), with a token derived from the encryption key both already share.
 */
import { loadScheduler } from "@/server/scheduler/store";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { teamEmailsToken } from "@/server/gateway/secrets";
import { platformEnv } from "@/server/jobslake/platformKeys";
import { parseEmailList } from "@/server/notify";
import { stateStore } from "@/server/state";
import { siteUrl } from "@/lib/siteUrl";

type Env = Record<string, string | undefined>;

export const PORTAL_URL = "https://wonderapps.biz/api/app-emails";
export const PORTAL_TIMEOUT_MS = 4_000;
/** The runner's question goes through the site, which gives the portal its own 4 seconds. */
const RELAY_TIMEOUT_MS = 10_000;
const MAX_TO = 20;

type Own = "team" | "admins" | "import" | "ratings";
interface TeamEmail {
  category: "alerts" | "reports" | "messages";
  name: string;
  subject: string;
  about: string;
  often: string;
  /** Where its address is set in the app. */
  own: Own;
}

export const TEAM_EMAILS = {
  "crash-alert": { category: "alerts", name: "Crash alert", subject: "[WonderWorks] Something broke: the page", about: "Something on the live site stopped working.", often: "Each new crash, at most once a day for the same one", own: "team" },
  "ratings-key": { category: "alerts", name: "Company ratings need a key", subject: "WonderWorks: company ratings need a new Explorium API key", about: "Every ratings key has run out and companies are still waiting.", often: "At most once a week", own: "ratings" },
  "ai-limit": { category: "alerts", name: "AI limit reached", subject: "[WonderWorks] An AI feature reached its monthly limit", about: "WonderWorks AI, or one of its features, has spent its limit for the month.", often: "Once a month for each limit", own: "team" },
  "refund-asked": { category: "alerts", name: "Course refund asked for", subject: "[WonderWorks] A course refund was asked for", about: "A buyer asked for their money back and waits for an answer.", often: "Each request", own: "admins" },
  "member-report": { category: "alerts", name: "Report to review", subject: "[WonderWorks] Something was reported", about: "A member reported a person, post, message or listing.", often: "The first report of each, at most 20 a day", own: "team" },
  "import-finished": { category: "reports", name: "Data collection finished", subject: "WonderWorks: The scheduled collection finished, with the new entries in Find", about: "How many new entries a collection or import brought to each part of Find.", often: "Up to every 3 hours, only when something is new", own: "import" },
  "contact-message": { category: "messages", name: "Contact form", subject: "[WonderWorks contact] The topic and the sender", about: "Someone wrote through the contact form.", often: "Each message", own: "team" },
  feedback: { category: "messages", name: "Feedback / complaints", subject: "[WonderWorks contact] The kind and the sender", about: "A member sent feedback or a complaint.", often: "Each message", own: "team" },
  "course-request": { category: "messages", name: "Course request", subject: "[WonderWorks contact] Course request", about: "A member asked for a course in Skill Up.", often: "Each new request", own: "team" },
  "verify-company": { category: "messages", name: "Company to verify", subject: "[WonderWorks] Verify a company", about: "A company asked to be verified.", often: "Each request", own: "team" },
} as const satisfies Record<string, TeamEmail>;

export type TeamEmailId = keyof typeof TEAM_EMAILS;
export const isTeamEmail = (id: unknown): id is TeamEmailId => typeof id === "string" && Object.hasOwn(TEAM_EMAILS, id);

/** Emails that follow an account, listed so the page is complete; the portal can't redirect them and is never asked. */
const FIXED = [
  { id: "account-emails", category: "signin", name: "Account emails", subject: "Confirm your email, sign-in link, reset your password, account deleted", about: "What an account needs to sign in, change its email or close.", often: "Each time one is asked for", fixed: "Goes to the address of the account" },
  { id: "activity-digest", category: "reports", name: "Activity digest", subject: "Your WonderWorks digest", about: "An account's own job search activity.", often: "At most once a day, after activity", fixed: "Goes to the address of the account" },
  { id: "source-loaded", category: "alerts", name: "Source loaded", subject: "WonderWorks: a source has loaded, or didn't load", about: "A data source an admin tested or imported is ready, or failed.", often: "Once for each source waited for", fixed: "Goes to the admin who tested or imported it" },
] as const;

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** The addresses in an answer; null unless it is exactly `{ ok: true, to: [addresses] }`. One bad address spoils it: a guess could drop the right one. */
export function readAnswer(body: unknown): string[] | null {
  const b = body as { ok?: unknown; to?: unknown } | null;
  if (!b || typeof b !== "object" || b.ok !== true || !Array.isArray(b.to) || b.to.length > MAX_TO) return null;
  const to = b.to.map((x) => (typeof x === "string" ? x.trim().toLowerCase() : ""));
  return to.every((x) => x.length <= 200 && EMAIL.test(x)) ? [...new Set(to)] : null;
}

/** One POST. Never follows a redirect, so the key goes nowhere else; the time limit covers the body too. Null for anything but a 200 with JSON. */
async function post(url: string, key: string, body: unknown, ms: number): Promise<unknown> {
  try {
    const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body), redirect: "error", cache: "no-store", signal: AbortSignal.timeout(ms) });
    if (r.status !== 200) throw new Error(`answered ${r.status}`);
    return await r.json();
  } catch (e) {
    console.warn("[team-emails] no usable answer:", e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return null;
  }
}

const portalKey = (env: Env) => env.PORTAL_EMAIL_KEY?.trim() || undefined;

/** The portal's answer for one email, or null when there is none to use. */
export async function askPortal(id: TeamEmailId, env: Env = process.env): Promise<string[] | null> {
  const key = portalKey(env);
  if (key) return readAnswer(await post(PORTAL_URL, key, { send: id }, PORTAL_TIMEOUT_MS));
  // Only the collection runner asks the site: anywhere else without the key, the link is simply off.
  const token = env.WJ_COLLECT_MODE ? teamEmailsToken(env) : undefined;
  return token ? readAnswer(await post(`${siteUrl().origin}/api/team-emails`, token, { send: id }, RELAY_TIMEOUT_MS)) : null;
}

/** Who gets this email now: the portal's addresses, else `own`. Empty when nobody should. */
export async function teamRecipients(id: TeamEmailId, own: string[]): Promise<{ to: string[]; off: boolean }> {
  const to = await askPortal(id).catch(() => null);
  return to ? { to, off: !to.length } : { to: own, off: false };
}

/** The addresses in the app's own settings, as each email's sender reads them. */
async function ownAddresses(): Promise<Record<Own, string[]>> {
  const [env, scheduler] = await Promise.all([platformEnv(), loadScheduler()]);
  const team = parseEmailList(env.CONTACT_NOTIFY_EMAILS);
  const admins = parseEmailList(env.JOBSLAKE_ADMIN_EMAILS);
  const ratings = [scheduler.ratings.notifyEmail];
  // Collections run on GitHub, which has no JOBSLAKE_ADMIN_EMAILS: with no address set, theirs go to the ratings address (importEmail.ts).
  return { team: team.length ? team : admins, admins: admins.length ? admins : team, ratings, import: scheduler.importEmail.to.length ? scheduler.importEmail.to : ratings };
}

const LISTED = "wj.teamemails" as const;
const DAY = 86_400_000;

/** Tells the portal which emails there are, when this release hasn't yet or a day has passed. True when it took the list. Never throws. */
export async function listTeamEmails(now = new Date(), env: Env = process.env): Promise<boolean> {
  const key = portalKey(env);
  if (!key) return false;
  try {
    const release = env.VERCEL_GIT_COMMIT_SHA ?? "";
    const last = (await stateStore.get(PLATFORM_TENANT, LISTED))?.state as { at?: string; release?: string } | undefined;
    if (last?.at && last.release === release && now.getTime() - Date.parse(last.at) < DAY) return false;
    const own = await ownAddresses();
    const emails = [...Object.entries(TEAM_EMAILS).map(([id, { own: from, ...e }]) => ({ id, ...e, to: own[from] })), ...FIXED];
    const r = (await post(PORTAL_URL, key, { emails }, PORTAL_TIMEOUT_MS)) as { ok?: unknown } | null;
    if (r?.ok !== true) return false;
    await stateStore.put(PLATFORM_TENANT, LISTED, { at: now.toISOString(), release });
    return true;
  } catch (e) {
    console.warn("[team-emails] couldn't send the list:", e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return false;
  }
}
