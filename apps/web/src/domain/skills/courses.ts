/** WonderWorks' own courses in Skill Up (owner, 2026-12-22): the shape the course pages read, and which skills a course teaches. */
export interface CourseLesson {
  /** "1.1": module and place in it. */
  id: string;
  title: string;
  /** What the learner can do after it. */
  goal: string;
  seconds: number;
  /** The lesson's file name in the media bucket, without its ending. */
  file: string;
}
export interface CourseModule {
  title: string;
  lessons: CourseLesson[];
}
export interface Course {
  slug: string;
  title: string;
  /** The heading it is listed under. */
  area: string;
  summary: string;
  /** Skill names, as postings and profiles write them, that this course teaches. */
  skills: string[];
  modules: CourseModule[];
  /** draft: only platform admins see it. live: every signed-in member. */
  status: "draft" | "live";
}

const norm = (s: string) => s.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** The course that teaches a skill, by its exact name (any case or punctuation), never by a loose match. */
export function courseFor<T extends Pick<Course, "skills">>(courses: readonly T[], skill: string): T | undefined {
  const s = norm(skill);
  return s ? courses.find((c) => c.skills.some((x) => norm(x) === s)) : undefined;
}

export const lessonsOf = (c: Pick<Course, "modules">) => c.modules.flatMap((m) => m.lessons);
export const courseMinutes = (c: Pick<Course, "modules">) => Math.max(1, Math.round(lessonsOf(c).reduce((n, l) => n + l.seconds, 0) / 60));
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

/** How a watched lesson is remembered in the member's Skill Up progress. */
export const lessonKey = (course: Pick<Course, "slug">, lesson: Pick<CourseLesson, "id">) => `${course.slug}/${lesson.id}`;

export interface CourseProgress {
  watched: number;
  total: number;
  /** The first lesson not watched yet; undefined once all are. */
  next: CourseLesson | undefined;
}
export function courseProgress(c: Pick<Course, "slug" | "modules">, watched: readonly string[]): CourseProgress {
  const lessons = lessonsOf(c);
  const seen = new Set(watched);
  const left = lessons.filter((l) => !seen.has(lessonKey(c, l)));
  return { watched: lessons.length - left.length, total: lessons.length, next: left[0] };
}

/** The few courses Skill Up shows itself: those started and not finished, then those teaching a skill to build, then the rest. */
export function topCourses<T extends Course>(courses: readonly T[], watched: readonly string[], gaps: readonly string[], max = 3): T[] {
  const rank = (c: T) => {
    const p = courseProgress(c, watched);
    if (p.watched > 0 && p.next) return 0;
    if (!p.next) return 3;
    return gaps.some((g) => courseFor([c], g)) ? 1 : 2;
  };
  return courses
    .map((c, i) => ({ c, i, r: rank(c) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, max)
    .map((x) => x.c);
}
