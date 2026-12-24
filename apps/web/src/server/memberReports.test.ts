import { beforeEach, describe, expect, it, vi } from "vitest";

const mails = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/push/subscriptions", () => ({ notifyTenant: vi.fn(async () => ({ sent: 0 })) }));
vi.mock("@/server/notifications/deliver", () => ({ deliver: vi.fn(async () => ({ pushed: 0, emailed: false })) }));
vi.mock("@/server/notify", async (real) => ({
  ...(await real<typeof import("@/server/notify")>()),
  sendMail: async (m: { to: string; subject: string; text: string }) => (mails.push(m), { sent: true }),
}));
const audited = vi.hoisted(() => [] as unknown[][]);
vi.mock("@/server/jobslake/core", () => ({ audit: vi.fn(async (...a: unknown[]) => void audited.push(a)) }));
const admin = vi.hoisted(() => vi.fn());
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<typeof import("@/server/jobslake/access")>()), requireAdmin: () => admin() }));

import { NextResponse } from "next/server";
import type { Session } from "@/server/auth";
import { resetTablesForTests } from "@/server/db/table";
import { stateStore } from "@/server/state";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { DEFAULT_TIERS } from "@/domain/network/network";
import * as Mod from "@/server/moderation";
import * as N from "@/server/network/network";
import * as S from "@/server/network/social";
import * as E from "@/server/network/engage";
import * as C from "@/server/network/communities";
import { fileReport } from "@/server/modules/safety";
import * as cofounders from "@/server/cofounders/store";
import * as market from "@/server/marketplace/store";
import { reportListing as reportMarketListing } from "@/server/marketplace/safety";
import { MAILS_A_DAY, alertTeam, decideMember, memberQueue } from "./memberReports";
import { GET, POST } from "@/app/api/jobs-lake/admin/moderation/route";

const person = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com` });
const asha = person("u-asha");
const kunal = person("u-kunal");
const rahul = person("u-rahul");
const join = async (s: Session, name: string) =>
  (await N.saveMyProfile(s, { name, headline: "IAM lead", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: true })).publicId;
const tick = () => new Promise((r) => setTimeout(r, 3));
const feedText = async (s: Session) => (await S.feedFor(s)).map((u) => u.text);

beforeEach(async () => {
  vi.unstubAllEnvs();
  resetTablesForTests();
  await stateStore.put(PLATFORM_TENANT, "wj.moderation", null);
  Mod.__resetModerationCache();
  mails.length = audited.length = 0;
  admin.mockResolvedValue({ actor: "admin@example.com" });
});

describe("reports about people, posts and messages", () => {
  it("reach the queue with what was reported, who wrote it and why; never who reported", async () => {
    const ashaId = await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    const { id } = await S.publishPost(asha, { text: "Buy my miracle course", audience: "everyone" }, true);
    await N.reportMember(kunal, ashaId, "Pretends to be a recruiter");
    await S.reportUpdate(kunal, id, "Spam");
    const rows = await memberQueue();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.kind === "person")).toMatchObject({ name: "Asha Rao", reasons: ["Pretends to be a recruiter"], open: true, canHide: false, href: `/app/network/${ashaId}` });
    expect(rows.find((r) => r.kind === "post")).toMatchObject({ name: "Asha Rao", text: "Buy my miracle course", reports: 1, canHide: true, hidden: false });
    expect(JSON.stringify(rows)).not.toMatch(/u-kunal|Kunal|u-asha/);
  });

  it("only a platform admin reads or decides", async () => {
    admin.mockResolvedValue(NextResponse.json({}, { status: 403 }));
    expect((await GET()).status).toBe(403);
    expect((await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ action: "member", key: "k", decision: "reviewed" }) }))).status).toBe(403);
    admin.mockResolvedValue({ actor: "admin@example.com" });
    expect(await (await GET()).json()).toMatchObject({ members: [], rows: [] });
    expect((await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ action: "member", key: "k", decision: "reviewed" }) }))).status).toBe(404);
  });

  it("reviewed leaves the waiting list, and a later report brings it back", async () => {
    const ashaId = await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    await join(rahul, "Rahul S");
    await N.reportMember(kunal, ashaId, "Rude to me");
    const [{ key }] = await memberQueue();
    await tick();
    await decideMember("admin@example.com", key, "reviewed");
    expect((await memberQueue())[0]).toMatchObject({ open: false, by: "admin@example.com" });
    expect(audited).toEqual([["admin@example.com", "member_report.reviewed", undefined, { module: "network", kind: "person", id: ashaId }]]);
    await expect(decideMember("admin@example.com", key, "hide")).rejects.toMatchObject({ status: 400 });
    await tick();
    await N.reportMember(rahul, ashaId, "Asked me for money");
    expect((await memberQueue())[0]).toMatchObject({ open: true, reports: 2 });
  });

  it("an admin hides a post from everyone but its author, and shows one that reports had hidden", async () => {
    await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    await join(rahul, "Rahul S");
    const { id } = await S.publishPost(asha, { text: "Miracle course", audience: "everyone" }, true);
    await S.reportUpdate(kunal, id, "Spam");
    const key = `network:message:${id}`;
    expect(await feedText(rahul)).toContain("Miracle course");
    await decideMember("a", key, "hide");
    expect(await feedText(rahul)).not.toContain("Miracle course");
    await expect(E.commentsOn(rahul, id)).rejects.toMatchObject({ status: 404 });
    expect(await feedText(asha)).toContain("Miracle course");
    await decideMember("a", key, "show");
    expect(await feedText(rahul)).toContain("Miracle course");
    for (const r of ["u-1", "u-2", "u-3"]) await fileReport(N.NETWORK, r, { kind: "message", id, tenant: asha.tenantId }, "Spam");
    expect(await feedText(rahul)).toContain("Miracle course"); // an admin decided to show it
    expect(await feedText(kunal)).not.toContain("Miracle course"); // who reported it still doesn't see it
  });

  it("hides one comment, not the post", async () => {
    await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    await join(rahul, "Rahul S");
    const { id } = await S.publishPost(asha, { text: "Hello", audience: "everyone" }, true);
    const c = await E.addComment(kunal, id, "Nasty words", true);
    await E.reportComment(asha, c.id, "Abusive");
    expect((await memberQueue())[0]).toMatchObject({ kind: "comment", name: "Kunal C", text: "Nasty words" });
    await decideMember("a", `network:message:${c.id}`, "hide");
    expect(await E.commentsOn(rahul, id)).toEqual([]);
    expect(await E.commentsOn(kunal, id)).toHaveLength(1);
  });

  it("a reported discussion is removed and put back in its community, named as WonderWorks in the mod log", async () => {
    await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    const c = await C.createCommunity(asha, { name: "Identity people", visibility: "public" }, true);
    await C.joinCommunity(kunal, c.id);
    const d = await C.startDiscussion(asha, c.id, { title: "Get rich", body: "Send money" }, true);
    await C.reportPost(kunal, d.id, "Scam");
    const key = `network:message:${d.id}`;
    expect((await memberQueue())[0]).toMatchObject({ key, kind: "discussion", text: "Get rich\nSend money", hidden: false });
    await decideMember("a", key, "hide");
    expect(await C.listDiscussions(kunal, c.id)).toEqual([]);
    expect((await memberQueue())[0]).toMatchObject({ hidden: true, open: false });
    expect((await C.modLog(asha, c.id))[0]).toMatchObject({ by: null, team: true, automod: false });
    await decideMember("a", key, "show");
    expect(await C.listDiscussions(kunal, c.id)).toHaveLength(1);
  });

  it("co-founder and Buy, Sell & Rent reports are there too; a reported conversation's messages aren't read out", async () => {
    const at = new Date().toISOString();
    await cofounders.msgs().insert({ id: "m1", connection_id: "c1", sender_tenant: "u-asha", body: "Pay me first", created_at: at });
    await cofounders.reports().insert({ id: "r1", reporter_tenant: "u-kunal", subject_kind: "message", subject_id: "m1", reason: "Asks for money", created_at: at });
    await market.threads().insert({ id: "t1", listing_id: "l1", buyer_tenant: "u-b", seller_tenant: "u-s", buyer_name: "Bo", status: "messaged", offers: [], done_marks: [], shared: [], end_reason: null, created_at: at, updated_at: at });
    await market.listings().insert({ id: "l1", seller_tenant: "u-s", seller_name: "Sana", seller_verified: false, title: "Study table", description: "", area: "", attrs: {}, state: "open", created_at: at, updated_at: at });
    await market.messages().insert({ id: "mm1", thread_id: "t1", sender_tenant: "u-s", body: "a private line", risky: false, created_at: at });
    await fileReport("marketplace", "u-b", { kind: "thread", id: "t1", tenant: "u-s" }, "Pushy");
    const rows = await memberQueue();
    expect(rows.find((r) => r.module === "cofounders")).toMatchObject({ kind: "message", text: "Pay me first", canHide: false });
    expect(rows.find((r) => r.module === "marketplace")).toMatchObject({ kind: "conversation", name: "Bo and Sana", text: "About: Study table" });
    expect(JSON.stringify(rows)).not.toContain("a private line");
    // The one message someone reported is shown, with its writer.
    await fileReport("marketplace", "u-b", { kind: "message", id: "mm1", tenant: "u-s" }, "Rude");
    expect((await memberQueue()).find((r) => r.text === "a private line")).toMatchObject({ kind: "message", name: "Sana" });
  });

  it("a Buy, Sell & Rent listing hidden by reports can be shown again, and stays shown", async () => {
    const at = new Date().toISOString();
    await market.listings().insert({ id: "l1", seller_tenant: "u-s", seller_name: "Sana", seller_verified: false, title: "Study table", description: "", area: "", attrs: {}, state: "open", created_at: at, updated_at: at });
    for (const r of ["u-1", "u-2", "u-3"]) await reportMarketListing(person(r), "l1", "Looks like a scam");
    expect((await market.listings().one({ id: "l1" }))!.state).toBe("hidden");
    const { rows } = await Mod.moderationQueue();
    expect(rows[0]).toMatchObject({ listingId: "mk_l1", reports: 3, posted: true });
    await Mod.setListingAction("a", "marketplace", "mk_l1", "restored", "");
    expect((await market.listings().one({ id: "l1" }))!.state).toBe("open");
    expect(await reportMarketListing(person("u-4"), "l1", "Looks like a scam")).toEqual({ hidden: false });
  });
});

describe("telling the team", () => {
  const settled = () => vi.waitFor(() => expect(mails.length).toBeGreaterThan(0));

  it("emails the first report of a subject, without names, words or reasons; again only after a review", async () => {
    vi.stubEnv("WJ_CRASH_ALERTS", "1");
    vi.stubEnv("CONTACT_NOTIFY_EMAILS", "team@example.com");
    const ashaId = await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    await join(rahul, "Rahul S");
    await N.reportMember(kunal, ashaId, "Rude to me");
    await settled();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "team@example.com", subject: "[WonderWorks] A person was reported" });
    expect(mails[0].text).toContain("/platform/jobs-lake/moderation");
    expect(JSON.stringify(mails)).not.toMatch(/Asha|Kunal|Rude|u-/);
    const late = (ms: number) => new Date(Date.now() + ms).toISOString();
    expect(await alertTeam({ module: "network", kind: "person", id: ashaId, at: late(5) })).toBe(false);
    await tick();
    await decideMember("a", `network:person:${ashaId}`, "reviewed");
    expect(await alertTeam({ module: "network", kind: "person", id: ashaId, at: late(5) })).toBe(true);
  });

  it("a co-founder report is emailed too, and only the live site sends", async () => {
    vi.stubEnv("CONTACT_NOTIFY_EMAILS", "team@example.com");
    const { report } = await import("@/server/cofounders/connections");
    await cofounders.teams().insert({ id: "t1", name: "Team" } as cofounders.TeamRow);
    await report(kunal, "team", "t1", "Not a real team");
    await tick();
    expect(mails).toEqual([]);
    vi.stubEnv("WJ_CRASH_ALERTS", "1");
    await cofounders.teams().insert({ id: "t2", name: "Team 2" } as cofounders.TeamRow);
    await report(kunal, "team", "t2", "Not a real team");
    await settled();
    expect(mails[0].subject).toBe("[WonderWorks] A team was reported");
  });

  it("stops after a day's worth, so reporting can't flood the inbox", async () => {
    vi.stubEnv("CONTACT_NOTIFY_EMAILS", "team@example.com");
    for (let i = 0; i <= MAILS_A_DAY; i++) await fileReport("network", "u-1", { kind: "person", id: `p${i}` }, "x");
    expect(await alertTeam({ module: "network", kind: "person", id: "p0", at: new Date().toISOString() })).toBe(false);
    expect(await memberQueue()).toHaveLength(MAILS_A_DAY + 1);
  });
});
