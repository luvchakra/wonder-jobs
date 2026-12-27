import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ keys: vi.fn(async (): Promise<unknown> => ({ id: "i", secret: "s" })) }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("./courseMedia", () => ({ mediaKeys: m.keys }));

import sitemap from "@/app/sitemap";
import known from "@/content/courseVideos.json";
import { videosOf } from "@/domain/skills/courseVideos";
import { lessonsOf } from "@/domain/skills/courses";
import { __resetPlatformKeys } from "@/server/jobslake/platformKeys";
import { __MemoryStore, __setJobsLakeStore } from "@/server/jobslake/store";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";
import { forgetControl, saveCourse } from "./catalogue";
import { COURSES } from "./courses";
import { courseJsonLd, publicCourses } from "./publicCourses";

const SLUG = "iam-season-1";
const listed = async () => (await sitemap()).map((x) => new URL(x.url).pathname);

beforeEach(async () => {
  await stateStore.put(PLATFORM_TENANT, "wj.courses", null);
  forgetControl();
});

describe("the courses' public pages", () => {
  it("know a YouTube video only for a lesson that exists, and each video once", () => {
    const ids: string[] = [];
    for (const [slug, c] of Object.entries(known)) {
      const course = COURSES.find((x) => x.slug === slug);
      const lessons = lessonsOf(course!).map((l) => l.id);
      for (const [id, v] of Object.entries(c.lessons)) {
        expect(lessons, slug).toContain(id);
        ids.push(v.id);
      }
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("are in the site map with their videos, beside the marketing pages and nothing of a member's", async () => {
    const paths = await listed();
    expect(paths).toEqual(expect.arrayContaining(["/", "/courses", `/courses/${SLUG}`]));
    expect(paths.filter((p) => /^\/(app|api|p|s|platform)(\/|$)/.test(p))).toEqual([]);
    expect((await sitemap()).find((x) => x.url.endsWith(`/courses/${SLUG}`))?.videos).toHaveLength(12);
  });

  it("are gone, from the site map too, once an admin hides the course or keeps it for some", async () => {
    await saveCourse(SLUG, { access: "hidden" });
    await saveCourse("iam-season-2", { access: "people", people: ["a@x.test"] });
    expect((await publicCourses()).map((c) => c.slug)).not.toContain(SLUG);
    const paths = await listed();
    expect(paths).not.toContain(`/courses/${SLUG}`);
    expect(paths).not.toContain("/courses/iam-season-2");
  });

  it("fail, not empty, when the settings can't be read", async () => {
    const read = vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    await expect(sitemap()).rejects.toThrow();
    read.mockRestore();
  });

  it("play only the free lessons of a course for sale, and none that was taken off", () => {
    const course = COURSES.find((c) => c.slug === SLUG)!;
    const offer = { amount: 1, list: 1, currency: "INR", free: ["1.1"], canBuy: true } as never;
    expect(Object.keys(videosOf({ ...course, offer })!.lessons)).toEqual(["1.1"]);
    expect(videosOf({ ...course, offer: { ...(offer as object), free: [] } as never })).toBeUndefined();
    expect(Object.keys(videosOf({ ...course, modules: course.modules.slice(1) })!.lessons)).not.toContain("1.1");
  });

  it("tell search engines about the course and each of its videos", () => {
    const course = COURSES.find((c) => c.slug === SLUG)!;
    const [first, video] = courseJsonLd(course, videosOf(course), new URL("https://x.test"), "WonderWorks")["@graph"];
    expect(first).toMatchObject({ "@type": "Course", url: `https://x.test/courses/${SLUG}`, provider: { name: "WonderWorks" } });
    expect(video).toMatchObject({ "@type": "VideoObject", thumbnailUrl: `https://x.test/courses/lessons/${SLUG}--1-1.webp`, embedUrl: expect.stringContaining("youtube-nocookie.com/embed/"), uploadDate: expect.stringMatching(/^2026-/) });
  });

  it("isn't made at all when the keys can't be read, rather than kept without the video courses", async () => {
    const store = new __MemoryStore();
    __setJobsLakeStore(store);
    __resetPlatformKeys();
    vi.spyOn(store, "listCredentials").mockRejectedValue(new Error("no database"));
    await expect(publicCourses()).rejects.toThrow("keys can't be read");
    __setJobsLakeStore(new __MemoryStore());
    __resetPlatformKeys();
    expect((await publicCourses()).length).toBeGreaterThan(0);
  });
});
