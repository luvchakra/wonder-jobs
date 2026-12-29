import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ keys: vi.fn(async (): Promise<unknown> => ({ id: "i", secret: "s" })), assist: vi.fn() }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/billing/service", () => ({ tenantPlan: vi.fn(async () => ({ plan: "max" })) }));
vi.mock("./courseMedia", () => ({ mediaKeys: m.keys }));
vi.mock("@/server/ai/assist", () => ({ assist: m.assist }));
vi.mock("@/server/jobslake/access", () => ({ isAdminSession: () => false }));

import { courseShare, readShareId, shareId, sharedHref } from "@/components/skillup/share";
import { cleanAttached } from "@/domain/network/communities";
import { isWritten, lessonsOf } from "@/domain/skills/courses";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { listingPreview } from "@/server/network/preview";
import { sharedListing } from "@/server/share/listing";
import { sharedFor } from "@/server/share/page";
import { shareSummary } from "@/server/share/summary";
import { stateStore } from "@/server/state";
import { coursesOpenTo, forgetControl, saveCourse } from "./catalogue";
import { COURSES } from "./courses";
import { sharedCourse, videoForAnyone } from "./share";

const video = COURSES.find((c) => c.status === "live" && !isWritten(c))!;
const written = COURSES.find((c) => c.status === "live" && isWritten(c))!;
const lesson = lessonsOf(video)[1];
const member = { userId: "u", tenantId: "t", email: "asha@x.test" };

beforeEach(async () => {
  m.keys.mockResolvedValue({ id: "i", secret: "s" });
  await stateStore.put(PLATFORM_TENANT, "wj.courses", null);
  forgetControl();
});

describe("a shared course or video", () => {
  it("has a link of its own for every course and every lesson, which reads back to the same one", () => {
    for (const c of COURSES) {
      expect(readShareId(shareId(c))).toEqual({ slug: c.slug });
      for (const l of lessonsOf(c)) expect(readShareId(shareId(c, l))).toEqual({ slug: c.slug, lesson: l.id });
    }
    expect(sharedHref(video, lesson)).toBe(`/app/skill-up/courses/${video.slug}?lesson=${lesson.id}`);
    expect(sharedHref(video, lesson, 42, "link", true)).toBe(`/app/skill-up/courses/${video.slug}?lesson=${lesson.id}&t=42&r=link&play=1`);
  });

  it("says what the course or that video is, in the catalogue's words", async () => {
    expect(await sharedListing("skillup", shareId(video))).toMatchObject({ module: "skillup", noun: "course", title: video.title, details: video.summary, url: `/s/skillup/${video.slug}` });
    expect(await sharedListing("skillup", shareId(video, lesson))).toMatchObject({ noun: "video", title: lesson.title, details: lesson.goal });
    expect(courseShare(written, lessonsOf(written)[0]).noun).toBe("lesson");
    expect(await sharedListing("skillup", "no-such-course")).toBeNull();
    expect(await sharedListing("skillup", `${video.slug}--99-1`)).toBeNull();
  });

  it("can be posted to the network and in a community, and asks no model for its summary", async () => {
    const { url, title } = courseShare(video, lesson);
    expect(cleanAttached({ page: url, title })).toEqual({ page: url, title, module: "skillup" });
    expect(await listingPreview(url)).toMatchObject({ module: "skillup", title, image: `${url}/opengraph-image` });
    const s = (await sharedFor(url))!;
    if (s.kind !== "listing") throw new Error("not a listing");
    await shareSummary(s.key, s.input);
    expect(m.assist).not.toHaveBeenCalled();
  });

  it("gives a visitor that video, and nothing for a lesson to read or an address that isn't one", async () => {
    expect((await videoForAnyone(video.slug, lesson.id))?.lesson.file).toBe(lesson.file);
    const read = lessonsOf(written).find((l) => l.written)!;
    expect(await videoForAnyone(written.slug, read.id)).toBeNull();
    for (const [slug, id] of [[video.slug, "99.1"], [video.slug, null], ["no-such-course", "1.1"], ["%", "1.1"], [`${video.slug}--1-1`, "1.1"], ["../x", "1.1"]]) expect(await videoForAnyone(slug, id)).toBeNull();
  });

  it.each([
    ["hidden", { access: "hidden" }],
    ["on a paid plan", { access: "plan", plan: "pro" }],
    ["for chosen people", { access: "people", people: ["asha@x.test"] }],
    ["not open yet", { opensAt: new Date(Date.now() + 86_400_000).toISOString() }],
  ] as const)("shows nobody a course that is %s, and offers no Share on it", async (_, set) => {
    await saveCourse(video.slug, set as never);
    expect(await sharedCourse(shareId(video))).toBeNull();
    expect(await sharedCourse(shareId(video, lesson))).toBeNull();
    expect(await videoForAnyone(video.slug, lesson.id)).toBeNull();
    const seen = (await coursesOpenTo(member))!;
    expect(seen.find((c) => c.slug === video.slug)?.limited ?? true).toBe(true);
    expect(seen.find((c) => c.slug === written.slug)?.limited).toBeUndefined();
  });

  it("doesn't show a lesson the admin turned off, nor a video course while its videos can't play", async () => {
    await saveCourse(video.slug, { lessonsOff: [lesson.id] });
    expect(await sharedCourse(shareId(video, lesson))).toBeNull();
    expect(await videoForAnyone(video.slug, lesson.id)).toBeNull();
    expect((await sharedCourse(shareId(video)))!.course.slug).toBe(video.slug);
    m.keys.mockResolvedValue(null);
    expect(await sharedCourse(shareId(video))).toBeNull();
    expect(await sharedCourse(shareId(written))).not.toBeNull();
  });
});
