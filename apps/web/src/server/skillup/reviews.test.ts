import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const who = vi.hoisted(() => ({ tenantId: "m1", userId: "m1", email: "m1@example.com" }));
vi.mock("@/server/auth", async (real) => ({ ...(await real<object>()), requireSession: async () => ({ ...who }), getSession: async () => ({ ...who }) }));
const decision = vi.hoisted(() => ({ value: "run" }));
vi.mock("@/server/modules/responses", async (real) => ({ ...(await real<object>()), capabilityDecision: async () => decision.value }));

import { GET, POST } from "@/app/api/skill-up/reviews/route";
import { readReviewInput, readReviewLog, reviewName, type CourseReviews } from "@/domain/skills/reviews";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { resetTablesForTests } from "@/server/db/table";
import { decideMember, memberQueue } from "@/server/memberReports";
import { __resetModerationCache } from "@/server/moderation";
import { stateStore } from "@/server/state";
import { forgetReviewsForTests } from "./reviews";

// To read, so it's open without the video storage.
const COURSE = "quantum-computing-basics";
const as = (id: string) => Object.assign(who, { tenantId: id, userId: id, email: `${id}@example.com` });
const post = async (body: object) => (await POST(new Request("http://x/", { method: "POST", body: JSON.stringify({ course: COURSE, ...body }) }))).status;
const get = async (course = COURSE) => {
  const r = await GET(new Request(`http://x/?course=${course}`));
  return { status: r.status, body: (await r.json()) as CourseReviews };
};
const learnt = (id: string, name: string, lessons = [`${COURSE}/1.1`]) => stateStore.put(id, "wj.career", { state: { dna: { name }, courseLessonsWatched: lessons }, version: 1 });
const MEMBERS = ["m1", "m2", "m3", "m4", "m5", "m6"];

beforeEach(async () => {
  resetTablesForTests();
  __resetModerationCache();
  forgetReviewsForTests();
  decision.value = "run";
  await stateStore.put(PLATFORM_TENANT, "wj.moderation", null);
  for (const m of MEMBERS) for (const s of ["wj.career", "wj.coursereviews"] as const) await stateStore.remove(m, s);
  as("m1");
});

describe("course reviews", () => {
  it("takes one only from a member who finished a lesson, for a real course and whole stars", async () => {
    expect(await post({ do: "save", stars: 5 })).toBe(409);
    await learnt("m1", "Asha Rao");
    for (const stars of [0, 6, 4.5, "5", undefined]) expect(await post({ do: "save", stars })).toBe(400);
    expect(await post({ do: "save", stars: 5, course: "nope" })).toBe(404);
    expect(await post({ do: "save", stars: 5, text: "Clear." })).toBe(200);
    expect((await get()).body).toMatchObject({ count: 1, average: 5, mine: { stars: 5, text: "Clear.", name: "Asha R." }, mayReview: true });
  });

  it("writes only the caller's own, keeps one per course, and removes it", async () => {
    await learnt("m1", "Asha Rao");
    await post({ do: "save", stars: 5, tenantId: "m2" });
    const { id } = (await get()).body.mine!;
    await post({ do: "save", stars: 2 });
    expect((await get()).body).toMatchObject({ count: 1, average: 2, spread: [0, 0, 0, 1, 0], mine: { id } });
    expect(await stateStore.get("m2", "wj.coursereviews")).toBeUndefined();
    as("m2");
    expect(await post({ do: "remove" })).toBe(200);
    expect((await get()).body.count).toBe(1);
    as("m1");
    await post({ do: "remove" });
    expect((await get()).body).toMatchObject({ count: 0, average: null, mine: null });
  });

  it("shows others the first name and initial, never the account, email or whole name", async () => {
    await learnt("m2", "Ravi Kumar Shah");
    as("m2");
    await post({ do: "save", stars: 4, text: "Good pace." });
    as("m1");
    const { body } = await get();
    expect(body.reviews).toEqual([expect.objectContaining({ name: "Ravi S.", stars: 4, text: "Good pace." })]);
    expect(JSON.stringify(body)).not.toMatch(/m2|Shah|Kumar/);
  });

  it("goes through the posting permission", async () => {
    await learnt("m1", "Asha Rao");
    decision.value = "skip";
    expect(await post({ do: "save", stars: 5, confirmed: true })).toBe(403);
    decision.value = "ask";
    expect(await post({ do: "save", stars: 5 })).toBe(409);
    expect(await post({ do: "save", stars: 5, confirmed: true })).toBe(200);
  });

  it("counts learners only once five have started the course", async () => {
    for (const m of MEMBERS.slice(0, 4)) await learnt(m, "A B");
    expect((await get()).body.learners).toBeNull();
    await learnt("m5", "A B");
    await learnt("m6", "A B", ["iam-season-1/1.1"]);
    forgetReviewsForTests();
    expect((await get()).body.learners).toBe(5);
  });

  it("hides a reported review from its reporter at once and from everyone at three, until an admin shows it", async () => {
    await learnt("m2", "Ravi Shah");
    as("m2");
    await post({ do: "save", stars: 1, text: "Rude words" });
    const { id } = (await get()).body.mine!;
    expect(await post({ do: "report", id, reason: "rude" })).toBe(404);
    as("m1");
    expect(await post({ do: "report", id, reason: "rude" })).toBe(200);
    expect((await get()).body.reviews).toEqual([]);
    as("m3");
    expect((await get()).body.reviews).toHaveLength(1);
    await post({ do: "report", id, reason: "rude" });
    as("m4");
    await post({ do: "report", id, reason: "rude" });
    as("m5");
    expect((await get()).body).toMatchObject({ count: 0, reviews: [] });
    const [row] = await memberQueue();
    expect(row).toMatchObject({ kind: "review", module: "skillup", name: "Ravi S.", text: "1 of 5 stars\nRude words", hidden: true, canHide: true, reports: 3 });
    await decideMember("admin@example.com", row.key, "show");
    expect((await get()).body.reviews).toHaveLength(1);
    await decideMember("admin@example.com", row.key, "hide");
    expect((await get()).body.reviews).toEqual([]);
  });

  it("refuses a course they can't see, and reads only whole reviews from storage", async () => {
    expect((await get("nope")).status).toBe(404);
    expect(readReviewLog({ reviews: { a: { id: "cr_abcdef", stars: 9, text: "", name: "", at: "" }, b: null } })).toEqual({ reviews: {} });
    expect(readReviewInput(5, "x".repeat(1001))).toBeNull();
    expect([reviewName(undefined), reviewName("Asha"), reviewName(" asha  rao ")]).toEqual(["A learner", "Asha", "asha R."]);
  });
});
