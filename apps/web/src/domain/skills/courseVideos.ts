import videos from "@/content/courseVideos.json";
import { lessonsOf, type Course } from "./courses";

/** Lessons on the WonderWorks YouTube channel, for the courses' public pages. `scripts/course-videos.mjs` keeps the list. */
export interface LessonVideo {
  id: string;
  /** When it was published there. */
  date: string;
}
export interface CourseVideos {
  playlist: string;
  lessons: Record<string, LessonVideo>;
}
const ALL: Record<string, CourseVideos | undefined> = videos;

/** The course's videos, only for lessons it still has and, in a course for sale, only its free ones. None when that leaves nothing. */
export function videosOf(course: Pick<Course, "slug" | "modules" | "offer">): CourseVideos | undefined {
  const all = ALL[course.slug];
  if (!all) return undefined;
  const lessons = lessonsOf(course).flatMap((l) => (all.lessons[l.id] && (!course.offer || course.offer.free.includes(l.id)) ? [[l.id, all.lessons[l.id]] as const] : []));
  return lessons.length ? { playlist: all.playlist, lessons: Object.fromEntries(lessons) } : undefined;
}

/** YouTube's player that keeps no cookie until something plays. */
export const playerUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
export const publicCoursePath = (course: Pick<Course, "slug">) => `/courses/${course.slug}`;
/** Where one lesson is on its course's public page. */
export const lessonAnchor = (id: string) => `lesson-${id.replace(".", "-")}`;
