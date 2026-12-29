import { courseMinutes, courseProgress, lessonKey, lessonsOf, type Course, type CourseLesson } from "./courses";
import { startOf } from "./sharing";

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
  /** A video's: the second it was left at. None when it's to start at its beginning. */
  seconds?: number;
}
/** The lesson last opened in each course, by the course's slug. */
export type LastLessons = Record<string, LastLesson>;

export const MAX_PATH = 50;

export interface MyLearning {
  /** Started, not finished and not paused, the one opened last first. */
  taking: Course[];
  /** Finished: every lesson watched or read. */
  done: Course[];
  /** The member's path, in their order. A course that isn't open to them any more is left out. */
  path: Course[];
  /** The course the path plays next: the first in order that isn't finished or paused. */
  next: Course | undefined;
}

export function myLearning(courses: readonly Course[], o: { path: readonly string[]; last: LastLessons; watched: readonly string[]; paused?: readonly string[] }): MyLearning {
  const all = courses.map((c) => ({ c, p: courseProgress(c, o.watched), at: o.last[c.slug]?.at ?? "" }));
  const taking = all
    .filter((x) => x.p.next && (x.p.watched || x.at) && !o.paused?.includes(x.c.slug))
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((x) => x.c);
  const done = all.filter((x) => !x.p.next).map((x) => x.c);
  const path = o.path.map((slug) => courses.find((c) => c.slug === slug)).filter((c) => c !== undefined);
  return { taking, done, path, next: nextOnPath(path, o) };
}

/** The first course on the path that isn't finished, paused or still to be bought; after a course, the next such one, then any skipped before it. */
export function nextOnPath(path: readonly Course[], o: { watched: readonly string[]; paused?: readonly string[] }, after?: string): Course | undefined {
  const at = path.findIndex((c) => c.slug === after) + 1;
  return [...path.slice(at), ...path.slice(0, at)].find((c) => c.slug !== after && !c.locked && !o.paused?.includes(c.slug) && courseProgress(c, o.watched).next);
}

/** How far through the whole path: lessons done, of how many, and the minutes left. */
export function pathProgress(path: readonly Course[], watched: readonly string[]): { watched: number; total: number; minutesLeft: number } {
  const seen = new Set(watched);
  const left = path.flatMap((c) => lessonsOf(c).filter((l) => !seen.has(lessonKey(c, l))));
  const total = path.reduce((n, c) => n + lessonsOf(c).length, 0);
  return { watched: total - left.length, total, minutesLeft: left.length ? courseMinutes({ modules: [{ title: "", lessons: left }] }) : 0 };
}

/** The second this lesson's video carries on at; 0 for its beginning, also when it was left at another lesson or the video is shorter now. */
export const placeIn = (lesson: CourseLesson, last: LastLesson | undefined): number => (last?.lesson === lesson.id ? startOf(last.seconds, lesson) : 0);

/** Where to carry on: the video left part-way, also one watched before; else the lesson last opened if it isn't finished, else the next unfinished one after it, else the first unfinished. */
export function resumeLesson(course: Course, last: LastLesson | undefined, watched: readonly string[]): CourseLesson | undefined {
  const lessons = lessonsOf(course);
  const partway = lessons.find((l) => placeIn(l, last));
  if (partway) return partway;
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
