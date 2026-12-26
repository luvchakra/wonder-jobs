import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n)! } : undefined), set: (n: string, v: string) => void jar.set(n, v) }) }));

const db = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => db.client, touchTenant: async () => undefined, forgetTenant: () => undefined }));

import { PRIVACY_NOTICE_ACCEPTED_FROM, PRIVACY_NOTICE_VERSION } from "@/content/privacy";
import { requireSession } from "@/server/auth";
import { requireCandidateOrService } from "@/server/jobslake/access";
import { noticeAccepted, recordConsent, recordPrivacyRequest, resetPrivacyMemory } from "./records";
import { GET as readState, PUT as writeState } from "@/app/api/state/route";
import { GET as readConsent, POST as accept } from "@/app/api/privacy/consent/route";
import { GET as exportData } from "@/app/api/privacy/export/route";

const ME = "u_member_one";
const OTHER = "u_member_two";
const agree = (tenant: string, over: { noticeVersion?: string; granted?: boolean } = {}) => recordConsent(tenant, { purpose: "privacy_notice", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true, ...over });
const status = async () => {
  const s = await requireSession();
  return s instanceof NextResponse ? s.status : 200;
};
const post = (body: unknown) => accept(new Request("https://x.test/api/privacy/consent", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  resetPrivacyMemory();
  db.client = null;
  jar.clear();
  jar.set("wj_uid", ME);
});

describe("the privacy notice, on the server", () => {
  it("refuses a member who hasn't accepted, saying why", async () => {
    const res = (await requireSession()) as NextResponse;
    expect(res.status).toBe(428);
    expect(await res.json()).toMatchObject({ code: "privacy_notice" });
  });

  it("asks once: an earlier acceptance still counts, and the change is told without stopping anyone", async () => {
    expect((await post({ noticeVersion: PRIVACY_NOTICE_VERSION, seen: true })).status).toBe(409);
    expect(await status()).toBe(428);
    await agree(ME, { noticeVersion: PRIVACY_NOTICE_ACCEPTED_FROM });
    expect(await status()).toBe(200);
    expect(await (await readConsent()).json()).toMatchObject({ current: true, told: false });
    expect((await post({ noticeVersion: PRIVACY_NOTICE_VERSION, seen: true })).status).toBe(200);
    expect(await (await readConsent()).json()).toMatchObject({ current: true, told: true });
  });

  it("refuses a version that no longer counts, an acceptance taken back, and another member's acceptance", async () => {
    await agree(ME, { noticeVersion: "2020-01-01" });
    await agree(OTHER);
    expect(await status()).toBe(428);
    await agree(ME);
    expect(await status()).toBe(200);
    await agree(ME, { granted: false });
    expect(await status()).toBe(428);
  });

  it("neither reads nor saves the member's documents until they accept, then does", async () => {
    const put = () => writeState(new Request("https://x.test/api/state", { method: "PUT", body: JSON.stringify({ docs: { "wj.ui": { state: {}, version: 1 } } }) }));
    expect((await readState()).status).toBe(428);
    expect((await put()).status).toBe(428);
    expect((await post({ noticeVersion: PRIVACY_NOTICE_VERSION, accept: true, age: "adult" })).status).toBe(200);
    expect((await put()).status).toBe(200);
    const { docs } = (await (await readState()).json()) as { docs: Record<string, unknown> };
    expect(Object.keys(docs)).toContain("wj.ui");
  });

  it("refuses a WorksLake search the same way", async () => {
    const req = new Request("https://x.test/api/jobs-lake/v1/search");
    expect(((await requireCandidateOrService(req)) as NextResponse).status).toBe(428);
    await agree(ME);
    expect(await requireCandidateOrService(req)).toEqual({ kind: "candidate", tenantId: ME });
  });

  it("still lets someone who hasn't accepted read the question and take their data", async () => {
    expect(await (await readConsent()).json()).toMatchObject({ current: false, noticeVersion: PRIVACY_NOTICE_VERSION });
    expect((await exportData()).status).toBe(200);
  });

  it("doesn't bring a deleted account back", async () => {
    await recordPrivacyRequest(ME, "erasure", "completed");
    expect((await post({ noticeVersion: PRIVACY_NOTICE_VERSION, accept: true, age: "adult" })).status).toBe(410);
    expect(await status()).toBe(428);
  });

  it("asks the database for this member's own latest answer, once while it's yes, and runs nothing when it can't tell", async () => {
    const filters: [string, unknown][] = [];
    let answer: { data: unknown; error: unknown } = { data: null, error: { message: "down" } };
    let reads = 0;
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push([c, v]), q),
      order: () => q,
      limit: async () => (reads++, answer),
    };
    db.client = { from: () => q };
    expect(await status()).toBe(503);
    answer = { data: [], error: null };
    expect(await status()).toBe(428);
    answer = { data: [{ notice_version: PRIVACY_NOTICE_VERSION, granted: true }], error: null };
    expect(await Promise.all([noticeAccepted(ME), noticeAccepted(ME)])).toEqual([true, true]);
    expect(await status()).toBe(200);
    expect(reads).toBe(3);
    expect(filters).toContainEqual(["tenant_id", ME]);
    expect(filters.filter(([c]) => c === "tenant_id").every(([, v]) => v === ME)).toBe(true);
  });
});

describe("no way round it", () => {
  const root = path.resolve(__dirname, "../..");
  const files = (readdirSync(root, { recursive: true }) as string[]).map((f) => f.replaceAll("\\", "/")).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
  const matching = (re: RegExp) => files.filter((f) => re.test(readFileSync(path.join(root, f), "utf8"))).sort();

  it("only answering the notice, taking or deleting data and ending a payment come before accepting", () => {
    expect(matching(/beforeNotice: true \}\)/)).toEqual([
      "app/api/billing/cancel/route.ts",
      "app/api/billing/portal/route.ts",
      "app/api/privacy/consent/route.ts",
      "app/api/privacy/erase/route.ts",
      "app/api/privacy/export/route.ts",
    ]);
  });

  it("a route uses requireSession, not the bare session", () => {
    // Who is looking (public pages, help), a contact message's sender, and admins at work: none opens a member's data to them.
    expect(matching(/import \{[^}]*\bgetSession\b[^}]*\} from "(@\/server|\.|\.\.)\/auth"/)).toEqual([
      "app/api/contact/route.ts",
      "app/c/[id]/page.tsx",
      "app/j/[id]/page.tsx",
      "app/s/[module]/[id]/page.tsx",
      "server/helpAccess.ts",
      "server/jobslake/access.ts",
      "server/portfolio/file.ts",
    ]);
  });
});
