import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: vi.fn(() => null), touchTenant: async () => undefined }));
const session = vi.hoisted(() => ({ tenantId: "m1", userId: "m1", email: "m1@example.com" }));
vi.mock("@/server/auth", async (real) => ({ ...(await real<object>()), requireSession: async () => ({ ...session }), getSession: async () => ({ ...session }) }));
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<object>()), isAdminSession: () => false, isAdminEmail: () => false }));

import { GET, POST } from "@/app/api/skill-up/shares/route";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";
import { getSupabaseAdmin } from "@/server/supabase";
import { forgetAnalyticsForTests, readAnalytics } from "./analytics";
import { forgetControl, saveCourse } from "./catalogue";
import { forgetOpenersForTests } from "./sharing";

// To read, so it's open without the video storage.
const COURSE = "quantum-computing-basics";
const as = (id: string) => Object.assign(session, { tenantId: id, userId: id, email: `${id}@example.com` });
const post = async (body: object) => (await POST(new Request("http://x/", { method: "POST", body: JSON.stringify({ course: COURSE, lesson: "1.1", code: "abcd1234", ...body }) }))).status;
const mine = async () => (forgetOpenersForTests(), (await GET()).json());

beforeEach(async () => {
  vi.mocked(getSupabaseAdmin).mockReturnValue(null);
  forgetAnalyticsForTests();
  for (const t of ["m1", "m2", "m3"]) await stateStore.remove(t, "wj.courseshares");
  await stateStore.put(PLATFORM_TENANT, "wj.courses", null);
  forgetControl();
  as("m1");
});

describe("Skill Up shares", () => {
  it("tell the sender how many opened a link and the receiver what they got, and neither who the other is", async () => {
    expect(await post({ do: "share" })).toBe(200);
    expect(await post({ do: "open" })).toBe(200); // their own link
    expect(await mine()).toEqual({ received: [], sent: [{ item: `${COURSE}/1.1`, opened: 0 }] });
    for (const t of ["m2", "m3"]) {
      as(t);
      expect(await post({ do: "open", tenantId: "m1" })).toBe(200);
      expect(await post({ do: "open" })).toBe(200);
      expect(await mine()).toEqual({ received: [`${COURSE}/1.1`], sent: [] });
    }
    as("m1");
    const seen = await mine();
    expect(seen).toEqual({ received: [], sent: [{ item: `${COURSE}/1.1`, opened: 2 }] });
    expect(JSON.stringify(seen)).not.toMatch(/m2|m3|abcd1234/);
    const { sharing } = await readAnalytics(30, false);
    expect(sharing).toMatchObject({ shared: 1, opened: 2, top: [{ count: 1 }] });
  });

  it("without a code: kept for both, once, with no count to show", async () => {
    expect(await post({ do: "share", code: undefined })).toBe(200);
    expect(await post({ do: "open", code: "link" })).toBe(200); // their own link
    expect(await mine()).toEqual({ received: [], sent: [{ item: `${COURSE}/1.1` }] });
    as("m2");
    expect(await post({ do: "open", code: "link" })).toBe(200);
    expect(await post({ do: "open", code: "link" })).toBe(200);
    expect(await mine()).toEqual({ received: [`${COURSE}/1.1`], sent: [] });
    expect((await readAnalytics(30, false)).sharing).toMatchObject({ shared: 1, opened: 1 });
  });

  it("take only a course and lesson that exist and are open, and a proper code", async () => {
    expect(await post({ do: "share", code: "x" })).toBe(400);
    expect(await post({ do: "delete" })).toBe(400);
    expect(await post({ do: "open", course: "nope" })).toBe(404);
    expect(await post({ do: "open", lesson: "9.9" })).toBe(404);
    await saveCourse(COURSE, { access: "hidden" });
    expect(await post({ do: "open" })).toBe(404);
    // Open to them, but not to everyone: they can't make a link to it.
    await saveCourse(COURSE, { access: "people", people: ["m1@example.com"] });
    expect(await post({ do: "share" })).toBe(404);
    expect(await stateStore.get("m1", "wj.courseshares")).toBeUndefined();
  });

  it("read only the opened links from the database, never whole documents", async () => {
    const asked: string[] = [];
    const from = () => {
      const q = { select: (c: string) => (asked.push(c), q), eq: () => q, order: () => q, range: async () => ({ data: [{ tenant_id: "m2", got: [{ code: "abcd1234", item: COURSE, at: "2026-12-23T00:00:00Z" }] }], error: null }) };
      return q;
    };
    await post({ do: "share" });
    vi.mocked(getSupabaseAdmin).mockReturnValue({ from } as never);
    const seen = await mine();
    expect(asked).toEqual(["tenant_id, got:state->got"]);
    expect(seen.sent[0].opened).toBe(1);
  });
});
