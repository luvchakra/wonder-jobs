/** WonderWorks' own courses in Skill Up (owner, 2026-12-22): the shape the course pages read, and which skills a course teaches. */
export interface CourseLesson {
  /** "1.1": module and place in it. */
  id: string;
  title: string;
  /** What the learner can do after it. */
  goal: string;
  seconds: number;
  /** The YouTube video; null until it is uploaded. */
  youtubeId: string | null;
}
export interface CourseModule {
  title: string;
  lessons: CourseLesson[];
}
export interface Course {
  slug: string;
  title: string;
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
/** The lessons that can be watched. */
export const watchable = (c: Pick<Course, "modules">) => lessonsOf(c).filter((l) => l.youtubeId);
export const courseMinutes = (c: Pick<Course, "modules">) => Math.max(1, Math.round(lessonsOf(c).reduce((n, l) => n + l.seconds, 0) / 60));
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
