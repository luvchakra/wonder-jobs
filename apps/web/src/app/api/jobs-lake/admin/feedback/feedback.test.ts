import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
let admin: string | null = "admin@wonderapps.biz";
vi.mock("@/server/jobslake/access", async (orig) => {
  const real = await orig<typeof import("@/server/jobslake/access")>();
  return { ...real, requireAdmin: async () => (admin ? { actor: admin, session: {} } : NextResponse.json({ error: { code: "FORBIDDEN", message: "Admins only" } }, { status: 403 })) };
});

import { GET, PUT } from "./route";
import { GET as menusGET } from "../../../menus/route";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";
import { jobsLakeStore } from "@/server/jobslake/store";

const put = (body: unknown) => PUT(new Request("http://localhost/api/jobs-lake/admin/feedback", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const shown = async () => ((await (await menusGET()).json()) as { feedbackButton: unknown }).feedbackButton;

beforeEach(async () => {
  admin = "admin@wonderapps.biz";
  await stateStore.remove(PLATFORM_TENANT, "wj.feedbackbutton");
});

describe("the Feedback / complaints button's switch", () => {
  it("is on until an admin turns it off, for everyone, and back on; audited", async () => {
    expect(await shown()).toBe(true);
    expect((await put({ button: false })).status).toBe(200);
    expect(await shown()).toBe(false);
    expect((await (await GET(new Request("http://localhost/api/jobs-lake/admin/feedback"))).json()).button).toBe(false);
    expect((await put({ button: true })).status).toBe(200);
    expect(await shown()).toBe(true);
    const audit = (await jobsLakeStore().listAudit(5)).filter((e) => e.action === "feedback.button");
    expect(audit).toHaveLength(2);
    expect(audit[0]).toMatchObject({ actor: "admin@wonderapps.biz" });
  });

  it("only an admin can change it, and only to on or off", async () => {
    for (const bad of [{}, { button: "false" }, { button: null }]) expect((await put(bad)).status).toBe(400);
    admin = null;
    expect((await put({ button: false })).status).toBe(403);
    expect((await GET(new Request("http://localhost/api/jobs-lake/admin/feedback"))).status).toBe(403);
    expect(await shown()).toBe(true);
  });
});
