import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COURSE_MEDIA_BUCKET, COURSE_MEDIA_OLD_ORIGIN, COURSE_MEDIA_ORIGIN } from "@/domain/skills/courseMedia";
import { lessonMedia, mediaKeys, signedUrl } from "./courseMedia";

const env = vi.hoisted(() => ({ now: {} as Record<string, string> }));
vi.mock("@/server/jobslake/platformKeys", () => ({ platformEnv: async () => env.now }));

const keys = { id: "KEYID", secret: "not-a-real-secret" };
afterEach(() => vi.unstubAllGlobals());

describe("course video links", () => {
  it("signs one file for a limited time and never carries the secret", () => {
    const u = new URL(signedUrl({ ...keys, origin: COURSE_MEDIA_OLD_ORIGIN }, "iam-season-1/1-1-a.mp4", { now: new Date("2026-12-23T03:00:00.000Z"), seconds: 60 }));
    expect(u.origin).toBe(COURSE_MEDIA_OLD_ORIGIN);
    expect(new URL(signedUrl(keys, "a.mp4")).origin).toBe(COURSE_MEDIA_ORIGIN);
    expect(u.pathname).toBe(`/${COURSE_MEDIA_BUCKET}/iam-season-1/1-1-a.mp4`);
    expect(u.searchParams.get("X-Amz-Credential")).toBe("KEYID/20261223/auto/s3/aws4_request");
    expect(u.searchParams.get("X-Amz-Date")).toBe("20261223T030000Z");
    expect(u.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(u.searchParams.get("X-Amz-Signature")).toBe("c2f7e45f00cfdc077524e645ea1296cca26ef58b69da6ab43eeecb4c86ccce20");
    expect(u.href).not.toContain(keys.secret);
  });

  it("gives a link and captions when the video is there", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_: string, init?: RequestInit) => (init?.method === "HEAD" ? new Response(null, { status: 200 }) : new Response("WEBVTT\n\nHello"))));
    expect(await lessonMedia(keys, "c/1-1-a")).toMatchObject({ ok: true, captions: "WEBVTT\n\nHello", url: expect.stringContaining("/c/1-1-a.mp4?") });
  });

  it("plays without captions when they are missing, and says when the video itself is", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_: string, init?: RequestInit) => new Response(null, { status: init?.method === "HEAD" ? 200 : 404 })));
    expect(await lessonMedia(keys, "c/1-1-a")).toMatchObject({ ok: true, captions: null });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    expect(await lessonMedia(keys, "c/1-1-a")).toEqual({ ok: false, reason: "missing" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 403 })));
    expect(await lessonMedia(keys, "c/1-1-a")).toEqual({ ok: false, reason: "refused" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    expect(await lessonMedia(keys, "c/1-1-a")).toEqual({ ok: false, reason: "unreachable" });
  });
});

describe("the account lessons play from", () => {
  const old = { COURSE_MEDIA_KEY_ID: "old", COURSE_MEDIA_SECRET: "old-secret" };
  let answer: () => Promise<Response>;
  beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => answer())));
  const added = (id: string) => ({ ...old, WW_COURSE_MEDIA_KEY_ID: id, WW_COURSE_MEDIA_SECRET: "new-secret" });

  it("is the old one until both new keys are set", async () => {
    env.now = {};
    expect(await mediaKeys()).toBeNull();
    env.now = { ...old, WW_COURSE_MEDIA_KEY_ID: "new" };
    expect(await mediaKeys()).toEqual({ id: "old", secret: "old-secret", origin: COURSE_MEDIA_OLD_ORIGIN });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("stays the old one while the new key is refused or can't be tried", async () => {
    env.now = added("mistyped");
    answer = async () => new Response(null, { status: 403 });
    expect((await mediaKeys())?.origin).toBe(COURSE_MEDIA_OLD_ORIGIN);
    env.now = added("offline");
    answer = async () => Promise.reject(new Error("offline"));
    expect((await mediaKeys())?.origin).toBe(COURSE_MEDIA_OLD_ORIGIN);
  });

  it("is the new one once its key works, asked about once", async () => {
    env.now = added("right");
    answer = async () => new Response(null, { status: 200 });
    expect(await mediaKeys()).toEqual({ id: "right", secret: "new-secret", origin: COURSE_MEDIA_ORIGIN });
    await mediaKeys();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
