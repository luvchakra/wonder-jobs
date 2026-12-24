/**
 * Crash alerts, the server's half (rules in domain/platform/crash.ts). Every crash of the live site comes through
 * `reportCrash`: a page or route that threw (src/instrumentation.ts), a route that caught its own failure
 * (`routeFailed`), and a browser's report (/api/crash). It is counted under the platform tenant and emailed to the team
 * addresses (Admin → Platform keys), else the platform admins. If the database is what broke, the email still goes.
 *
 * Only the live site reports: not local runs, tests or the test deployment. It never throws, and never slows an answer.
 */
import { after } from "next/server";
import { addCrash, cleanLog, cleanMessage, crashId, isNoise, markMailed, type Crash, type CrashGroup, type CrashLog } from "@/domain/platform/crash";

const KEY = "wj.crashes" as const;
/** One crash is written at most this often by one server; the ones in between are added to the next write. */
const WRITE_EVERY = 60_000;
const DAY = 86_400_000;
const MAX_PENDING = 200;
const pending = new Map<string, { times: number; writtenAt: number; mailedAt: number }>();

export const crashAlertsOn = () => process.env.VERCEL_ENV === "production" || process.env.WJ_CRASH_ALERTS === "1";

/** An error's own words; a thrown object without any is "unknown", never printed whole. */
const words = (e: unknown): string => {
  if (typeof e === "string") return e;
  if (typeof e !== "object" || !e || !("message" in e)) return "unknown";
  return e instanceof Error && e.name && e.name !== "Error" ? `${e.name}: ${e.message}` : String(e.message);
};

async function store() {
  const [{ stateStore }, { PLATFORM_TENANT }] = await Promise.all([import("@/server/state"), import("@/server/billing/plansConfig")]);
  return { get: async () => cleanLog((await stateStore.get(PLATFORM_TENANT, KEY))?.state), put: (log: CrashLog) => stateStore.put(PLATFORM_TENANT, KEY, log) };
}

/** Records one crash, and emails the team when it is new or still going a day later. */
export async function reportCrash(crash: Crash, now = new Date()): Promise<void> {
  if (!crashAlertsOn() || isNoise(crash.message)) return;
  const id = crashId(crash);
  const t = now.getTime();
  const p = pending.get(id) ?? { times: 0, writtenAt: 0, mailedAt: 0 };
  p.times += 1;
  if (!pending.has(id) && pending.size >= MAX_PENDING) pending.clear();
  pending.set(id, p);
  if (t - p.writtenAt < WRITE_EVERY) return;
  p.writtenAt = t;
  const times = p.times;
  p.times = 0;
  try {
    const db = await store();
    const added = addCrash(await db.get(), crash, times, now);
    // Stored before the email goes, so another server meeting the same crash sees it and stays quiet.
    await db.put(added.mail ? markMailed(added.log, added.group, now) : added.log);
    if (added.mail && !(await mailCrash(added.group))) await db.put(added.log);
  } catch (e) {
    console.error("[crash] couldn't record:", e instanceof Error ? e.message : "unknown");
    // The database may be what broke. This server remembers what it emailed, as nothing else can.
    if (t - p.mailedAt < DAY) return;
    const at = now.toISOString();
    if (await mailCrash({ ...crash, id, count: times, first: at, last: at }).catch(() => false)) p.mailedAt = t;
  }
}

/** A route caught its own failure and is about to answer with an error: log it as before, and report it once the answer has gone. */
export function routeFailed(where: string, e: unknown): void {
  console.error(`[${where}]`, words(e).slice(0, 500));
  if (!crashAlertsOn()) return;
  const report = () => reportCrash({ side: "server", where, message: cleanMessage(words(e)) });
  try {
    after(report);
  } catch {
    void report(); // outside a request
  }
}

/** A page or route threw and nothing caught it (src/instrumentation.ts). */
export const requestCrashed = (e: unknown, routePath: string) => reportCrash({ side: "server", where: routePath, message: cleanMessage(words(e)) });

/** What broke lately, newest first (Admin → Health; the route checks who is asking). */
export async function recentCrashes(): Promise<CrashGroup[]> {
  return (await (await store()).get()).groups;
}

export async function mailCrash(g: CrashGroup): Promise<boolean> {
  const [{ sendMail, parseEmailList }, { platformEnv }, { renderEmailLayout, escapeHtml, EMAIL_COLORS }, { siteUrl }] = await Promise.all([import("@/server/notify"), import("@/server/jobslake/platformKeys"), import("@/server/email/layout"), import("@/lib/siteUrl")]);
  const env = await platformEnv();
  const team = parseEmailList(env.CONTACT_NOTIFY_EMAILS);
  const to = team.length ? team : parseEmailList(env.JOBSLAKE_ADMIN_EMAILS);
  const origin = siteUrl().origin;
  const health = `${origin}/platform/jobs-lake/health`;
  const when = `${new Date(g.last).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST`;
  const head = g.first === g.last ? "Something broke" : "Still breaking";
  const facts: [string, string][] = [["Where", g.where], ["What", g.message], ["Side", g.side === "server" ? "Our server" : `A member's browser${g.device ? ` (${g.device})` : ""}`], ["Seen", `At least ${g.count} ${g.count === 1 ? "time" : "times"}, last at ${when}`]];
  const C = EMAIL_COLORS;
  const mail = renderEmailLayout({
    origin,
    preheader: `${g.where}: ${g.message}`,
    bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 12px">${head} on WonderWorks</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px">${facts.map(([k, v]) => `<tr><td width="60" style="padding:3px 12px 3px 0;color:${C.muted};font-size:13px;vertical-align:top">${k}</td><td style="padding:3px 0;font-size:14px;word-break:break-word">${escapeHtml(v)}</td></tr>`).join("")}</table>
<div style="font-size:14px"><a href="${escapeHtml(health)}" style="color:${C.brand600}">See recent crashes</a></div>`,
    bodyText: `${head} on WonderWorks\n\n${facts.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nSee recent crashes: ${health}`,
    reason: "You're getting this because this address is set to receive WonderWorks admin reports. The same crash is emailed at most once a day.",
    settingsLink: false,
  });
  let sent = false;
  for (const one of to) if ((await sendMail({ to: one, subject: `[WonderWorks] ${head}: ${g.where}`.slice(0, 150), ...mail }, env)).sent) sent = true;
  return sent;
}
