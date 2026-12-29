import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined, forgetTenant: () => undefined }));
const audit = vi.fn();
vi.mock("@/server/jobslake/core", () => ({ audit: (...a: unknown[]) => audit(...a) }));

import type { Session } from "@/server/auth";
import { feedbackKind, feedbackPage } from "@/domain/feedback/feedback";
import { resetTablesForTests } from "@/server/db/table";
import { buildExport, eraseAccount } from "@/server/privacy/subjectRights";
import { contactMessages, feedbackInbox, myFeedback, sendFeedback, setHandled } from "./feedback";

const who = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com`, name: id });
const asha = who("asha");
const ravi = who("ravi");
const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const visitor = { id: "33333333-3333-4333-8333-333333333333", created_at: "2026-01-01T00:00:00.000Z", name: "V", email: "v@example.com", topic: "feedback", message: "From the contact form", page: null, user_agent: null, tenant_id: "asha", handled_at: null };

beforeEach(() => {
  resetTablesForTests();
  audit.mockClear();
});

describe("feedback", () => {
  it("lists each member only their own, without their contact-form messages", async () => {
    await contactMessages().insert(visitor);
    await sendFeedback(asha, { id: ID, kind: "idea", message: "  Dark mode for the app  ", page: "/app/jobs?q=secret" }, "UA");
    await sendFeedback(ravi, { id: ID2, kind: "issue", message: "Search never ends for me" }, null);
    expect(await myFeedback(asha)).toEqual([expect.objectContaining({ id: ID, kind: "idea", message: "Dark mode for the app", handled: false })]);
    expect((await myFeedback(ravi)).map((f) => f.id)).toEqual([ID2]);
    expect(await contactMessages().one({ id: ID })).toMatchObject({ tenant_id: "asha", page: "/app/jobs", topic: "feedback:idea", email: "asha@example.com" });
  });

  it("keeps a retried press once, and says it was a repeat", async () => {
    const input = { id: ID, kind: "comment" as const, message: "Lovely app, thank you" };
    expect((await sendFeedback(asha, input, null)).repeated).toBe(false);
    expect((await sendFeedback(asha, input, null)).repeated).toBe(true);
    expect(await myFeedback(asha)).toHaveLength(1);
  });

  it("refuses words too short to act on", async () => {
    await expect(sendFeedback(asha, { id: ID, kind: "idea", message: "   hi      " }, null)).rejects.toMatchObject({ status: 400 });
  });

  it("the inbox holds feedback and contact-form messages; handled shows to the member and is audited without their words", async () => {
    await contactMessages().insert(visitor);
    await sendFeedback(asha, { id: ID, kind: "issue", message: "Search never ends for me" }, "UA");
    expect((await feedbackInbox()).map((r) => r.kind)).toEqual(["issue", undefined]);
    expect(await setHandled("admin@example.com", ID, true)).toBe(true);
    expect((await myFeedback(asha))[0].handled).toBe(true);
    expect(audit).toHaveBeenCalledWith("admin@example.com", "feedback.handled", undefined, { id: ID });
    expect(await setHandled("admin@example.com", ID2, true)).toBe(false);
  });

  it("goes with the account: in the export, and erased with it, leaving others' alone", async () => {
    await sendFeedback(asha, { id: ID, kind: "idea", message: "Dark mode for the app" }, null);
    await sendFeedback(ravi, { id: ID2, kind: "idea", message: "Bigger text please" }, null);
    expect((await buildExport(asha)).contactMessages).toEqual([expect.objectContaining({ topic: "feedback:idea", message: "Dark mode for the app" })]);
    expect(await eraseAccount(asha)).toEqual({ ok: true });
    expect(await myFeedback(asha)).toEqual([]);
    expect(await myFeedback(ravi)).toHaveLength(1);
  });

  it("only a page of the app is kept as where it came from, and only our own topics are kinds", () => {
    expect(feedbackPage("/app/m/internships#x")).toBe("/app/m/internships");
    for (const bad of ["https://evil.test/app", "//evil.test", "/application", "", null]) expect(feedbackPage(bad)).toBeUndefined();
    expect(feedbackKind("feedback")).toBeUndefined();
    expect(feedbackKind("feedback:idea")).toBe("idea");
    expect(feedbackKind("feedback:complaint")).toBe("complaint");
  });
});
