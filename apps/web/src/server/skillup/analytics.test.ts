import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: vi.fn(() => null), touchTenant: async () => undefined }));
const session = vi.hoisted(() => ({ tenantId: "m1", userId: "m1", email: "m1@example.com" }));
vi.mock("@/server/auth", async (real) => ({ ...(await real<object>()), requireSession: async () => session, getSession: async () => session }));
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<object>()), isAdminSession: (s: { email?: string }) => s.email === "boss@example.com", isAdminEmail: (e: string) => e === "boss@example.com" }));

import { GET } from "@/app/api/jobs-lake/admin/learning-analytics/route";
import { POST } from "@/app/api/skill-up/activity/route";
import { stateStore } from "@/server/state";
import { getSupabaseAdmin } from "@/server/supabase";
import { recordLearning } from "./activity";
import { forgetAnalyticsForTests, readAnalytics, readCourseAnalytics } from "./analytics";

// To read, so it's open without the video storage.
const COURSE = "quantum-computing-basics";
const post = (body: unknown) => POST(new Request("http://x/api/skill-up/activity", { method: "POST", body: JSON.stringify(body) }));
const event = { seconds: 60, open: true, done: false, touch: false, audio: false };
beforeEach(async () => {
  forgetAnalyticsForTests();
  vi.mocked(getSupabaseAdmin).mockReturnValue(null);
  for (const t of ["m1", "m2"]) for (const s of ["wj.learnlog", "wj.career", "wj.study"] as const) await stateStore.remove(t, s);
});

describe("recording what a member learns", () => {
  it("goes to the caller's own log, whoever the request names", async () => {
    await recordLearning("m2", { ...event, key: `${COURSE}/1.1` });
    const before = await stateStore.get("m2", "wj.learnlog");
    expect((await post({ course: COURSE, lesson: "1.1", ...event, tenantId: "m2" })).status).toBe(200);
    expect(JSON.stringify((await stateStore.get("m1", "wj.learnlog"))?.state)).toContain(`"${COURSE}/1.1":[1,60,0]`);
    expect(await stateStore.get("m2", "wj.learnlog")).toEqual(before);
  });
  it("takes only a lesson that exists and is open to them", async () => {
    expect((await post({ course: COURSE, lesson: "9.9", ...event })).status).toBe(404);
    expect((await post({ course: "nope", lesson: "1.1", ...event })).status).toBe(404);
    expect((await post({ course: COURSE, lesson: "1.1", seconds: "60" })).status).toBe(400);
    expect(await stateStore.get("m1", "wj.learnlog")).toBeUndefined();
  });
});

describe("the admin's figures", () => {
  it("are refused to a member", async () => {
    expect((await GET(new Request("http://x/?days=30"))).status).toBe(403);
  });

  it("count every member and never say who, or what they wrote", async () => {
    await recordLearning("m1", { ...event, key: `${COURSE}/1.1` });
    await stateStore.put("m2", "wj.career", { state: { dna: { name: "Asha Rao" }, courseLessonsWatched: [`${COURSE}/1.1`], skillUpSaved: [{ name: "Private thing", kind: "skill", level: 0 }] }, version: 1 });
    await stateStore.put("m2", "wj.study", { assignments: { [`${COURSE}/1`]: { text: "MY ANSWER", at: "2026-12-01" } }, certificates: [{ id: "c", slug: COURSE, course: "Q", name: "Asha Rao", at: "2026-12-01T00:00:00Z", percent: 90 }] });
    const v = await readAnalytics(30, false);
    expect(v.courses.find((c) => c.slug === COURSE)).toMatchObject({ learners: 2, certificates: 1 });
    expect(v.now).toMatchObject({ learners: 1, minutes: 1 });
    const one = await readCourseAnalytics(COURSE, false);
    expect(one?.lessons[0]).toMatchObject({ reached: 2, finished: 1, opens: 1 });
    expect(JSON.stringify([v, one])).not.toMatch(/Asha|MY ANSWER|Private thing|"m1"|"m2"/);
    expect(await readCourseAnalytics("nope", false)).toBeNull();
  });

  it("ask the database for the counted parts only, page by page, and leave out admins, test accounts and our own", async () => {
    const asked: string[] = [];
    const rows: Record<string, object[]> = { "wj.learnlog": ["boss", "member", "robot", "ours", "deleted"].map((t) => ({ tenant_id: t, days: { "2026-12-01": { lessons: { [`${COURSE}/1.1`]: [1, 60, 0] }, touch: 0, audio: 0 } } })) };
    const from = () => {
      let store = "";
      const q = { select: (c: string) => (asked.push(c), q), eq: (_: string, s: string) => ((store = s), q), order: () => q, range: async () => ({ data: rows[store] ?? [], error: null }), maybeSingle: async () => ({ data: null, error: null }) };
      return q;
    };
    const users = [{ id: "boss", email: "boss@example.com" }, { id: "member", email: "a@b.com" }, { id: "robot", email: "wj-e2e-x@example.com" }, { id: "ours", email: "dev@b.com" }];
    const rpc = vi.fn<() => Promise<{ data: string[] | null; error: { message: string } | null }>>(async () => ({ data: ["boss", "ours"], error: null }));
    vi.mocked(getSupabaseAdmin).mockReturnValue({ from, rpc, auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } } } as never);
    const learners = (v: Awaited<ReturnType<typeof readAnalytics>>) => [v.funnel[0].count, v.courses.find((c) => c.slug === COURSE)?.learners];
    expect(learners(await readAnalytics(30, false))).toEqual([1, 1]);
    expect(learners(await readAnalytics(30, true))).toEqual([2, 2]);
    expect(rpc).toHaveBeenCalledWith("left_out_accounts");
    expect(asked).toHaveLength(4);
    expect(asked.join()).toContain("watched:state->state->courseLessonsWatched");
    expect(asked.join()).not.toMatch(/dna|assignments|name|state->open|\bstate,/);
    // When the list can't be read there are no figures, rather than wrong ones.
    forgetAnalyticsForTests();
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    await expect(readAnalytics(30, false)).rejects.toThrow("which accounts are ours");
  });
});
