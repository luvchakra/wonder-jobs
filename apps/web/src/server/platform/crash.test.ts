import { beforeEach, describe, expect, it, vi } from "vitest";

const mails: { to: string; subject: string; text: string }[] = [];
let mailWorks = true;
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/notify", async (real) => ({
  ...(await real<typeof import("@/server/notify")>()),
  sendMail: async (m: { to: string; subject: string; text: string }) => {
    if (mailWorks) mails.push(m);
    return { sent: mailWorks };
  },
}));
const admin = vi.fn();
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<typeof import("@/server/jobslake/access")>()), requireAdmin: () => admin() }));

import { NextResponse } from "next/server";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

const T = Date.UTC(2026, 11, 24, 10);
const later = (min: number) => new Date(T + min * 60_000);
const crash = { side: "server" as const, where: "/api/portfolio", message: 'relation "wonderjobs.portfolios" does not exist' };
/** Each call is another server: its own memory, the same database. */
async function server() {
  vi.resetModules();
  return import("./crash");
}

beforeEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.stubEnv("WJ_CRASH_ALERTS", "1");
  vi.stubEnv("CONTACT_NOTIFY_EMAILS", "team@example.com");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mails.length = 0;
  mailWorks = true;
  await stateStore.remove(PLATFORM_TENANT, "wj.crashes");
});

describe("crash alerts", () => {
  it("emails the team the first time, then only counts, whichever server sees it", async () => {
    await (await server()).reportCrash(crash, later(0));
    const b = await server();
    await b.reportCrash(crash, later(2));
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "team@example.com", subject: "[WonderWorks] Something broke: /api/portfolio" });
    expect(mails[0].text).toContain("wonderjobs.portfolios");
    expect(await b.recentCrashes()).toEqual([expect.objectContaining({ count: 2, mailedAt: later(0).toISOString() })]);
  });

  it("writes a repeating crash once a minute, and counts the ones in between", async () => {
    const put = vi.spyOn(stateStore, "put");
    const a = await server();
    for (let i = 0; i < 20; i++) await a.reportCrash(crash, new Date(T + i * 1000));
    await a.reportCrash(crash, later(2));
    expect((await a.recentCrashes())[0].count).toBe(21);
    expect(mails).toHaveLength(1);
    put.mockRestore();
  });

  it("an email that couldn't go is tried again, and never shown as sent", async () => {
    mailWorks = false;
    const a = await server();
    await a.reportCrash(crash, later(0));
    expect((await a.recentCrashes())[0].mailedAt).toBeUndefined();
    mailWorks = true;
    await a.reportCrash(crash, later(2));
    expect(mails).toHaveLength(1);
  });

  it("says nothing outside the live site, and nothing about a dropped connection", async () => {
    const a = await server();
    await a.reportCrash({ ...crash, message: "AbortError: This operation was aborted" }, later(0));
    vi.stubEnv("WJ_CRASH_ALERTS", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    await a.reportCrash(crash, later(0));
    expect(mails).toHaveLength(0);
    expect(await a.recentCrashes()).toEqual([]);
  });

  it("still emails, once, when the database is what broke", async () => {
    vi.resetModules();
    const state = await import("@/server/state");
    vi.spyOn(state.stateStore, "get").mockRejectedValue(new Error("down"));
    const a = await import("./crash");
    await a.reportCrash(crash, later(0));
    await a.reportCrash(crash, later(5));
    expect(mails).toHaveLength(1);
  });

  it("a caught failure is reported without anything personal in it", async () => {
    const a = await server();
    a.routeFailed("resume-files upload failed", new Error("Key (email)=(asha@example.com) already exists"));
    await vi.waitFor(async () => expect(await a.recentCrashes()).toHaveLength(1));
    expect(JSON.stringify([await a.recentCrashes(), mails])).not.toContain("asha@");
  });

  it("only a platform admin reads the list", async () => {
    admin.mockResolvedValue(NextResponse.json({}, { status: 403 }));
    const { GET } = await import("@/app/api/jobs-lake/admin/crashes/route");
    expect((await GET()).status).toBe(403);
    admin.mockResolvedValue({ actor: "a@example.com" });
    expect(await (await GET()).json()).toEqual({ crashes: [] });
  });
});
