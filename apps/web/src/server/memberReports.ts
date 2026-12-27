/**
 * Reports about people, posts and messages, for Admin → Moderation (2026-12-24: the app says "Our team reviews reports",
 * and nothing showed them). Reports about listings are server/moderation.ts.
 *
 * - The queue reads `module_reports` (Network, communities, course reviews, comments on portfolios, Buy & Sell) and `cofounder_reports`, only behind
 *   `requireAdmin` (the route checks). It shows what was reported, who wrote it and the reasons given; never who reported.
 * - Of private messages it shows only the reported one. A reported conversation is named, and its messages aren't read.
 * - An admin marks a report reviewed, or hides a post, comment, discussion or reply (and shows it again). A decision is
 *   kept in Moderation's document by the subject's id; a report filed after it opens the subject again.
 * - An admin can suspend the person behind a report, with a reason they are told, and lift it (server/suspensions.ts).
 *   Not a team or a conversation: those are several people. Never a platform admin.
 * - The first report of a subject is emailed to the team, without the words, the people or the reasons.
 */
import { after } from "next/server";
import { HiringError } from "@/server/hiring";
import { table } from "@/server/db/table";
import { reports } from "@/server/modules/safety";
import { memberDecisions, saveMemberDecisions, type MemberDecision } from "@/server/moderation";
import { NETWORK, comments, profiles, updates } from "@/server/network/network";
import { HIDE_AT } from "@/server/network/social";
import { platformReview, replies, threads } from "@/server/network/communities";
import * as cofounders from "@/server/cofounders/store";
import * as market from "@/server/marketplace/store";
import { MARKETPLACE } from "@/modules/marketplace/domain";
import { PORTFOLIO, remarks } from "@/server/portfolio/portfolio";
import { SKILL_UP, reviewsById } from "@/server/skillup/reviews";
import { crashAlertsOn } from "@/server/platform/crash";
import { authConfigured } from "@/lib/auth/config";
import { MAX_REASON, allSuspensions, lift, suspend, suspensions, type Suspension } from "@/server/suspensions";

const COFOUNDERS = "cofounders";
/** What the queue reads at most from each table, newest first. */
const LIMIT = 2000;
/** Report emails sent in a day at most, so nobody can flood the team's inbox by reporting. The queue still has them all. */
export const MAILS_A_DAY = 20;
const DAY = 86_400_000;

export type MemberSubject = "person" | "team" | "post" | "comment" | "discussion" | "reply" | "review" | "message" | "conversation";
export interface MemberReportRow {
  key: string;
  module: string;
  kind: MemberSubject;
  /** The person or team reported, or who wrote it. */
  name?: string;
  /** The reported words (a profile's headline, a post, one message). */
  text?: string;
  /** Its page, where it has one an admin can open. */
  href?: string;
  /** It has been deleted since. */
  gone: boolean;
  /** How many different people reported it, and what they said. */
  reports: number;
  reasons: string[];
  lastReportAt: string;
  /** Waiting for an admin: never reviewed, or reported again since. */
  open: boolean;
  /** It can be hidden and shown again; whether it is hidden now. */
  canHide: boolean;
  hidden: boolean;
  /** The person behind it can be suspended; whether they are now. */
  canSuspend: boolean;
  suspended: boolean;
  by?: string;
  at?: string;
}

type Raw = { module: string; kind: string; id: string; reporter: string; reason: string; at: string; /** The account reported, where the report kept it. */ about?: string };

const keyOf = (r: Pick<Raw, "module" | "kind" | "id">) => `${r.module}:${r.kind}:${r.id}`;

async function rawReports(): Promise<{ raw: Raw[]; all: boolean }> {
  const newest = { order: "created_at", desc: true, limit: LIMIT } as const;
  const [people, talks, words, founders] = await Promise.all([
    reports().find({ subject_kind: "person" }, newest),
    reports().find({ subject_kind: "thread" }, newest),
    reports().find({ subject_kind: "message" }, newest),
    cofounders.reports().all(newest),
  ]);
  return {
    raw: [
      ...[...people, ...talks, ...words].map((r) => ({ module: r.module, kind: r.subject_kind, id: r.subject_id, reporter: r.reporter_tenant, reason: r.reason, at: r.created_at, ...(r.subject_tenant ? { about: r.subject_tenant } : {}) })),
      ...founders.map((r) => ({ module: COFOUNDERS, kind: r.subject_kind, id: r.subject_id, reporter: r.reporter_tenant, reason: r.reason, at: r.created_at })),
    ],
    all: [people, talks, words, founders].every((x) => x.length < LIMIT),
  };
}

const isOpen = (d: MemberDecision | undefined, lastReportAt: string) => !d || lastReportAt > d.at;
const clip = (s: string) => (s.length > 600 ? `${s.slice(0, 600)}…` : s);

type Found = Pick<MemberReportRow, "kind"> & { /** The one person behind it (server only). */ tenant?: string } & Partial<Pick<MemberReportRow, "name" | "text" | "href" | "canHide" | "hidden">>;

/** Reads rows by id, `within` where given; none asked, none read. */
async function byId<T extends Record<string, unknown>>(t: ReturnType<typeof table<T>>, column: keyof T & string, ids: string[]): Promise<Map<string, T>> {
  const rows = ids.length ? await t.findIn(column, [...new Set(ids)]) : [];
  return new Map(rows.map((r) => [String(r[column]), r]));
}

/** What each reported subject is, in every module that takes reports. A subject that isn't there any more is absent. */
async function subjects(raw: Raw[]): Promise<Map<string, Found>> {
  const ids = (module: string, kind: string, prefix = "") => raw.filter((r) => r.module === module && r.kind === kind && r.id.startsWith(prefix)).map((r) => r.id);
  const [rated, people, posts, said, talks, answers, cPeople, cTeams, cMsgs, mMsgs, mThreads, onPages] = await Promise.all([
    reviewsById(ids(SKILL_UP, "message")),
    byId(profiles(), "public_id", ids(NETWORK, "person")),
    byId(updates(), "id", ids(NETWORK, "message", "nu_")),
    byId(comments(), "id", ids(NETWORK, "message", "nk_")),
    byId(threads(), "id", ids(NETWORK, "message", "dt_")),
    byId(replies(), "id", ids(NETWORK, "message", "dr_")),
    byId(cofounders.profiles(), "public_id", ids(COFOUNDERS, "person")),
    byId(cofounders.teams(), "id", ids(COFOUNDERS, "team")),
    byId(cofounders.msgs(), "id", ids(COFOUNDERS, "message")),
    byId(market.messages(), "id", ids(MARKETPLACE, "message")),
    byId(market.threads(), "id", ids(MARKETPLACE, "thread")),
    byId(remarks(), "id", ids(PORTFOLIO, "message")),
  ]);
  const inThreads = await byId(market.threads(), "id", [...mMsgs.values()].map((m) => m.thread_id));
  const inTalks = await byId(threads(), "id", [...answers.values()].map((r) => r.thread_id));
  const sold = await byId(market.listings(), "id", [...mThreads.values()].map((t) => t.listing_id));

  const out = new Map<string, Found>();
  const put = (module: string, kind: string, id: string, f: Found) => out.set(keyOf({ module, kind, id }), f);
  for (const [id, r] of rated) put(SKILL_UP, "message", id, { kind: "review", tenant: r.tenant, name: r.name, text: `${r.stars} of 5 stars\n${r.text}`.trim(), href: `/app/skill-up/courses/${r.slug}`, canHide: true });
  for (const [id, p] of people) put(NETWORK, "person", id, { kind: "person", tenant: p.tenant_id, name: p.name, text: p.headline, href: `/app/network/${id}` });
  for (const [id, u] of posts) put(NETWORK, "message", id, { kind: "post", tenant: u.tenant_id, text: u.text, canHide: true });
  for (const [id, c] of said) put(NETWORK, "message", id, { kind: "comment", tenant: c.tenant_id, text: c.body, canHide: true });
  for (const [id, c] of onPages) put(PORTFOLIO, "message", id, { kind: "comment", tenant: c.tenant_id, name: c.name, text: c.body, canHide: true });
  const talkHref = (community: string, thread: string) => `/app/network/communities/${community}/${thread}`;
  for (const [id, t] of talks) put(NETWORK, "message", id, { kind: "discussion", tenant: t.tenant_id, text: [t.title, t.body].filter(Boolean).join("\n"), href: talkHref(t.community_id, id), canHide: true, hidden: (t.state ?? "live") !== "live" });
  for (const [id, r] of answers) {
    if (r.deleted) continue;
    const t = inTalks.get(r.thread_id);
    put(NETWORK, "message", id, { kind: "reply", tenant: r.tenant_id, text: r.body, ...(t ? { href: `${talkHref(t.community_id, t.id)}#${id}` } : {}), canHide: true, hidden: (r.state ?? "live") !== "live" });
  }
  const cHref = (id: string) => `/app/m/cofounders/listing/${encodeURIComponent(id)}`;
  for (const [id, p] of cPeople) put(COFOUNDERS, "person", id, { kind: "person", tenant: p.tenant_id, name: p.name, text: p.headline, href: cHref(id) });
  for (const [id, t] of cTeams) put(COFOUNDERS, "team", id, { kind: "team", name: t.name, text: t.idea, href: cHref(id) });
  const cWriters = await byId(cofounders.profiles(), "tenant_id", [...cMsgs.values()].map((m) => m.sender_tenant));
  for (const [id, m] of cMsgs) put(COFOUNDERS, "message", id, { kind: "message", tenant: m.sender_tenant, name: cWriters.get(m.sender_tenant)?.name, text: m.body });
  const side = (t: market.ThreadRow | undefined, tenant: string) => (!t ? undefined : t.buyer_tenant === tenant ? t.buyer_name : undefined);
  const sellers = await byId(market.listings(), "id", [...inThreads.values()].map((t) => t.listing_id));
  for (const [id, m] of mMsgs) {
    const t = inThreads.get(m.thread_id);
    put(MARKETPLACE, "message", id, { kind: "message", tenant: m.sender_tenant, name: side(t, m.sender_tenant) ?? (t ? sellers.get(t.listing_id)?.seller_name : undefined), text: m.body });
  }
  for (const [id, t] of mThreads) {
    const l = sold.get(t.listing_id);
    put(MARKETPLACE, "thread", id, { kind: "conversation", name: [t.buyer_name, l?.seller_name].filter(Boolean).join(" and "), text: l ? `About: ${l.title}` : undefined });
  }
  // Who wrote each Network post, comment, discussion and reply.
  const writers = await byId(profiles(), "tenant_id", [...out.values()].flatMap((f) => (f.name ? [] : (f.tenant ?? []))));
  for (const f of out.values()) if (f.tenant && !f.name) f.name = writers.get(f.tenant)?.name;
  return out;
}

const RAW_KIND: Record<string, MemberSubject> = { person: "person", team: "team", thread: "conversation", message: "message" };

/** Every reported person, team, post and message, the ones waiting first, then newest first. Platform admins only: the route checks. */
export const memberQueue = async (): Promise<MemberReportRow[]> => (await queue()).rows;

/** The queue, and the account behind each row that has one person behind it; the accounts never leave the server. */
async function queue(): Promise<{ rows: MemberReportRow[]; accounts: Map<string, string> }> {
  const [{ raw }, decisions, stopped] = await Promise.all([rawReports(), memberDecisions(true), suspensions(true)]);
  const accounts = new Map<string, string>();
  const found = await subjects(raw);
  const groups = new Map<string, Raw[]>();
  for (const r of raw) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
  const rows = [...groups].map(([key, list]): MemberReportRow => {
    const f = found.get(key);
    const d = decisions[key];
    const count = new Set(list.map((r) => r.reporter)).size;
    const lastReportAt = list.reduce((a, r) => (r.at > a ? r.at : a), "");
    // Network's posts and comments, and course reviews, hide by decision or by count; a discussion or reply carries its own state.
    // A conversation is two people, and naming the one reported would say who reported: only its messages lead to a person.
    const account = list[0].kind === "thread" || list[0].kind === "team" ? undefined : (f?.tenant ?? list.find((r) => r.about)?.about);
    if (account) accounts.set(key, account);
    const suspended = !!account && Object.hasOwn(stopped, account);
    const byCount = f?.kind === "post" || f?.kind === "comment" || f?.kind === "review";
    return {
      key,
      module: list[0].module,
      kind: f?.kind ?? RAW_KIND[list[0].kind],
      ...(f?.name ? { name: f.name } : {}),
      ...(f?.text ? { text: clip(f.text) } : {}),
      // Their own page opens for nobody while they are suspended.
      ...(f?.href && !suspended ? { href: f.href } : {}),
      gone: !f,
      reports: count,
      reasons: [...new Set(list.map((r) => r.reason.trim()).filter(Boolean))].slice(0, 10),
      lastReportAt,
      open: isOpen(d, lastReportAt),
      canHide: !!f?.canHide,
      hidden: byCount ? d?.shown === false || (d?.shown !== true && count >= HIDE_AT) : !!f?.hidden,
      canSuspend: !!account && !suspended,
      suspended,
      ...(d ? { by: d.by, at: d.at } : {}),
    };
  });
  return { rows: rows.sort((a, b) => Number(b.open) - Number(a.open) || b.lastReportAt.localeCompare(a.lastReportAt)), accounts };
}

export type MemberAction = "reviewed" | "hide" | "show";
export const isMemberAction = (v: unknown): v is MemberAction => v === "reviewed" || v === "hide" || v === "show";

/** An admin's decision on a reported subject, audited without its words or anyone's name. The route checks the admin. */
export async function decideMember(by: string, key: string, action: MemberAction): Promise<void> {
  const row = (await memberQueue()).find((r) => r.key === key);
  if (!row) throw new HiringError("That report isn't there any more.", 404);
  if (action !== "reviewed" && !row.canHide) throw new HiringError("Only a post, comment, discussion, reply or course review can be hidden here.", 400);
  if (action !== "reviewed" && (row.kind === "discussion" || row.kind === "reply")) await platformReview(key.split(":").slice(2).join(":"), action === "hide" ? "remove" : "approve");
  await decided(by, key, action);
  await (await import("@/server/jobslake/core")).audit(by, `member_report.${action}`, undefined, { module: row.module, kind: row.kind, id: key.split(":").slice(2).join(":") });
}

/** Keeps an admin's decision on a subject: it leaves the waiting list until it is reported again. */
async function decided(by: string, key: string, action: MemberAction): Promise<void> {
  const { raw, all } = await rawReports();
  const live = new Set(raw.map(keyOf));
  await saveMemberDecisions((had) => {
    // A decision goes once nothing is reported there any more (the subject's or the reporters' accounts were deleted).
    const kept = Object.fromEntries(Object.entries(had).filter(([k]) => !all || live.has(k)));
    const shown = action === "hide" ? false : action === "show" ? true : had[key]?.shown;
    return { ...kept, [key]: { by, at: new Date().toISOString(), ...(shown === undefined ? {} : { shown }) } };
  });
}

/* ------------------------------------------------------------------------------------------------ suspending a person */

/** Everyone suspended, and deleted accounts whose email is still refused, newest first, for the admins' list. */
export const suspendedPeople = (): Promise<Suspension[]> => allSuspensions();

/** The account's email. A platform admin is never suspended from here; an account whose email can't be read isn't either (it might be one). */
async function mayBeSuspended(tenant: string): Promise<string | undefined> {
  if (!authConfigured()) return undefined;
  const [{ accountEmail }, { isAdminEmail }] = await Promise.all([import("@/server/accountEmail"), import("@/server/jobslake/access")]);
  const who = await accountEmail(tenant);
  if (!who) throw new HiringError("Their account couldn't be checked. It may have been deleted. Try again in a minute.", 409);
  if (isAdminEmail(who.email)) throw new HiringError("This is a platform admin's account. Take them off the admin list first.", 403);
  return who.email;
}

/** Suspend the person behind a reported subject, with the reason they are told; the report counts as reviewed. Audited without names or the reason. */
export async function suspendReported(by: string, key: string, reason: string): Promise<void> {
  const why = reason.trim();
  if (!why) throw new HiringError("Write the reason. The person is told it.", 400);
  if (why.length > MAX_REASON) throw new HiringError(`Keep the reason under ${MAX_REASON} characters.`, 400);
  const { rows, accounts } = await queue();
  const row = rows.find((r) => r.key === key);
  if (!row) throw new HiringError("That report isn't there any more.", 404);
  const tenant = accounts.get(key);
  if (!tenant) throw new HiringError("This report isn't about one person, so there is no one account to suspend.", 400);
  const email = await mayBeSuspended(tenant);
  const { suspension, repeated } = await suspend(tenant, { name: row.name ?? "", reason: why, by, ...(email ? { email } : {}) });
  await decided(by, key, "reviewed");
  if (repeated) throw new HiringError("They are already suspended.", 409);
  await (await import("@/server/jobslake/core")).audit(by, "member.suspended", undefined, { suspension: suspension.id, module: row.module, kind: row.kind, id: key.split(":").slice(2).join(":") });
}

/** Lift a suspension: they can use WonderWorks again, and what was theirs shows again. Audited. */
export async function liftSuspension(by: string, id: string): Promise<void> {
  if (!(await lift(id))) throw new HiringError("That suspension was already lifted.", 404);
  await (await import("@/server/jobslake/core")).audit(by, "member.suspension_lifted", undefined, { suspension: id });
}

/* ---------------------------------------------------------------------------------------------- telling the team */

export interface Filed {
  module: string;
  kind: string;
  id: string;
  /** When this report was filed. */
  at: string;
}

/** A report was filed: tell the team once the answer has gone. Never throws, and only the live site sends. */
export function reportFiled(r: Filed): void {
  if (!crashAlertsOn()) return;
  const tell = () => alertTeam(r).catch((e) => console.error("[reports] couldn't tell the team:", e instanceof Error ? e.message : "unknown"));
  try {
    after(tell);
  } catch {
    void tell(); // outside a request
  }
}

/** Emails the team about a subject's first report, or its first since an admin reviewed it; at most MAILS_A_DAY a day. */
export async function alertTeam(r: Filed, now = Date.now()): Promise<boolean> {
  const mine = r.module === COFOUNDERS && r.kind !== "listing";
  const same = mine
    ? await cofounders.reports().find({ subject_kind: r.kind as cofounders.ReportRow["subject_kind"], subject_id: r.id })
    : await reports().find({ module: r.module, subject_kind: r.kind as "listing", subject_id: r.id });
  const reviewed = (await memberDecisions(true))[keyOf(r)]?.at ?? "";
  if (same.some((x) => x.created_at < r.at && x.created_at > reviewed)) return false;
  const recent = { order: "created_at", desc: true, limit: MAILS_A_DAY + 1 } as const;
  const since = new Date(now - DAY).toISOString();
  const today = [...(await reports().all(recent)), ...(await cofounders.reports().all(recent))].filter((x) => x.created_at > since).length;
  if (today > MAILS_A_DAY) return false;

  const [{ sendMail, parseEmailList }, { platformEnv }, { renderEmailLayout, escapeHtml, EMAIL_COLORS }, { siteUrl }, { moduleById }, { teamRecipients }] = await Promise.all([import("@/server/notify"), import("@/server/jobslake/platformKeys"), import("@/server/email/layout"), import("@/lib/siteUrl"), import("@/modules/registry"), import("@/server/platform/teamEmails")]);
  const env = await platformEnv();
  const team = parseEmailList(env.CONTACT_NOTIFY_EMAILS);
  const { to } = await teamRecipients("member-report", team.length ? team : parseEmailList(env.JOBSLAKE_ADMIN_EMAILS));
  const origin = siteUrl().origin;
  const link = `${origin}/platform/jobs-lake/moderation`;
  const what = r.kind === "listing" ? "listing" : r.module === NETWORK && r.kind === "message" ? "post or comment" : r.module === SKILL_UP ? "course review" : r.module === PORTFOLIO ? "comment" : RAW_KIND[r.kind];
  const where = r.module === NETWORK ? "Network" : r.module === SKILL_UP ? "Skill Up" : r.module === PORTFOLIO ? "a portfolio" : (moduleById(r.module)?.label ?? "WonderWorks");
  const line = `Someone reported a ${what} in ${where}.`;
  const mail = renderEmailLayout({
    origin,
    bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 12px">A report to review</div>
<div style="font-size:14px;margin:0 0 14px">${escapeHtml(line)}</div>
<div style="font-size:14px"><a href="${escapeHtml(link)}" style="color:${EMAIL_COLORS.brand600}">Open Moderation</a></div>`,
    bodyText: `A report to review\n\n${line}\n\nOpen Moderation: ${link}`,
    reason: `You're getting this because this address is set to receive WonderWorks admin reports. At most ${MAILS_A_DAY} of these go out in a day; Moderation always has them all.`,
    settingsLink: false,
  });
  let sent = false;
  for (const one of to) if ((await sendMail({ to: one, subject: `[WonderWorks] A ${what} was reported`, ...mail }, env)).sent) sent = true;
  return sent;
}
