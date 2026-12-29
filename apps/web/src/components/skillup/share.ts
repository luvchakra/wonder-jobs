import { clock, courseMinutes, isWritten, lessonsOf, thumbnailOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import { levelLabel } from "@/domain/skills/courseCatalogue";
import { publicPath, type ListingShareInput } from "@/wonderworks/listing/share";

/** Skill Up's name in a public page's path (`/s/skillup/<id>`), where a module's would be. */
export const SKILL_UP_SHARE = "skillup";

/** What a shared link names: the course, or one lesson of it ("iam-season-1--1-2"), written as its thumbnail's file is. */
export const shareId = (course: Pick<Course, "slug">, lesson?: Pick<CourseLesson, "id">) => (lesson ? `${course.slug}--${lesson.id.replace(".", "-")}` : course.slug);
export function readShareId(id: string): { slug: string; lesson?: string } {
  const m = /^(.+)--(\d+)-(\d+)$/.exec(id);
  return m ? { slug: m[1], lesson: `${m[2]}.${m[3]}` } : { slug: id };
}

/** The course in the app, at the shared lesson and moment when there are any; `mark` says it came by a shared link, `play` starts it. */
export const sharedHref = (course: Pick<Course, "slug">, lesson?: Pick<CourseLesson, "id">, start = 0, mark?: string, play = false) => {
  const q = new URLSearchParams({ ...(lesson && { lesson: lesson.id }), ...(start && { t: String(start) }), ...(mark && { r: mark }), ...(play && { play: "1" }) });
  return `/app/skill-up/courses/${encodeURIComponent(course.slug)}${q.size ? `?${q}` : ""}`;
};

/** The picture that goes with it; none for a course without thumbnails, or renamed since its picture was made. */
export const sharedPicture = (course: Course, lesson?: CourseLesson) => (course.plainCover || (course.charged && !lesson) ? null : thumbnailOf(course.slug, lesson?.id));

/** What Share says about a course or one of its lessons: the catalogue's own words, nothing of the member's (progress, scores, path). */
export function courseShare(course: Course, lesson?: CourseLesson): ListingShareInput & { module: string } {
  const url = publicPath(SKILL_UP_SHARE, shareId(course, lesson));
  if (lesson)
    return {
      module: SKILL_UP_SHARE,
      noun: lesson.written ? "lesson" : "video",
      title: lesson.title,
      facts: [`${clock(lesson.seconds)} min`, `Lesson ${lesson.id}`, course.title],
      details: lesson.goal,
      url,
    };
  return {
    module: SKILL_UP_SHARE,
    noun: "course",
    title: course.title,
    facts: [`${lessonsOf(course).length} ${isWritten(course) ? "lessons to read" : "video lessons"}`, `${courseMinutes(course)} min`, levelLabel(course.level)],
    lines: [course.skills.length > 0 && `Skills: ${course.skills.slice(0, 5).join(", ")}`],
    details: course.summary,
    url,
  };
}
