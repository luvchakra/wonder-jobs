import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: vi.fn(() => null), touchTenant: async () => undefined }));
vi.mock("@/server/jobslake/access", async (real) => ({ ...(await real<object>()), isAdminEmail: (e: string) => e === "boss@made-up.dev" }));

import type { SkillUpTotals } from "@/domain/skills/totals";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { getSupabaseAdmin } from "@/server/supabase";
import { __resetSuspensionCache } from "@/server/suspensions";
import { forgetAnalyticsForTests, readAnalytics } from "./analytics";
import { forgetControl } from "./catalogue";
import { POST } from "@/app/api/skill-up/totals/route";
import { forgetTotalsForTests, keepSkillUpTotals, refreshSkillUpTotals, totalsDue } from "./totals";

const COURSE = "quantum-computing-basics";
type Rows = Record<string, unknown>[];
/** What the live database would answer: documents by member, requests, reports, accounts, and which of them are ours. */
const db = { docs: {} as Record<string, Record<string, unknown>>, requests: [] as Rows, reports: [] as Rows, users: [] as { id: string; email: string }[], ours: { data: [] as string[] | null, error: null as { message: string } | null }, broken: "" };

function client() {
  const from = (table: string) => {
    let columns = "";
    const where: Record<string, unknown> = {};
    const answer = () => {
      if (db.broken === table) return { data: null, error: { message: "down" } };
      if (table !== "app_state") return { data: (table === "course_requests" ? db.requests : db.reports).filter((r) => !where.status || (where.status as unknown[]).includes(r.status)), error: null };
      const paths = columns.split(", ").slice(1).map((c) => c.split(":") as [string, string]);
      const data = Object.entries(db.docs).filter(([, d]) => (where.store as string) in d).map(([tenant_id, d]) => ({ tenant_id, ...Object.fromEntries(paths.map(([k, path]) => [k, path.split("->").slice(1).reduce<unknown>((v, p) => (v as Record<string, unknown> | undefined)?.[p], d[where.store as string])])) }));
      return { data: data.filter((r) => r.tenant_id !== PLATFORM_TENANT), error: null };
    };
    const q = {
      select: (c: string) => ((columns = c), q),
      eq: (k: string, v: unknown) => ((where[k] = v), q),
      in: (k: string, v: unknown) => ((where[k] = v), q),
      order: () => q,
      limit: () => q,
      range: async () => answer(),
      maybeSingle: async () => {
        const state = db.docs[where.tenant_id as string]?.[where.store as string];
        return { data: state ? { state, version: 1, updated_at: "2026-12-29T00:00:00Z" } : null, error: null };
      },
      then: (done: (v: unknown) => unknown) => Promise.resolve(answer()).then(done),
    };
    return q;
  };
  const rpc = async (name: string) => (name === "left_out_accounts" ? db.ours : { data: null, error: { message: `unexpected ${name}` } });
  return { from, rpc, auth: { admin: { listUsers: async () => ({ data: { users: db.users }, error: null }) } } } as never;
}

const puts = vi.hoisted(() => ({ last: null as unknown, count: 0 }));
vi.mock("@/server/state", async (real) => {
  const actual = await real<typeof import("@/server/state")>();
  const read = async (t: string, s: string) => (db.docs[t]?.[s] === undefined ? undefined : { state: db.docs[t][s], version: 1, updatedAt: "" });
  return { ...actual, stateStore: { ...actual.stateStore, get: read, put: async (t: string, s: string, state: unknown) => ((puts.last = state), puts.count++, ((db.docs[t] ??= {})[s] = state), { state, version: 1, updatedAt: "" }) } };
});

const NOW = new Date("2026-12-29T09:20:00Z");
const day = { "2026-12-28": { lessons: { [`${COURSE}/1.1`]: [1, 120, 1] }, touch: 60, audio: 0 } };
/** Someone who did everything there is to count, with words of their own everywhere they can type. */
const learner = (n: string) => ({
  "wj.career": { state: { dna: { name: `Asha ${n}` }, courseLessonsWatched: [`${COURSE}/1.1`], skillUpSaved: [{ name: `Private ${n}` }], coursePrefs: { interests: ["ai"] } } },
  "wj.study": { results: {}, assignments: { x: { text: "MY ANSWER" } }, certificates: [{ id: "c", slug: COURSE, name: `Asha ${n}`, at: "2026-12-28T00:00:00Z" }] },
  "wj.learnlog": { days: day },
  "wj.coursereviews": { reviews: { [COURSE]: { id: `cr_${n}aaaaaaa`, stars: 4, text: "MY REVIEW", name: "Asha R.", at: "2026-12-28T00:00:00Z" } } },
});
const request = (tenant_id: string, field: string | null = "ai", status = "new") => ({ tenant_id, field, status, topic: "MY TOPIC", covers: "MY DETAILS", name: "Asha Rao", email: "asha@made-up.dev" });
const run = async () => {
  forgetControl();
  __resetSuspensionCache();
  return refreshSkillUpTotals();
};

beforeEach(() => {
  forgetAnalyticsForTests();
  forgetTotalsForTests();
  db.docs = { "member-one": learner("one"), "member-two": learner("two") };
  db.users = [{ id: "member-one", email: "one@made-up.dev" }, { id: "member-two", email: "two@made-up.dev" }];
  db.requests = [request("member-one"), request("member-two", null, "planned"), request("member-two", "ai", "declined")];
  db.reports = [];
  db.ours = { data: [], error: null };
  db.broken = "";
  Object.assign(puts, { last: null, count: 0 });
  vi.mocked(getSupabaseAdmin).mockImplementation(client);
});

describe("Skill Up's totals for the dashboard", () => {
  it("are the admin page's own figures, with ratings and requests counted", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    try {
      expect(await run()).toBe(NOW.toISOString());
      const t = puts.last as SkillUpTotals;
      const v = await readAnalytics(30, false);
      expect(t.periods.find((p) => p.days === 30 && p.span === "now")).toEqual({ days: 30, span: "now", learners: v.now.learners, came_back: v.now.returning, opens: v.now.opens, lessons_finished: v.now.finished, minutes: v.now.minutes, tests: v.now.tests, certificates: v.now.certificates, touch_pct: v.touch! * 100, audio_pct: v.audio! * 100 });
      expect(v.now).toMatchObject({ learners: 2, minutes: 4, certificates: 2 });
      expect(t.funnel.map((f) => [f.label, f.members])).toEqual(v.funnel.map((f) => [f.label, f.count]));
      expect(t.courses.map((c) => [c.slug, c.learners, c.finished, c.minutes, c.waiting, c.certificates])).toEqual(v.courses.map((c) => [c.slug, c.learners, c.finished, c.minutes, c.waiting, c.certificates]));
      expect(t.courses.find((c) => c.slug === COURSE)).toMatchObject({ learners: 2, ratings: 2, stars: 4, format: "To read" });
      expect(t.topics).toEqual([{ topic: "AI and automation", interested: 2, courses: expect.any(Number), requests: 1 }, { topic: "No topic chosen", interested: 0, courses: 0, requests: 1 }]);
      expect(t.updated_at).toBe(NOW.toISOString());
    } finally {
      vi.useRealTimers();
    }
  });

  it("don't change with our own, test, admin and deleted accounts", async () => {
    await run();
    const without = puts.last as SkillUpTotals;
    for (const id of ["ours", "robot", "boss", "deleted"]) db.docs[id] = learner(id);
    db.users.push({ id: "ours", email: "dev@made-up.dev" }, { id: "robot", email: "wj-e2e-x@example.com" }, { id: "boss", email: "boss@made-up.dev" });
    db.ours.data = ["ours", "boss"];
    db.requests.push(request("ours"), request("robot"), request("boss"), request("deleted"));
    delete db.docs[PLATFORM_TENANT];
    await run();
    expect(puts.count).toBe(2);
    expect({ ...(puts.last as SkillUpTotals), updated_at: "" }).toEqual({ ...without, updated_at: "" });
  });

  it("hold no account id, name, email or anything a member typed", async () => {
    await run();
    expect(JSON.stringify(puts.last)).not.toMatch(/member-|asha|@|MY |private|cr_/i);
  });

  it("leave out ratings nobody sees: a suspended person's, and a review enough people reported", async () => {
    db.docs[PLATFORM_TENANT] = { "wj.suspensions": { people: { "member-one": { id: "s", name: "x", reason: "", by: "", at: "" } } } };
    db.reports = ["a", "b", "c"].map((r) => ({ module: "skillup", subject_kind: "message", subject_id: "cr_twoaaaaaaa", reporter_tenant: r }));
    await run();
    expect((puts.last as SkillUpTotals).courses.find((c) => c.slug === COURSE)).toMatchObject({ learners: 2, ratings: 0, stars: null });
  });

  it("stay as they were when anything can't be read", async () => {
    db.ours = { data: null, error: { message: "down" } };
    await expect(run()).rejects.toThrow("which accounts are ours");
    db.ours = { data: [], error: null };
    for (const table of ["app_state", "course_requests"]) {
      db.broken = table;
      await expect(run()).rejects.toThrow("down");
    }
    expect(puts.count).toBe(0);
  });

  it("are worked out every fourth hour, at once when there are none, and an hour later when a run was missed", async () => {
    const at = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
    expect(totalsDue(3, NOW, undefined)).toBe(true);
    expect([totalsDue(9, NOW, at(4)), totalsDue(10, NOW, at(1)), totalsDue(12, NOW, at(3)), totalsDue(9, NOW, at(0.5)), totalsDue(10, NOW, at(5.1))]).toEqual([true, false, false, false, true]);
    expect(await keepSkillUpTotals(7, NOW)).toEqual({ updated: true });
    expect(await keepSkillUpTotals(8, new Date(NOW.getTime() + 3_600_000))).toEqual({ updated: false });
    expect(puts.count).toBe(1);
  });

  it("count what happened since the last press, but two presses together count once", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    try {
      await Promise.all([run(), run()]);
      expect(puts.count).toBe(1);
      db.docs["member-three"] = learner("three");
      db.users.push({ id: "member-three", email: "three@made-up.dev" });
      vi.setSystemTime(NOW.getTime() + 5_000);
      expect(await run()).toBe(NOW.toISOString());
      expect(puts.count).toBe(1);
      vi.setSystemTime(NOW.getTime() + 20_000);
      await run();
      expect((puts.last as SkillUpTotals).funnel[0].members).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the dashboard's Refresh", () => {
  const KEY = "ab".repeat(32);
  const ask = (authorization?: string) => POST(new Request("https://x.test/api/skill-up/totals", { method: "POST", headers: authorization ? { authorization } : {} }));
  beforeEach(() => {
    db.docs[PLATFORM_TENANT] = { "wj.skillupask": { key: KEY } };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("works the totals out and answers only when that was", async () => {
    const r = await ask(`Bearer ${KEY}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ ok: true, updated_at: (puts.last as SkillUpTotals).updated_at });
  });

  it("is refused to anyone without the key, and nothing is counted", async () => {
    for (const a of [undefined, "Bearer ", "Bearer guess", `Bearer ${"cd".repeat(32)}`, `Bearer ${KEY}0`]) expect((await ask(a)).status).toBe(401);
    // Also once the right key has been seen.
    await ask(`Bearer ${KEY}`);
    expect((await ask(`Bearer ${"cd".repeat(32)}`)).status).toBe(401);
    expect(puts.count).toBe(1);
  });

  it("is off where the database has no key, whatever is sent", async () => {
    for (const none of [{}, { "wj.skillupask": {} }, { "wj.skillupask": { key: "" } }]) {
      db.docs[PLATFORM_TENANT] = none;
      expect((await ask(`Bearer ${KEY}`)).status).toBe(503);
    }
    expect(puts.count).toBe(0);
  });

  it("says it failed and leaves the last totals as they were", async () => {
    db.broken = "course_requests";
    const r = await ask(`Bearer ${KEY}`);
    expect(r.status).toBe(500);
    expect(await r.text()).not.toMatch(/down|member-/);
    expect(puts.count).toBe(0);
  });
});
