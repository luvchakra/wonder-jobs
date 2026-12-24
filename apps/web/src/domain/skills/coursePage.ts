import { interestLabel } from "./courseCatalogue";
import { lessonsOf, type Course } from "./courses";

/**
 * What a course's page says beyond its own entry (owner, 2026-12-24: "use as many features as you can from the Udemy
 * courses layout"): its series, what to know first, who it's for and related courses. All of it is worked out from the
 * courses themselves; nothing is made up for one that doesn't say.
 */
const SEASON = /^(.+?)\s+Season (\d+)$/;
/** "IAM Season 2" is IAM's second; a title without a season is its series' first. */
export function seasonOf(c: Pick<Course, "title">): { series: string; season: number } {
  const m = SEASON.exec(c.title);
  return m ? { series: m[1], season: Number(m[2]) } : { series: c.title, season: 1 };
}

/** Every season of the course's series, in order, itself included; empty for a course that stands alone. */
export function seriesOf(course: Course, courses: readonly Course[]): Course[] {
  const { series } = seasonOf(course);
  const all = courses.filter((c) => seasonOf(c).series === series).sort((a, b) => seasonOf(a).season - seasonOf(b).season);
  return all.length > 1 ? all : [];
}

export interface Requirement {
  text: string;
  /** The earlier season to take first. */
  course?: Course;
}
export function requirementsOf(course: Course, courses: readonly Course[]): Requirement[] {
  const { season } = seasonOf(course);
  const before = seriesOf(course, courses).filter((c) => seasonOf(c).season < season).at(-1);
  return [
    before ? { text: "Take this first, or know what it covers:", course: before } : { text: course.level === "beginner" ? "No earlier knowledge of the subject. It starts from the basics." : course.level === "intermediate" ? "The basics of the subject. This is an intermediate course." : "Working knowledge of the subject. This is an advanced course." },
    { text: "A phone, tablet or computer with an internet connection." },
  ];
}

export const whoFor = (c: Pick<Course, "level" | "interests">) => {
  const who = c.level === "beginner" ? "People starting out in" : c.level === "intermediate" ? "People who know the basics of" : "Experienced people in";
  return `${who} ${new Intl.ListFormat("en-GB").format(c.interests.map((i) => interestLabel(i)))}.`;
};

/** Courses nearest to this one, best first: those sharing its interests (its main one most), then its level. Its own series is left out. */
export function relatedCourses(course: Course, courses: readonly Course[], max = 8): Course[] {
  const series = new Set(seriesOf(course, courses).map((c) => c.slug));
  return courses
    .map((c, i) => {
      const shared = c.interests.filter((x) => course.interests.includes(x)).length;
      return { c, i, score: shared * 2 + (c.interests[0] === course.interests[0] ? 3 : 0) + (c.level === course.level ? 1 : 0), shared };
    })
    .filter((x) => x.c.slug !== course.slug && !series.has(x.c.slug) && x.shared > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map((x) => x.c);
}

/** "22 min", "1 hr 4 min". */
export function lengthOf(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} hr${min % 60 ? ` ${min % 60} min` : ""}`;
}
export const secondsOf = (lessons: readonly { seconds: number }[]) => lessons.reduce((n, l) => n + l.seconds, 0);
export const courseLength = (c: Pick<Course, "modules">) => lengthOf(secondsOf(lessonsOf(c)));
