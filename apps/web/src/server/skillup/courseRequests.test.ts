import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const who = vi.hoisted(() => ({ tenantId: "m1", userId: "m1", email: "m1@example.com", name: "Asha Rao" }));
vi.mock("@/server/auth", async (real) => ({ ...(await real<object>()), requireSession: async () => ({ ...who }), getSession: async () => ({ ...who }) }));
const mail = vi.hoisted(() => ({ sent: [] as { message: string }[] }));
vi.mock("@/server/notify", () => ({ notifyContactRecipients: async (m: { message: string }) => void mail.sent.push(m) }));
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: (f: () => unknown) => void f() }));
const admin = vi.hoisted(() => ({ is: false }));
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<object>()), requireAdmin: async () => (admin.is ? { actor: "admin@example.com" } : (await import("next/server")).NextResponse.json({}, { status: 403 })) }));
vi.mock("@/server/jobslake/core", () => ({ audit: async () => undefined }));

import { GET, POST } from "@/app/api/skill-up/requests/route";
import { OPEN_MAX, type AdminRequest, type MyRequest } from "@/domain/skills/courseRequests";
import { resetTablesForTests } from "@/server/db/table";
import { forgetFoundingForTests, numberMember } from "@/server/network/founding";
import { allRequests, answerRequest, eraseCourseRequests, exportCourseRequests } from "./courseRequests";

const as = (id: string) => Object.assign(who, { tenantId: id, userId: id, email: `${id}@example.com` });
const ask = async (topic: string, extra: object = {}) => {
  const r = await POST(new Request("http://x/api/skill-up/requests", { method: "POST", body: JSON.stringify({ id: crypto.randomUUID(), topic, covers: "Charts, filters and sharing", ...extra }) }));
  return { status: r.status, body: (await r.json()) as { items: MyRequest[]; error?: string } };
};
const mine = async () => ((await (await GET(new Request("http://x/api/skill-up/requests"))).json()) as { items: MyRequest[] }).items;

beforeEach(() => {
  resetTablesForTests();
  mail.sent.length = 0;
  as("m1");
});

describe("course requests", () => {
  it("keeps one under the caller, whoever the body names, and shows each member only their own", async () => {
    expect((await ask("Tableau", { level: "beginner", tenantId: "m2" })).body.items).toMatchObject([{ topic: "Tableau", level: "beginner", status: "new" }]);
    as("m2");
    expect(await mine()).toEqual([]);
    as("m1");
    expect(JSON.stringify(await mine())).not.toMatch(/tenant|example\.com/);
  });
  it("stores and emails a repeated press once, and refuses the same topic or too many", async () => {
    const id = crypto.randomUUID();
    await ask("Tableau", { id });
    expect((await ask("Tableau", { id })).status).toBe(200);
    expect(await mine()).toHaveLength(1);
    expect(mail.sent).toHaveLength(1);
    expect((await ask("learn tableau")).status).toBe(409);
    for (let i = 1; i < OPEN_MAX; i++) expect((await ask(`Subject${i}`)).status).toBe(200);
    expect((await ask("Photoshop")).status).toBe(409);
    expect((await ask("x")).status).toBe(400);
  });
  it("tells the team how many members ask for the same, and the member what the team answered", async () => {
    await ask("Tableau");
    as("m2");
    await ask("Tableau course");
    const rows: AdminRequest[] = await allRequests();
    expect(rows.map((r) => r.askedBy)).toEqual([2, 2]);
    const { id } = (await mine())[0];
    await expect(answerRequest("a", id, "added", "nope")).rejects.toThrow("Choose the course");
    expect(await answerRequest("a", id, "added", "iam-season-1")).toBe(true);
    expect(await mine()).toMatchObject([{ status: "added", course: "iam-season-1" }]);
    expect(await answerRequest("a", id, "declined", undefined)).toBe(true);
    expect((await mine())[0].course).toBeUndefined();
    as("m1");
    expect(await mine()).toMatchObject([{ status: "new" }]);
  });
  it("puts Founding members' requests first and marks them, to the admin and to the member", async () => {
    forgetFoundingForTests();
    await ask("Tableau");
    Object.assign(who, { tenantId: "m2", userId: "m2", email: "m2@mail.in" });
    await numberMember({ ...who });
    expect(((await (await GET(new Request("http://x"))).json()) as { founding: boolean }).founding).toBe(true);
    await ask("Rust");
    as("m3");
    expect(((await (await GET(new Request("http://x"))).json()) as { founding: boolean }).founding).toBe(false);
    await new Promise((r) => setTimeout(r, 5));
    await ask("Ruby");
    expect((await allRequests()).map((r) => [r.topic, r.founding])).toEqual([["Rust", true], ["Ruby", false], ["Tableau", false]]);
  });
  it("lets only a platform admin read or answer them", async () => {
    const route = await import("@/app/api/jobs-lake/admin/course-requests/route");
    await ask("Tableau");
    const body = JSON.stringify({ id: (await mine())[0].id, status: "planned" });
    const answer = () => route.POST(new Request("http://x/", { method: "POST", body }));
    admin.is = false;
    expect((await route.GET()).status).toBe(403);
    expect((await answer()).status).toBe(403);
    expect((await mine())[0].status).toBe("new");
    admin.is = true;
    expect((await answer()).status).toBe(200);
    expect((await mine())[0].status).toBe("planned");
  });
  it("leaves with the account, and only that account's", async () => {
    await ask("Tableau");
    as("m2");
    await ask("Photoshop");
    expect(await exportCourseRequests("m1")).toMatchObject([{ topic: "Tableau" }]);
    await eraseCourseRequests("m1");
    expect(await exportCourseRequests("m1")).toEqual([]);
    expect(await mine()).toHaveLength(1);
  });
});
