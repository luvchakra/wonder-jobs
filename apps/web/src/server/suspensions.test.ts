import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n)! } : undefined), set: (n: string, v: string) => void jar.set(n, v) }) }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined, forgetTenant: () => undefined }));
const pushed = vi.hoisted(() => vi.fn(async () => ({ sent: 1 })));
vi.mock("@/server/push/subscriptions", () => ({ notifyTenant: pushed }));
const audited = vi.hoisted(() => [] as unknown[][]);
vi.mock("@/server/jobslake/core", () => ({ audit: vi.fn(async (...a: unknown[]) => void audited.push(a)) }));
const admin = vi.hoisted(() => vi.fn());
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<typeof import("@/server/jobslake/access")>()), requireAdmin: () => admin() }));
const auth = vi.hoisted(() => ({ on: false, email: null as { email: string } | null }));
vi.mock("@/lib/auth/config", async (real) => ({ ...(await real<typeof import("@/lib/auth/config")>()), authConfigured: () => auth.on }));
vi.mock("@/server/accountEmail", () => ({ accountEmail: async () => auth.email }));

import { NextResponse } from "next/server";
import { requireSession, type Session } from "@/server/auth";
import { requireCandidateOrService } from "@/server/jobslake/access";
import { resetTablesForTests, table } from "@/server/db/table";
import { stateStore } from "@/server/state";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { PRIVACY_NOTICE_VERSION } from "@/content/privacy";
import { recordConsent, resetPrivacyMemory } from "@/server/privacy/records";
import { ACCOUNT_DATA } from "@/server/privacy/accountData";
import { DEFAULT_TIERS } from "@/domain/network/network";
import * as Mod from "@/server/moderation";
import * as N from "@/server/network/network";
import * as S from "@/server/network/social";
import * as market from "@/server/marketplace/store";
import { openListing, openMarketListings } from "@/server/marketplace/listings";
import * as cofounders from "@/server/cofounders/store";
import { openProfile, openProfiles } from "@/server/cofounders/profiles";
import { openTeams } from "@/server/cofounders/teams";
import { viewPortfolio } from "@/server/portfolio/portfolio";
import { nudge } from "@/server/notifications/deliver";
import { memberQueue, suspendReported } from "@/server/memberReports";
import { __resetSuspensionCache, allSuspensions, eraseSuspension, lift, purgeFormerSuspensions, sameInbox, suspend, suspendedIds, suspensionOf, suspensions } from "./suspensions";
import { GET, POST } from "@/app/api/jobs-lake/admin/moderation/route";
import { GET as readConsent } from "@/app/api/privacy/consent/route";
import { GET as exportData } from "@/app/api/privacy/export/route";

const person = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com` });
const asha = person("u-asha-001");
const kunal = person("u-kunal-01");
const ADMIN = "admin@example.com";
const join = async (s: Session, name: string) =>
  (await N.saveMyProfile(s, { name, headline: "IAM lead", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: true })).publicId;
const post = (body: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));
const statusOf = async (s: Session, opts?: { beforeNotice: true }) => {
  jar.set("wj_uid", s.tenantId);
  const r = await requireSession(opts);
  return r instanceof NextResponse ? r.status : 200;
};
const agree = (s: Session) => recordConsent(s.tenantId, { purpose: "privacy_notice", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
const stop = (s: Session) => suspend(s.tenantId, { name: "Asha Rao", reason: "Asked members for money", by: ADMIN });

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetTablesForTests();
  resetPrivacyMemory();
  await stateStore.remove(PLATFORM_TENANT, "wj.moderation");
  await stateStore.remove(PLATFORM_TENANT, "wj.suspensions");
  Mod.__resetModerationCache();
  __resetSuspensionCache();
  audited.length = 0;
  auth.on = false;
  auth.email = null;
  pushed.mockClear();
  admin.mockResolvedValue({ actor: ADMIN });
  await agree(asha);
  await agree(kunal);
});

describe("a suspended account", () => {
  it("is refused everywhere a member goes, but still sees why and can take its data; nobody else is touched", async () => {
    expect(await statusOf(asha)).toBe(200);
    const { suspension } = await stop(asha);
    expect(await statusOf(asha)).toBe(423);
    expect(((await requireCandidateOrService(new Request("https://x.test"))) as NextResponse).status).toBe(423);
    expect(await statusOf(asha, { beforeNotice: true })).toBe(200);
    const told = await (await readConsent()).json();
    expect(told.suspended).toEqual({ since: suspension.at, reason: "Asked members for money" });
    expect(JSON.stringify(told)).not.toContain(ADMIN);
    const mine = await exportData();
    expect(mine.status).toBe(200);
    expect(JSON.stringify(await mine.json())).toContain("Asked members for money");
    expect(await statusOf(kunal)).toBe(200);
    expect(await (await readConsent()).json()).not.toHaveProperty("suspended");
    await lift(suspension.id);
    expect(await statusOf(asha)).toBe(200);
  });

  it("runs nothing when the list can't be read, and uses the last answer for a short outage", async () => {
    await stop(asha);
    const read = vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(t + 60_000);
    expect((await suspensionOf(asha.tenantId))?.reason).toBeTruthy();
    expect(await suspensionOf(kunal.tenantId)).toBeNull();
    vi.spyOn(Date, "now").mockReturnValue(t + 10 * 60_000);
    await expect(suspensionOf(kunal.tenantId)).rejects.toThrow("down");
    expect(await statusOf(kunal)).toBe(503);
    read.mockRestore();
  });

  it("disappears from the network with its posts, and comes back whole when lifted", async () => {
    const ashaId = await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    await S.publishPost(asha, { text: "Buy my miracle course", audience: "everyone" }, true);
    const seen = async () => ({ feed: (await S.feedFor(kunal)).length, people: (await N.people(kunal, "Asha")).people.length });
    expect(await seen()).toEqual({ feed: 1, people: 1 });
    const { suspension } = await stop(asha);
    expect(await seen()).toEqual({ feed: 0, people: 0 });
    await expect(N.viewMember(kunal, ashaId)).rejects.toMatchObject({ status: 404 });
    expect(await suspendedIds(asha.tenantId)).toEqual(new Set()); // never hidden from itself
    await lift(suspension.id);
    expect(await seen()).toEqual({ feed: 1, people: 1 });
    expect((await N.viewMember(kunal, ashaId)).name).toBe("Asha Rao");
  });

  it("is left out of Buy & Sell, Co-founders and public portfolios, signed in or not", async () => {
    const at = new Date().toISOString();
    await market.listings().insert({ id: "l1", seller_tenant: asha.tenantId, seller_name: "Asha", seller_verified: true, title: "Bike", description: "", area: "Pune", attrs: {}, state: "open", created_at: at, updated_at: at });
    await table<Record<string, unknown>>("cofounder_profiles").insert({ tenant_id: asha.tenantId, public_id: "cfp_asha0001", name: "Asha", headline: "CTO", role: null, skills: [], commitment: null, location: "", idea_state: "open", idea: "", about: "", looking_for: "", equity: "", tiers: {}, open: true, shareable: true, created_at: at, updated_at: at });
    await table<Record<string, unknown>>("cofounder_teams").insert({ id: "cft_1", name: "Team", idea: "x", description: "", stage: "idea", open_roles: [], commitment: null, equity: "", location: "", decision: "any", open: true, shareable: true, closed: false, created_by: asha.tenantId, created_at: at, updated_at: at });
    await cofounders.members().insert({ team_id: "cft_1", tenant_id: asha.tenantId, role: "founder", joined_at: at });
    await table<Record<string, unknown>>("portfolios").insert({ id: "pf_1", tenant_id: asha.tenantId, slug: "asha-rao", open_to: "anyone", indexable: true, published: { name: "Asha Rao", headline: "", sections: [], connect: false }, published_at: at });
    const counts = async () => [
      (await openMarketListings(null)).length,
      (await openMarketListings(kunal.tenantId)).length,
      (await openListing(kunal.tenantId, "l1")) ? 1 : 0,
      (await openProfiles()).length,
      (await openTeams()).length,
      (await cofounders.hiddenFor(kunal.tenantId)).teams.size ? 0 : 1,
      (await viewPortfolio("asha-rao", null)).state === "none" ? 0 : 1,
    ];
    expect(await counts()).toEqual([1, 1, 1, 1, 1, 1, 1]);
    const { suspension } = await stop(asha);
    expect(await counts()).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect((await cofounders.hiddenFor(kunal.tenantId)).people.has((await openProfile("cfp_asha0001"))!.tenant)).toBe(true);
    await lift(suspension.id);
    expect(await counts()).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });

  it("gets no push or email", async () => {
    const n = { category: "application_status", module: "network", title: "x", body: "y", href: "/app" } as never;
    await stop(asha);
    expect(await nudge(asha.tenantId, n)).toEqual({ pushed: 0, emailed: false });
    expect(pushed).not.toHaveBeenCalled();
  });

  it("goes from the list when the account is deleted, and only it", async () => {
    await stop(asha);
    await suspend(kunal.tenantId, { name: "K", reason: "r", by: ADMIN });
    await ACCOUNT_DATA.find((d) => d.key === "suspension")!.erase(asha.tenantId);
    expect(Object.keys(await suspensions(true))).toEqual([kunal.tenantId]);
  });

  it("two admins at once both count", async () => {
    await Promise.all([stop(asha), suspend(kunal.tenantId, { name: "K", reason: "r", by: ADMIN })]);
    expect(Object.keys(await suspensions(true)).sort()).toEqual([asha.tenantId, kunal.tenantId].sort());
  });
});

describe("an account deleted while suspended", () => {
  const erase = async (email?: string) => {
    auth.email = email ? { email } : null;
    const { suspension } = await suspend(asha.tenantId, { name: "Asha Rao", reason: "Asked members for money", by: ADMIN, email: "Asha.Rao@gmail.com" });
    await eraseSuspension(asha.tenantId);
    return suspension;
  };
  const stored = async () => JSON.stringify((await stateStore.get(PLATFORM_TENANT, "wj.suspensions"))?.state);

  it("keeps only a code of the email, which refuses a new account however it is written", async () => {
    await erase("asha@new.example");
    expect(await stored()).not.toMatch(/asha|rao|gmail|money|admin@/i);
    for (const e of ["asharao@gmail.com", "ASHA.RAO+two@googlemail.com", "asha@new.example"]) expect(await suspensionOf("u-new", e)).toMatchObject({ reason: expect.stringContaining("suspended and then deleted") });
    expect(await suspensionOf("u-new", "someone@example.com")).toBeNull();
    expect(await suspensionOf("u-new")).toBeNull();
    const list = await allSuspensions();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "", until: expect.any(String) });
  });

  it("refuses the new account on every member route, and lets it back once lifted", async () => {
    vi.stubEnv("WJ_E2E_LEGACY_EMAIL", "1");
    jar.set("wj_e2e_email", "wj-e2e-asha@example.com");
    const { suspension } = await suspend(asha.tenantId, { name: "A", reason: "r", by: ADMIN, email: "wj-e2e-asha@example.com" });
    await eraseSuspension(asha.tenantId);
    expect(await statusOf(kunal)).toBe(423);
    expect((await (await readConsent()).json()).suspended.reason).toContain("suspended and then deleted");
    await lift(suspension.id);
    expect(await statusOf(kunal)).toBe(200);
    jar.delete("wj_e2e_email");
  });

  it("ends after 12 months, and the daily job drops the code", async () => {
    await erase();
    const t = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(t + 366 * 86_400_000);
    __resetSuspensionCache();
    expect(await suspensionOf("u-new", "asharao@gmail.com")).toBeNull();
    expect(await purgeFormerSuspensions()).toBe(1);
    expect(JSON.parse(await stored())).toEqual({ people: {}, former: {} });
    expect(await purgeFormerSuspensions()).toBe(0);
  });

  it("keeps nothing of an account that wasn't suspended", async () => {
    auth.email = { email: "kunal@example.com" };
    await eraseSuspension(kunal.tenantId);
    expect(await suspensionOf("u-new", "kunal@example.com")).toBeNull();
  });

  it("the admins' list never carries an email's code", async () => {
    await suspend(asha.tenantId, { name: "A", reason: "r", by: ADMIN, email: "a@example.com" });
    expect(JSON.stringify(await (await GET()).json())).not.toMatch(/[0-9a-f]{64}/);
    expect(sameInbox("A.b+c@Example.com")).toBe("a.b@example.com");
  });
});

describe("suspending from a report", () => {
  const reported = async () => {
    const ashaId = await join(asha, "Asha Rao");
    await join(kunal, "Kunal C");
    await N.reportMember(kunal, ashaId, "Asked me for money");
    return (await memberQueue())[0];
  };

  it("needs a reason, marks the report reviewed, lists the person, audits without names, and lifts", async () => {
    const row = await reported();
    expect(row).toMatchObject({ canSuspend: true, suspended: false });
    expect((await post({ action: "suspend", key: row.key, reason: "  " })).status).toBe(400);
    expect((await post({ action: "suspend", key: row.key, reason: "Asked members for money" })).status).toBe(200);
    const data = await (await GET()).json();
    expect(data.members[0]).toMatchObject({ name: "Asha Rao", open: false, suspended: true, canSuspend: false });
    expect(data.members[0].href).toBeUndefined();
    expect(data.suspended).toMatchObject([{ name: "Asha Rao", reason: "Asked members for money", by: ADMIN }]);
    expect(JSON.stringify(data)).not.toMatch(/u-asha|u-kunal|Kunal/);
    expect(audited.at(-1)?.[1]).toBe("member.suspended");
    expect(JSON.stringify(audited)).not.toMatch(/Asha|money|u-/);
    expect((await post({ action: "suspend", key: row.key, reason: "again" })).status).toBe(409);
    expect((await post({ action: "lift", id: data.suspended[0].id })).status).toBe(200);
    expect((await post({ action: "lift", id: data.suspended[0].id })).status).toBe(404);
    expect(await statusOf(asha)).toBe(200);
  });

  it("reaches the writer of a reported post", async () => {
    await reported();
    const { id } = await S.publishPost(asha, { text: "Spam", audience: "everyone" }, true);
    await S.reportUpdate(kunal, id, "Spam");
    const row = (await memberQueue()).find((r) => r.kind === "post")!;
    expect(row).toMatchObject({ name: "Asha Rao", canSuspend: true });
    await suspendReported(ADMIN, row.key, "Spam");
    expect((await memberQueue()).every((r) => r.suspended)).toBe(true);
  });

  it("isn't offered for a conversation or a team: those are several people", async () => {
    const at = new Date().toISOString();
    await table<Record<string, unknown>>("module_reports").insert({ id: "r1", module: "marketplace", reporter_tenant: kunal.tenantId, subject_kind: "thread", subject_id: "t1", subject_tenant: asha.tenantId, reason: "x", created_at: at });
    await cofounders.reports().insert({ id: "r2", reporter_tenant: kunal.tenantId, subject_kind: "team", subject_id: "cft_1", reason: "x", created_at: at });
    for (const row of await memberQueue()) {
      expect(row.canSuspend).toBe(false);
      await expect(suspendReported(ADMIN, row.key, "x")).rejects.toMatchObject({ status: 400 });
    }
  });

  it("never suspends a platform admin, or an account it can't check", async () => {
    const row = await reported();
    auth.on = true;
    await expect(suspendReported(ADMIN, row.key, "x")).rejects.toMatchObject({ status: 409 });
    vi.stubEnv("JOBSLAKE_ADMIN_EMAILS", "Boss@example.com");
    auth.email = { email: "boss@example.com" };
    await expect(suspendReported(ADMIN, row.key, "x")).rejects.toMatchObject({ status: 403 });
    expect(await suspensions(true)).toEqual({});
    auth.email = { email: "asha@example.com" };
    await suspendReported(ADMIN, row.key, "x");
    expect(Object.keys(await suspensions(true))).toEqual([asha.tenantId]);
  });

  it("only a platform admin can suspend or lift", async () => {
    const row = await reported();
    admin.mockResolvedValue(NextResponse.json({}, { status: 403 }));
    expect((await post({ action: "suspend", key: row.key, reason: "x" })).status).toBe(403);
    expect((await post({ action: "lift", id: "sus_1" })).status).toBe(403);
    expect(await suspensions(true)).toEqual({});
  });
});
