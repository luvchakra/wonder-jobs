import { cache } from "react";
import { readShareId, shareId } from "@/components/skillup/share";
import { lessonsOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import { playsForAnyone } from "@/domain/skills/sharing";
import { siteUrl } from "@/lib/siteUrl";
import { coursesOpenToAll } from "./catalogue";

/**
 * The course, or one lesson of it, behind a shared link (`/s/skillup/<id>`): only a course open to every member, as the
 * admin set it, and a lesson that is on. Null for anything else, so a link never says that a closed course exists.
 */
export const sharedCourse = cache(async (rawId: string): Promise<{ course: Course; lesson?: CourseLesson } | null> => {
  const { slug, lesson: id } = readShareId(decodeURIComponent(rawId));
  const course = (await coursesOpenToAll())?.find((c) => c.slug === slug);
  if (!course) return null;
  if (!id) return { course };
  const lesson = lessonsOf(course).find((l) => l.id === id);
  return lesson ? { course, lesson } : null;
});

/**
 * The one video a visitor without an account may play (owner, 2026-12-29: "the user should not be required to log in"):
 * exactly what that lesson's own shared page shows, so never one of a closed course or one that has to be paid for.
 */
export async function videoForAnyone(slug: unknown, id: unknown): Promise<{ course: Course; lesson: CourseLesson } | null> {
  if (typeof slug !== "string" || typeof id !== "string" || !/^[a-z0-9-]{1,120}$/.test(slug) || !/^\d{1,3}\.\d{1,3}$/.test(id)) return null;
  const { course, lesson } = (await sharedCourse(shareId({ slug }, { id }))) ?? {};
  return course && playsForAnyone(course, lesson) ? { course, lesson } : null;
}

/**
 * A thumbnail (`/courses/….webp`) at the size asked, as PNG: link previews and the share image's renderer don't all
 * read WebP. Few enough colours to stay under WhatsApp's 600 KB. A preview is a little wider than 16:9: the picture is fitted to it, never cropped, since its title sits at the edge. Null when it can't be had; the caller draws its own card.
 */
export async function thumbnailPng(path: string | null, width: number, height: number): Promise<Buffer | null> {
  if (!path) return null;
  try {
    const r = await fetch(new URL(path, siteUrl()), { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const { default: sharp } = await import("sharp");
    return await sharp(Buffer.from(await r.arrayBuffer())).resize(width, height, { fit: "fill" }).png({ palette: true, quality: 85 }).toBuffer();
  } catch (e) {
    console.error("[skill-up] share picture:", e instanceof Error ? e.message : "unknown");
    return null;
  }
}
