import { dailyFigures, skillUpAnalytics, stoppedIn, type ListedCourse, type MemberLearning, type PeriodFigures } from "./analytics";
import { INTERESTS, levelLabel } from "./courseCatalogue";
import { courseKind } from "./courses";
import { addDays, dayOf } from "./learnLog";

/**
 * Skill Up's totals as the WonderApps dashboard reads them (owner, 2026-12-29: "all the useful data analytics from the
 * skills up courses that can help me improve this module and plan for future"). The figures are Admin → Courses →
 * Analytics' own (`skillUpAnalytics`), never counted a second way. Counts and course names only: nobody's id, name,
 * answer or words. The names here are the columns of the views in migration `skill_up_totals`: change both or neither.
 */
export interface SkillUpTotals {
  updated_at: string;
  /** The first day of daily activity kept; null while there is none. */
  recorded_from: string | null;
  periods: { days: number; span: "now" | "before"; learners: number; came_back: number; opens: number; lessons_finished: number; minutes: number; tests: number; certificates: number; touch_pct: number | null; audio_pct: number | null }[];
  by_day: { day: string; learners: number; lessons_finished: number; minutes: number }[];
  funnel: { step: number; label: string; members: number }[];
  courses: {
    slug: string;
    title: string;
    topic: string;
    level: string;
    format: "Video" | "To read";
    open: boolean;
    lessons: number;
    learners: number;
    finished: number;
    minutes: number;
    waiting: number;
    stopped: number;
    /** The lesson most of them left at, and how many did; null unless enough of them did (`leavingPoint`). */
    stop_lesson: string | null;
    stop_count: number | null;
    exam_tried: number;
    exam_passed: number;
    certificates: number;
    ratings: number;
    stars: number | null;
  }[];
  findings: { days: number; side: "working" | "improve"; place: number; text: string; detail: string }[];
  topics: { topic: string; interested: number; courses: number; requests: number }[];
  wanted: { name: string; members: number }[];
}

const TOTAL_PERIODS = [7, 30, 90] as const;
const MOST_DAYS = 90;
/** A saved skill is a member's own words, so it is named only when this many wrote the same. */
export const WANTED_BY = 3;
const plainName = (name: string) => name.length <= 60 && !/[@/]|\d{5}/.test(name);
const pct = (share: number | null) => (share === null ? null : Math.min(100, Math.round(share * 1000) / 10));

const period = (days: number, span: "now" | "before", f: PeriodFigures, touch: number | null, audio: number | null): SkillUpTotals["periods"][number] => ({
  days,
  span,
  learners: f.learners,
  came_back: f.returning,
  opens: f.opens,
  lessons_finished: f.finished,
  minutes: f.minutes,
  tests: f.tests,
  certificates: f.certificates,
  touch_pct: pct(touch),
  audio_pct: pct(audio),
});

export function skillUpTotals(o: {
  courses: readonly ListedCourse[];
  members: readonly MemberLearning[];
  accounts: number;
  /** By course. */
  ratings: ReadonlyMap<string, { count: number; average: number | null }>;
  /** The field of each open course request; null when none was chosen. */
  requests: readonly (string | null)[];
  at: Date;
}): SkillUpTotals {
  const { courses, members, at } = o;
  const each = TOTAL_PERIODS.map((days) => skillUpAnalytics(courses, members, o.accounts, days, at));
  // What isn't about a period is the same in each.
  const [v] = each;
  const today = dayOf(at);
  const oldest = addDays(today, 1 - MOST_DAYS);
  const bySlug = new Map(courses.map((c) => [c.slug, c]));

  const known = new Set<string>(INTERESTS.map((i) => i.id));
  const asked = new Map<string | null, number>();
  for (const f of o.requests) {
    const field = f && known.has(f) ? f : null;
    asked.set(field, (asked.get(field) ?? 0) + 1);
  }
  const interested = new Map(v.interests.map((i) => [i.key, i.count]));
  const topics = INTERESTS.map((i) => ({ topic: i.label, interested: interested.get(i.label) ?? 0, courses: courses.filter((c) => c.open && c.interests.includes(i.id)).length, requests: asked.get(i.id) ?? 0 })).filter((t) => t.interested || t.requests);
  if (asked.has(null)) topics.push({ topic: "No topic chosen", interested: 0, courses: 0, requests: asked.get(null)! });

  return {
    updated_at: at.toISOString(),
    recorded_from: v.since,
    periods: each.flatMap((a) => [period(a.days, "now", a.now, a.touch, a.audio), ...(a.before ? [period(a.days, "before", a.before, null, null)] : [])]),
    by_day: v.since ? dailyFigures(members, v.since > oldest ? v.since : oldest, today).map((d) => ({ day: d.day, learners: d.learners, lessons_finished: d.finished, minutes: d.minutes })) : [],
    funnel: v.funnel.map((f, i) => ({ step: i + 1, label: f.label, members: f.count })),
    courses: v.courses.map((c) => {
      const course = bySlug.get(c.slug)!;
      const { stopped, leaving } = stoppedIn(course, members, at);
      const rated = o.ratings.get(c.slug);
      return {
        slug: c.slug,
        title: c.title,
        topic: c.area,
        level: levelLabel(course.level),
        format: courseKind(course) === "watch" ? "Video" : "To read",
        open: c.open,
        lessons: c.lessons,
        learners: c.learners,
        finished: c.finished,
        minutes: c.minutes,
        waiting: c.waiting,
        stopped,
        stop_lesson: leaving && `${leaving.id} ${leaving.title}`,
        stop_count: leaving && leaving.stopped,
        exam_tried: c.exam.tried,
        exam_passed: c.exam.passed,
        certificates: c.certificates,
        ratings: rated?.count ?? 0,
        stars: rated?.average ?? null,
      };
    }),
    // The one naming a saved skill is left out: `wanted` says it, under its own rule.
    findings: each.flatMap((a) => (["working", "improve"] as const).flatMap((side) => a[side].filter((f) => !f.wanted).map((f, i) => ({ days: a.days, side, place: i + 1, text: f.text, detail: f.detail })))),
    topics,
    wanted: v.wanted.filter((w) => w.count >= WANTED_BY && plainName(w.key)).map((w) => ({ name: w.key, members: w.count })),
  };
}
