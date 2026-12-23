import { courseProgress, lessonKey, lessonsOf, type Course, type CourseLesson } from "./courses";

/**
 * A member's own learning path, and the courses they're taking (owner, 2026-12-23: "my own learning path, and then the
 * courses that I'm taking … visible upfront for the user to continue their learning"). The path is only what the member
 * added, in their order; a course is being taken from the first lesson they play, not only once one is finished.
 */
export interface LastLesson {
  /** The lesson last opened. */
  lesson: string;
  /** When, as an ISO date. */
  at: string;
}
/** The lesson last opened in each course, by the course's slug. */
export type LastLessons = Record<string, LastLesson>;

export const MAX_PATH = 50;

export interface MyLearning {
  /** Started and not finished, the one opened last first. */
  taking: Course[];
  /** Finished: every lesson watched or read. */
  done: Course[];
  /** The member's path, in their order. A course that isn't open to them any more is left out. */
  path: Course[];
  /** What to open now: the course opened last, or else the first on the path that isn't finished. */
  current: Course | undefined;
}

export function myLearning(courses: readonly Course[], o: { path: readonly string[]; last: LastLessons; watched: readonly string[] }): MyLearning {
  const all = courses.map((c) => ({ c, p: courseProgress(c, o.watched), at: o.last[c.slug]?.at ?? "" }));
  const taking = all
    .filter((x) => x.p.next && (x.p.watched || x.at))
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((x) => x.c);
  const done = all.filter((x) => !x.p.next).map((x) => x.c);
  const path = o.path.map((slug) => courses.find((c) => c.slug === slug)).filter((c) => c !== undefined);
  return { taking, done, path, current: taking[0] ?? path.find((c) => !done.includes(c)) };
}

/** Where to carry on: the lesson last opened if it isn't finished, else the next unfinished one after it, else the first unfinished. */
export function resumeLesson(course: Course, last: LastLesson | undefined, watched: readonly string[]): CourseLesson | undefined {
  const lessons = lessonsOf(course);
  const at = Math.max(0, lessons.findIndex((l) => l.id === last?.lesson));
  const left = (l: CourseLesson) => !watched.includes(lessonKey(course, l));
  return lessons.slice(at).find(left) ?? lessons.find(left);
}

/** Adds a course at the end of the path, or takes it off. */
export function togglePath(path: readonly string[], slug: string): string[] {
  return path.includes(slug) ? path.filter((s) => s !== slug) : [...path, slug].slice(0, MAX_PATH);
}

/** Moves a course before or after its neighbour among `shown` (the courses listed), so one the member can't see is never in the way. */
export function moveInPath(path: readonly string[], shown: readonly string[], slug: string, by: 1 | -1): string[] {
  const other = shown[shown.indexOf(slug) + by];
  if (!other || !shown.includes(slug)) return [...path];
  return path.map((s) => (s === slug ? other : s === other ? slug : s));
}
