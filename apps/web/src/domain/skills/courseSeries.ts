import type { Course, CourseLevel } from "./courses";

/**
 * Courses on one topic, taught as a series (owner, 2026-12-24: "he should see the series cover photograph at the top, and
 * basic, intermediate, advanced, and other should be appearing as tabs"). A series is seen only on its courses' own
 * pages; everywhere else each course stays its own card.
 *
 * A new course joins by its slug: `<series>-season-2`, or `<series>-basics`, `-foundations`, `-fundamentals`,
 * `-intermediate` or `-advanced`, goes with every other course of that series. A course whose slug doesn't say so is named in
 * `courses`. A series not listed here still gets its tabs, with a plain cover in its area's colours; to give it a name and
 * a picture, add it here and to `scripts/series-covers.mjs`, then run that.
 */
export interface SeriesEntry {
  /** What its courses' slugs start with; also its cover's file name in `public/courses/series/`. */
  id: string;
  name: string;
  /** Its courses, in order, when their slugs don't share a start. */
  courses?: string[];
  /** A tab's name, by slug, for a second course at the same level. The others are named by their level. */
  tabs?: Record<string, string>;
}
export const COURSE_SERIES: readonly SeriesEntry[] = [
  { id: "iam", name: "Identity and Access Management" },
  { id: "identity-for-ai-agents", name: "Identity for AI Agents" },
  { id: "ai-automation", name: "AI Automation" },
  { id: "ai-governance", name: "AI Governance" },
  { id: "prompt-writing", name: "Prompt Writing", courses: ["prompt-writing-for-work", "advanced-prompt-writing"] },
  { id: "ai-app-security", name: "AI App Security", tabs: { "ai-app-security-season-2": "Agents and tools" } },
  { id: "cloud-security", name: "Cloud Security" },
  { id: "security-operations", name: "Security Operations" },
  { id: "dpdp-for-it-teams", name: "DPDP for IT Teams" },
  { id: "application-security", name: "Application Security", tabs: { "application-security-season-3": "Architecture" } },
  { id: "sql-for-data-analysis", name: "SQL for Data Analysis" },
  { id: "python-for-data-analysis", name: "Python for Data Analysis" },
  { id: "spreadsheet-skills", name: "Spreadsheet Skills" },
  { id: "quantum", name: "Quantum Computing", courses: ["quantum-computing-basics", "quantum-programming", "quantum-gates-and-entanglement"], tabs: { "quantum-programming": "Programming" } },
];

const PLACE = /-(season-(\d+)|basics|foundations|fundamentals|intermediate|advanced)$/;

/** The series a slug belongs to, and its place there. A course on its own is a series of one. */
export function placeOf(slug: string): { id: string; place: number; entry?: SeriesEntry } {
  const named = COURSE_SERIES.find((s) => s.courses?.includes(slug));
  if (named) return { id: named.id, place: named.courses!.indexOf(slug) + 1, entry: named };
  const m = PLACE.exec(slug);
  const id = m ? slug.slice(0, m.index) : slug;
  const listed = COURSE_SERIES.find((s) => s.id === id);
  return { id, place: m?.[2] ? Number(m[2]) : m?.[1] === "intermediate" ? 2 : m?.[1] === "advanced" ? 3 : 1, entry: listed };
}

/** Every course of the series, in order, itself included, out of those this member sees; empty when that leaves only this one. */
export function seriesOf(course: Pick<Course, "slug">, courses: readonly Course[]): Course[] {
  const { id } = placeOf(course.slug);
  const all = courses.map((c) => ({ c, at: placeOf(c.slug) })).filter((x) => x.at.id === id);
  return all.length > 1 ? all.sort((a, b) => a.at.place - b.at.place).map((x) => x.c) : [];
}

export interface CourseSeries {
  id: string;
  name: string;
  /** Its picture, for a wide screen and for a phone; none for a series nobody has drawn yet. */
  cover?: { wide: string; phone: string };
  tabs: { course: Course; label: string }[];
}
const LEVEL_TAB: Record<CourseLevel, string> = { beginner: "Basic", intermediate: "Intermediate", advanced: "Advanced" };

/** The series as its courses' pages show it; none for a course that stands alone for this member. */
export function courseSeries(course: Pick<Course, "slug">, courses: readonly Course[]): CourseSeries | undefined {
  const all = seriesOf(course, courses);
  if (!all.length) return undefined;
  const { id, entry } = placeOf(course.slug);
  const used = new Map<string, number>();
  const tabs = all.map((c) => {
    const name = entry?.tabs?.[c.slug] ?? LEVEL_TAB[c.level];
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    return { course: c, label: n > 1 ? `${name} ${n}` : name };
  });
  return {
    id,
    name: entry?.name ?? all[0].title.replace(/\s+(Season \d+|Basics|Foundations|Fundamentals|Intermediate|Advanced)$/, ""),
    ...(entry ? { cover: { wide: `/courses/series/${id}.webp`, phone: `/courses/series/${id}-phone.webp` } } : {}),
    tabs,
  };
}
