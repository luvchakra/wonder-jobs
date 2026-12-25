import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
let admin: string | null = "admin@wonderapps.biz";
vi.mock("@/server/jobslake/access", async (orig) => {
  const real = await orig<typeof import("@/server/jobslake/access")>();
  return { ...real, requireAdmin: async () => (admin ? { actor: admin, session: {} } : NextResponse.json({ error: { code: "FORBIDDEN", message: "Admins only" } }, { status: 403 })) };
});
import { GET, PUT } from "./route";

const put = (body: unknown) => PUT(new Request("http://localhost/api/jobs-lake/admin/ask-wonder", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
beforeEach(() => {
  admin = "admin@wonderapps.biz";
});

describe("Admin → AI usage", () => {
  it("is for admins only", async () => {
    admin = null;
    expect((await GET()).status).toBe(403);
    expect((await put({ enabled: false })).status).toBe(403);
  });
  it("starts at $5, and changes the limit and the switch apart", async () => {
    expect((await (await GET()).json()).report).toMatchObject({ enabled: true, limitUsd: 5 });
    expect((await (await put({ limitUsd: 2.5 })).json()).report).toMatchObject({ enabled: true, limitUsd: 2.5, updatedBy: "admin@wonderapps.biz" });
    expect((await (await put({ enabled: false })).json()).report).toMatchObject({ enabled: false, limitUsd: 2.5 });
  });
  it("refuses anything that isn't a switch or an amount", async () => {
    for (const bad of [{}, { limitUsd: -1 }, { limitUsd: "5" }, { limitUsd: 5000 }, { enabled: "no" }, { feature: { id: "nope", on: false } }, { feature: { id: "drafts" } }, { feature: { id: "drafts", limitUsd: 3 } }, { feature: { id: "portfolio", limitUsd: -3 } }]) expect((await put(bad)).status).toBe(400);
  });
  it("turns one feature off, and gives one with its own limit a new one", async () => {
    type F = { id: string; on: boolean; limitUsd?: number };
    const of = async (body: unknown, id: string) => ((await (await put(body)).json()).report.features as F[]).find((f) => f.id === id);
    expect(await of({ feature: { id: "drafts", on: false } }, "drafts")).toMatchObject({ on: false });
    expect((await of({ feature: { id: "drafts", on: true } }, "drafts"))).toMatchObject({ on: true });
    expect(await of({ feature: { id: "portfolio", limitUsd: 8 } }, "portfolio")).toMatchObject({ on: true, limitUsd: 8 });
  });
});
