import type { Course, CourseLesson } from "@/domain/skills/courses";
import { readingSeconds, type Reading } from "@/domain/skills/reading";

/**
 * Written courses: lessons to read, with pictures, code and quick checks, kept in the app itself (no video storage). The
 * catalogue carries only each lesson's title, goal and length; its text is sent when the lesson is opened.
 */
export interface WrittenCourse extends Omit<Course, "modules"> {
  modules: { title: string; lessons: (Pick<CourseLesson, "id" | "title" | "goal"> & { reading: Reading })[] }[];
}

/** The course as the catalogue lists it, without its lessons' text. */
export const listed = (w: WrittenCourse): Course => ({
  ...w,
  modules: w.modules.map((m) => ({ title: m.title, lessons: m.lessons.map(({ id, title, goal, reading }) => ({ id, title, goal, seconds: readingSeconds(reading), written: true as const })) })),
});

export const readingOf = (all: readonly WrittenCourse[], slug: string, lesson: string): Reading | undefined =>
  all.find((c) => c.slug === slug)?.modules.flatMap((m) => m.lessons).find((l) => l.id === lesson)?.reading;
