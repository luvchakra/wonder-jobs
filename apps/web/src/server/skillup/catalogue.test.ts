import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ plan: vi.fn(async () => ({ plan: "free" })), keys: vi.fn(async (): Promise<unknown> => ({ id: "i", secret: "s" })), email: undefined as string | undefined }));
vi.mock("@/server/supabase", () => ({
  getSupabaseAdmin: () => (m.email ? { auth: { admin: { getUserById: async () => ({ data: { user: { email: m.email } }, error: null }) } } } : null),
  touchTenant: async () => undefined,
}));
vi.mock("@/server/billing/service", () => ({ tenantPlan: m.plan }));
vi.mock("./courseMedia", () => ({ mediaKeys: m.keys }));
vi.mock("@/server/jobslake/access", () => ({ isAdminSession: (s: { email?: string }) => s.email === "admin@x.test" }));

import type { Course } from "@/domain/skills/courses";
import { lessonsOf } from "@/domain/skills/courses";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { ACCOUNT_DATA } from "@/server/privacy/accountData";
import { stateStore } from "@/server/state";
import { adminControl, coursesOpenTo, eraseCourseInvites, exportCourseInvites, forgetControl, saveAccess, saveCourse, saveOrder } from "./catalogue";
import { COURSES } from "./courses";

const member = { userId: "u", tenantId: "t", email: "Asha@x.test" };
const admin = { userId: "a", tenantId: "a", email: "admin@x.test" };
const [one, two, three] = COURSES.map((c) => c.slug);
const slugs = async (who = member, all?: Course[]) => (await coursesOpenTo(who, all))!.map((c) => c.slug);
const course = (slug: string, status: Course["status"], written = false): Course => ({ slug, title: slug, area: "A", summary: "S", level: "beginner", interests: ["ai"], skills: [], status, modules: [{ title: "M", lessons: [{ id: "1.1", title: "L", goal: "G", seconds: 90, ...(written ? { written: true as const } : { file: "1-1-l" }) }] }] });

beforeEach(async () => {
  m.email = undefined;
  m.plan.mockResolvedValue({ plan: "free" });
  m.keys.mockResolvedValue({ id: "i", secret: "s" });
  await stateStore.put(PLATFORM_TENANT, "wj.courses", null);
  forgetControl();
});

describe("which courses a member may open", () => {
  it("is what each course was published as, until an admin changes it", async () => {
    const all = [course("d", "draft"), course("l", "live")];
    expect(await slugs(member, all)).toEqual(["l"]);
    const forAdmin = (await coursesOpenTo(admin, all))!;
    expect(forAdmin.map((c) => [c.slug, c.note])).toEqual([["d", "Hidden, only admins see this"], ["l", undefined]]);
    expect(await slugs()).toEqual(COURSES.filter((c) => c.status === "live").map((c) => c.slug));
  });

  it("offers only courses to read until the video storage is set up, since no video would play", async () => {
    m.keys.mockResolvedValue(null);
    expect(await slugs(member, [course("w", "live", true), course("wd", "draft", true), course("l", "live")])).toEqual(["w"]);
  });

  it("closes a hidden course to members and not to admins", async () => {
    await saveCourse(one, { access: "hidden" });
    expect(await slugs()).not.toContain(one);
    expect(await slugs(admin)).toContain(one);
  });

  it("opens a plan's course to that plan and higher ones, and to nobody when the plan can't be read", async () => {
    await saveCourse(one, { access: "plan", plan: "pro" });
    await saveCourse(two, { access: "plan", plan: "max" });
    const both = async () => (await slugs()).filter((s) => s === one || s === two);
    expect(await both()).toEqual([]);
    m.plan.mockResolvedValue({ plan: "pro" });
    expect(await both()).toEqual([one]);
    m.plan.mockResolvedValue({ plan: "max" });
    expect(await both()).toEqual([one, two]);
    m.plan.mockRejectedValue(new Error("down"));
    expect(await both()).toEqual([]);
    expect(m.plan).toHaveBeenCalledWith("t");
  });

  it("opens a course to the chosen emails in any case, and never tells a member who they are", async () => {
    await saveCourse(one, { access: "people", people: ["ASHA@x.test", "b@x.test"] });
    const mine = (await coursesOpenTo(member))!;
    expect(mine.map((c) => c.slug)).toContain(one);
    expect(JSON.stringify(mine)).not.toMatch(/b@x\.test|"note"/);
    expect(await slugs({ ...member, email: "c@x.test" })).not.toContain(one);
    expect(await slugs({ userId: "u", tenantId: "t" } as typeof member)).not.toContain(one);
  });

  it("keeps a course closed until its opening time", async () => {
    await saveCourse(one, { access: "everyone", opensAt: new Date(Date.now() + 60_000).toISOString() });
    expect(await slugs()).not.toContain(one);
    await saveCourse(one, { access: "everyone", opensAt: new Date(Date.now() - 60_000).toISOString() });
    expect(await slugs()).toContain(one);
  });

  it("opens nothing when the settings can't be read and none are known, and keeps the last known ones otherwise", async () => {
    const get = vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await coursesOpenTo(member)).toBeNull();
    get.mockRestore();
    await saveCourse(one, { access: "hidden" });
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    const again = vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    expect(await slugs()).not.toContain(one);
    again.mockRestore();
    vi.useRealTimers();
  });
});

describe("Admin → Courses", () => {
  it("changes the words, lessons and order members see, and keeps only what differs from the course", async () => {
    const own = COURSES[0];
    const off = lessonsOf(own)[0].id;
    await saveCourse(one, { access: "everyone", title: "New name", summary: own.summary, level: own.level, lessonsOff: [off, "9.9"] });
    expect((await adminControl()).courses[one]).toEqual({ access: "everyone", title: "New name", lessonsOff: [off] });
    await saveOrder([two, one, ...COURSES.slice(2).map((c) => c.slug)]);
    const list = (await coursesOpenTo(member))!;
    expect(list.slice(0, 2).map((c) => c.slug)).toEqual([two, one]);
    expect(list[1]).toMatchObject({ title: "New name", plainCover: true });
    expect(list[1].modules).toHaveLength(own.modules.length);
    expect(lessonsOf(list[1]).map((l) => l.id)).toEqual(lessonsOf(own).slice(1).map((l) => l.id));
  });

  it("changes access for several at once, leaving the rest of each", async () => {
    await saveCourse(one, { access: "people", people: ["b@x.test"], title: "Kept" });
    await saveAccess([one, two], { access: "hidden" });
    const { courses } = await adminControl();
    expect(courses[one]).toEqual({ access: "hidden", title: "Kept" });
    expect(courses[two]).toEqual({ access: "hidden" });
    expect(courses[three]).toBeUndefined();
  });

  it("refuses an unknown course, no lessons, and nobody chosen; an unknown access hides", async () => {
    await expect(saveCourse("nope", {})).rejects.toThrow(/doesn't exist/);
    await expect(saveAccess([one, "nope"], { access: "hidden" })).rejects.toThrow(/doesn't exist/);
    await expect(saveCourse(one, { lessonsOff: lessonsOf(COURSES[0]).map((l) => l.id) })).rejects.toThrow(/at least one lesson/);
    await expect(saveCourse(one, { access: "people", people: ["not an email"] })).rejects.toThrow(/at least one email/);
    await saveCourse(one, { access: "everybody" });
    expect(await slugs()).not.toContain(one);
  });

  it("gives a person's invitations in their export and takes their email off with their account", async () => {
    await saveCourse(one, { access: "people", people: ["asha@x.test", "b@x.test"] });
    m.email = "Asha@x.test";
    // The test's store is chosen once, so it stays in memory while accounts are looked up.
    expect(ACCOUNT_DATA.map((d) => d.key)).toContain("courseInvites");
    expect(await exportCourseInvites("t")).toEqual({ courses: [COURSES[0].title] });
    await eraseCourseInvites("t");
    expect((await adminControl()).courses[one].people).toEqual(["b@x.test"]);
  });
});
