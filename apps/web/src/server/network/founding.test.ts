import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("../supabase", () => ({ getSupabaseAdmin: vi.fn(() => null), touchTenant: async () => undefined }));
vi.mock("../push/subscriptions", () => ({ notifyTenant: vi.fn(async () => ({ sent: 0 })) }));
let admin: string | null = "admin@wonderapps.biz";
vi.mock("@/server/jobslake/access", async (orig) => {
  const real = await orig<typeof import("@/server/jobslake/access")>();
  return { ...real, requireAdmin: async () => (admin ? { actor: admin, session: {} } : NextResponse.json({ error: { code: "FORBIDDEN", message: "Admins only" } }, { status: 403 })) };
});

import { GET, PUT } from "@/app/api/jobs-lake/admin/founding-members/route";
import { DEFAULT_TIERS } from "@/domain/network/network";
import { cleanFounding, FOUNDING_DEFAULT, foundingAt, isTestEmail, lastFounding } from "@/domain/network/founding";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { jobsLakeStore } from "@/server/jobslake/store";
import { ACCOUNT_DATA } from "@/server/privacy/accountData";
import type { Session } from "../auth";
import { resetTablesForTests } from "../db/table";
import { stateStore } from "../state";
import { getSupabaseAdmin } from "../supabase";
import { changeFounding, forgetFoundingForTests, foundingList, isFounding, myFounding, numberMember } from "./founding";
import { people, saveMyProfile, viewMember } from "./network";

const person = (id: string, email: string | undefined = `${id}@mail.in`): Session => ({ userId: id, tenantId: id, email });
const [asha, vik, meera] = ["u-asha", "u-vik", "u-meera"].map((id) => person(id));
const put = (body: unknown) => PUT(new Request("http://localhost/x", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

beforeEach(async () => {
  admin = "admin@wonderapps.biz";
  vi.mocked(getSupabaseAdmin).mockReturnValue(null);
  resetTablesForTests();
  forgetFoundingForTests();
  await stateStore.remove(PLATFORM_TENANT, "wj.founding");
});

describe("the rule", () => {
  it("is the first 100 members; a member left out gives their place to the next", () => {
    expect(foundingAt(100, FOUNDING_DEFAULT)).toBe(true);
    expect(foundingAt(101, FOUNDING_DEFAULT)).toBe(false);
    const rule = { on: true, limit: 3, leftOut: [2, 4, 9] };
    expect(lastFounding(rule)).toBe(5);
    expect([1, 2, 3, 4, 5, 6].filter((n) => foundingAt(n, rule))).toEqual([1, 3, 5]);
    expect(foundingAt(1, { ...rule, on: false })).toBe(false);
  });
  it("reads anything stored safely", () => {
    expect(cleanFounding(undefined)).toEqual(FOUNDING_DEFAULT);
    expect(cleanFounding({ on: "no", limit: -4, leftOut: [3, 3, "x", 1.5, 1] })).toEqual({ on: true, limit: 100, leftOut: [1, 3] });
  });
  it("knows a test address from a real one", () => {
    for (const e of ["wj-e2e-1@example.com", "a@mail.example.org", "a@site.test"]) expect(isTestEmail(e)).toBe(true);
    for (const e of ["asha@gmail.com", "asha@example.com.in", "test@myexample.com"]) expect(isTestEmail(e)).toBe(false);
  });
});

describe("member numbers", () => {
  it("go in the order members join, once each; a test account or one with no email takes none", async () => {
    expect(await numberMember(asha)).toBe(1);
    expect(await numberMember(person("u-test", "wj-e2e-9@example.com"))).toBeNull();
    expect(await numberMember({ ...person("u-none"), email: undefined })).toBeNull();
    expect(await numberMember(vik)).toBe(2);
    expect(await numberMember(asha)).toBe(1);
  });

  it("asks the database for its own account's number only, and shows no badge when that fails", async () => {
    const rpc = vi.fn(async () => ({ data: 7, error: null as { message: string } | null }));
    const eq = vi.fn();
    const q = { select: () => q, eq: (...a: unknown[]) => (eq(...a), q), limit: async () => ({ data: [], error: null }) };
    vi.mocked(getSupabaseAdmin).mockReturnValue({ rpc, from: () => q } as never);
    expect(await numberMember(asha)).toBe(7);
    expect(eq).toHaveBeenCalledWith("tenant_id", "u-asha");
    expect(rpc).toHaveBeenCalledWith("claim_member_number", { p_tenant: "u-asha" });
    rpc.mockResolvedValue({ data: 0, error: { message: "down" } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await myFounding(asha)).toBe(false);
  });

  it("are in the member's export, and go when the account is deleted, never to someone else", async () => {
    await numberMember(asha);
    await numberMember(vik);
    const entry = ACCOUNT_DATA.find((d) => d.key === "memberNumber")!;
    expect(await entry.export("u-asha")).toMatchObject({ number: 1, foundingMember: true });
    await entry.erase("u-asha");
    expect(await entry.export("u-asha")).toBeNull();
    expect(await numberMember(meera)).toBe(3);
  });
});

describe("the badge", () => {
  it("shows to the member and on their profile, and follows the rule at once", async () => {
    const base = { headline: "", location: "", about: "", skills: ["Okta"], experience: [], education: [], tiers: DEFAULT_TIERS, statuses: [] };
    const id = (await saveMyProfile(asha, { ...base, name: "Asha Rao" })).publicId;
    await saveMyProfile(vik, { ...base, name: "Vik Kumar" });
    expect((await viewMember(vik, id)).founding).toBeUndefined();
    expect(await myFounding(asha)).toBe(true);
    expect((await viewMember(vik, id)).founding).toBe(true);
    // Lists stay without it, and the number itself never leaves.
    expect(JSON.stringify(await people(vik, "asha"))).not.toContain("founding");
    await changeFounding({ on: false }, "admin@wonderapps.biz");
    expect(await isFounding("u-asha")).toBe(false);
    expect((await viewMember(vik, id)).founding).toBeUndefined();
  });
});

describe("Admin → Founding members", () => {
  it("changes how many, leaves someone out and puts them back; audited", async () => {
    for (const s of [asha, vik, meera]) await numberMember(s);
    expect((await put({ limit: 2 })).status).toBe(200);
    expect((await foundingList()).people.map((p) => p.state)).toEqual(["founding", "founding", "after"]);
    await put({ leaveOut: 1 });
    expect((await foundingList()).people.map((p) => p.state)).toEqual(["left_out", "founding", "founding"]);
    await put({ putBack: 1 });
    expect(await (await GET()).json()).toMatchObject({ rule: { on: true, limit: 2, leftOut: [] }, count: 2 });
    expect((await jobsLakeStore().listAudit(3)).map((e) => [e.action, e.actor])).toEqual(Array(3).fill(["founding.rule", "admin@wonderapps.biz"]));
  });

  it("is for platform admins only, and refuses anything else", async () => {
    for (const bad of [{}, { limit: 0 }, { limit: 1.5 }, { on: "yes" }, { leaveOut: 1, limit: 5 }]) expect((await put(bad)).status).toBe(400);
    admin = null;
    expect((await GET()).status).toBe(403);
    expect((await put({ on: false })).status).toBe(403);
    expect((await foundingList()).rule).toEqual(FOUNDING_DEFAULT);
  });
});
