import type { InterestId, Course } from "./courses";
import { courseFor, courseKind, lessonKey, lessonsOf } from "./courses";
import { INTERESTS, levelLabel } from "./courseCatalogue";
import type { LastLessons } from "./learningPath";
import { addDays, dayOf, type LearnDay } from "./learnLog";
import type { ShareLog } from "./sharing";
import type { StudyPack, TestEntry, TestId, TestStanding } from "./study";

/**
 * Skill Up's figures for the admin (owner, 2026-12-23: "bring all metrics to help me understand what's working best and
 * what can be improved"). Everything here is counted from what members did; the result holds counts only, never who.
 */
export interface MemberLearning {
  watched: string[];
  last: LastLessons;
  path: string[];
  paused: string[];
  /** Skills and certifications they saved to learn. */
  saved: string[];
  interests: InterestId[];
  results: Record<string, Partial<Record<TestId, TestStanding>>>;
  log: TestEntry[];
  asked: Record<string, [asked: number, right: number]>;
  certificates: { slug: string; at: string }[];
  days: Record<string, LearnDay>;
  /** Links they shared, and others' that they opened. */
  shares: ShareLog;
}
export const NOTHING_LEARNED: MemberLearning = { watched: [], last: {}, path: [], paused: [], saved: [], interests: [], results: {}, log: [], asked: {}, certificates: [], days: {}, shares: { sent: [], got: [] } };

/** A course as members see it, and whether any of them can open it. */
export type ListedCourse = Course & { open: boolean };

export const PERIODS = [7, 30, 90, 365] as const;
export type Period = (typeof PERIODS)[number];
export const readPeriod = (v: unknown): Period => PERIODS.find((p) => p === Number(v)) ?? 30;

/** Fewer learners than this say nothing about a course. */
export const ENOUGH = 5;
/** A learner away from a course this long has stopped, not paused for the evening. */
const STOPPED_DAYS = 7;

export interface PeriodFigures {
  learners: number;
  /** Learners who came on more than one day. */
  returning: number;
  opens: number;
  finished: number;
  minutes: number;
  tests: number;
  certificates: number;
}
export interface Bucket {
  from: string;
  to: string;
  learners: number;
  finished: number;
  minutes: number;
}
export type CourseHealth = "working" | "steady" | "improve" | "early" | "unopened";
export interface TestFigures {
  tried: number;
  passed: number;
  /** The average of each learner's best mark. */
  average: number | null;
}
export interface CourseFigures {
  slug: string;
  title: string;
  area: string;
  open: boolean;
  lessons: number;
  learners: number;
  finished: number;
  /** Finished, of those who started. */
  completion: number | null;
  /** The average share of the course its learners have done. */
  progress: number | null;
  minutes: number;
  onPath: number;
  /** On their path, not started. */
  waiting: number;
  paused: number;
  assessment: TestFigures;
  exam: TestFigures;
  certificates: number;
  health: CourseHealth;
}
export interface GroupFigures {
  name: string;
  courses: number;
  learners: number;
  completion: number | null;
  minutes: number;
}
export interface Finding {
  text: string;
  detail: string;
  /** The course it is about. */
  slug?: string;
  fix?: "course" | "tests" | "courses";
  /** It names a skill members saved. */
  wanted?: true;
}
export interface SkillUpAnalytics {
  days: Period;
  /** The first day of activity kept; null while there is none. */
  since: string | null;
  now: PeriodFigures;
  /** The same length of time before; null when it isn't fully recorded. */
  before: PeriodFigures | null;
  chart: Bucket[];
  funnel: { label: string; count: number }[];
  courses: CourseFigures[];
  groups: Record<"topic" | "level" | "format", GroupFigures[]>;
  working: Finding[];
  improve: Finding[];
  /** Skills members saved to learn that no course teaches; only those saved by two or more. */
  wanted: { key: string; count: number }[];
  interests: { key: string; count: number; courses: number }[];
  /** The period's links shared and opened, and what was shared most. */
  sharing: { shared: number; opened: number; top: { key: string; count: number }[] };
  /** Of the period's time: on a phone or tablet, and with the sound alone. */
  touch: number | null;
  audio: number | null;
}

const share = (part: number, whole: number) => (whole ? part / whole : null);
const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pc = (v: number) => `${Math.round(v * 100)}%`;
const slugOf = (key: string) => key.slice(0, key.indexOf("/"));

function daysBetween(m: MemberLearning, from: string, to: string) {
  return Object.entries(m.days).filter(([d]) => d >= from && d <= to);
}

function periodFigures(members: readonly MemberLearning[], from: string, to: string): PeriodFigures {
  const inside = (iso: string) => {
    const d = dayOf(new Date(iso));
    return d >= from && d <= to;
  };
  const out: PeriodFigures = { learners: 0, returning: 0, opens: 0, finished: 0, minutes: 0, tests: 0, certificates: 0 };
  let seconds = 0;
  for (const m of members) {
    const days = daysBetween(m, from, to);
    if (days.length) out.learners++;
    if (days.length > 1) out.returning++;
    for (const [, d] of days)
      for (const [opens, secs, done] of Object.values(d.lessons)) {
        out.opens += opens;
        seconds += secs;
        out.finished += done;
      }
    out.tests += m.log.filter((t) => inside(t.at)).length;
    out.certificates += m.certificates.filter((c) => inside(c.at)).length;
  }
  out.minutes = Math.round(seconds / 60);
  return out;
}

/** Every day between two, those with nothing included. */
export function dailyFigures(members: readonly MemberLearning[], from: string, to: string): { day: string; learners: number; finished: number; minutes: number }[] {
  const out = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const { learners, finished, minutes } = periodFigures(members, day, day);
    out.push({ day, learners, finished, minutes });
  }
  return out;
}

/** Days for a month or less, weeks beyond. */
function chartOf(members: readonly MemberLearning[], days: Period, today: string): Bucket[] {
  const step = days <= 30 ? 1 : 7;
  const n = Math.ceil(days / step);
  return Array.from({ length: n }, (_, i) => {
    const to = addDays(today, -step * (n - 1 - i));
    const from = addDays(to, 1 - step);
    const { learners, finished, minutes } = periodFigures(members, from, to);
    return { from, to, learners, finished, minutes };
  });
}

/** A member's record, looked up by course: worked out once, since every course asks. */
interface Index {
  seen: Set<string>;
  /** Courses started: a lesson opened or finished. */
  started: Set<string>;
  /** Every lesson opened on a recorded day: times opened and seconds spent. */
  opened: Map<string, [opens: number, seconds: number]>;
}
const indexes = new WeakMap<MemberLearning, Index>();
function indexOf(m: MemberLearning): Index {
  const kept = indexes.get(m);
  if (kept) return kept;
  const opened: Index["opened"] = new Map();
  for (const d of Object.values(m.days))
    for (const [k, [opens, seconds]] of Object.entries(d.lessons)) {
      const [a, b] = opened.get(k) ?? [0, 0];
      opened.set(k, [a + opens, b + seconds]);
    }
  const index = { seen: new Set(m.watched), started: new Set([...Object.keys(m.last), ...[...m.watched, ...opened.keys()].map(slugOf)]), opened };
  indexes.set(m, index);
  return index;
}
const started = (m: MemberLearning, slug: string) => indexOf(m).started.has(slug);
const doneIn = (m: MemberLearning, c: Course) => lessonsOf(c).filter((l) => indexOf(m).seen.has(lessonKey(c, l))).length;
const isFinished = (m: MemberLearning, c: Course) => doneIn(m, c) === lessonsOf(c).length;

function testFigures(members: readonly MemberLearning[], slug: string, test: TestId): TestFigures {
  const all = members.flatMap((m) => m.results[slug]?.[test] ?? []);
  return { tried: all.length, passed: all.filter((r) => r.passed).length, average: mean(all.map((r) => r.best / 100)) };
}
const secondsIn = (m: MemberLearning, slug: string) => [...indexOf(m).opened].reduce((n, [k, [, s]]) => n + (slugOf(k) === slug ? s : 0), 0);

function healthOf(c: Pick<CourseFigures, "learners" | "completion" | "exam" | "assessment">): CourseHealth {
  if (!c.learners) return "unopened";
  if (c.learners < ENOUGH) return "early";
  const failing = [c.exam, c.assessment].some((t) => t.tried >= ENOUGH && t.passed / t.tried < 0.5);
  if (failing || c.completion! < 0.2) return "improve";
  return c.completion! >= 0.5 ? "working" : "steady";
}

function courseFigures(c: ListedCourse, members: readonly MemberLearning[]): CourseFigures {
  const learners = members.filter((m) => started(m, c.slug));
  const finished = learners.filter((m) => isFinished(m, c)).length;
  const total = lessonsOf(c).length;
  const onPath = members.filter((m) => m.path.includes(c.slug));
  const row = {
    slug: c.slug,
    title: c.title,
    area: c.area,
    open: c.open,
    lessons: total,
    learners: learners.length,
    finished,
    completion: share(finished, learners.length),
    progress: total ? mean(learners.map((m) => doneIn(m, c) / total)) : null,
    minutes: Math.round(members.reduce((n, m) => n + secondsIn(m, c.slug), 0) / 60),
    onPath: onPath.length,
    waiting: onPath.filter((m) => !started(m, c.slug)).length,
    paused: members.filter((m) => m.paused.includes(c.slug)).length,
    assessment: testFigures(members, c.slug, "assessment"),
    exam: testFigures(members, c.slug, "exam"),
    certificates: members.filter((m) => m.certificates.some((x) => x.slug === c.slug)).length,
  };
  return { ...row, health: healthOf(row) };
}

function grouped(rows: readonly CourseFigures[], name: (r: CourseFigures) => string): GroupFigures[] {
  const names = [...new Set(rows.map(name))];
  return names
    .map((g) => {
      const list = rows.filter((r) => name(r) === g);
      const sum = (k: "learners" | "finished" | "minutes") => list.reduce((n, r) => n + r[k], 0);
      return { name: g, courses: list.length, learners: sum("learners"), completion: share(sum("finished"), sum("learners")), minutes: sum("minutes") };
    })
    .sort((a, b) => b.learners - a.learners);
}

export interface LessonFigures {
  id: string;
  title: string;
  seconds: number;
  /** Learners who got at least this far. */
  reached: number;
  finished: number;
  /** Left the course here over a week ago, unfinished. */
  stopped: number;
  opens: number;
  /** The average time a learner has spent on it; null while none is recorded. */
  spent: number | null;
}
function lessonFigures(c: Course, members: readonly MemberLearning[], now: Date): LessonFigures[] {
  const lessons = lessonsOf(c);
  const learners = members.filter((m) => started(m, c.slug));
  const quiet = new Date(now.getTime() - STOPPED_DAYS * 86_400_000).toISOString();
  const far = learners.map((m) => {
    const { seen, opened } = indexOf(m);
    return lessons.reduce((at, l, i) => (seen.has(lessonKey(c, l)) || opened.has(lessonKey(c, l)) || m.last[c.slug]?.lesson === l.id ? i : at), 0);
  });
  return lessons.map((l, i) => {
    const key = lessonKey(c, l);
    const spent = learners.map((m) => indexOf(m).opened.get(key)?.[1] ?? 0).filter(Boolean);
    return {
      id: l.id,
      title: l.title,
      seconds: l.seconds,
      reached: far.filter((f) => f >= i).length,
      finished: learners.filter((m) => indexOf(m).seen.has(key)).length,
      stopped: learners.filter((m) => m.last[c.slug]?.lesson === l.id && m.last[c.slug].at < quiet && !isFinished(m, c)).length,
      opens: learners.reduce((n, m) => n + (indexOf(m).opened.get(key)?.[0] ?? 0), 0),
      spent: mean(spent),
    };
  });
}

/** The lesson most learners leave at, when it's enough of them to be about the lesson. */
export function leavingPoint(lessons: readonly LessonFigures[]): { lesson: LessonFigures; of: number } | null {
  const of = lessons.reduce((n, l) => n + l.stopped, 0);
  const lesson = [...lessons].sort((a, b) => b.stopped - a.stopped)[0];
  return lesson && lesson.stopped >= 3 && lesson.stopped / of >= 0.4 ? { lesson, of } : null;
}

/** How many left a course unfinished over a week ago, and where most of them did. */
export function stoppedIn(c: Course, members: readonly MemberLearning[], at: Date): { stopped: number; leaving: LessonFigures | null } {
  const lessons = lessonFigures(c, members, at);
  return { stopped: lessons.reduce((n, l) => n + l.stopped, 0), leaving: leavingPoint(lessons)?.lesson ?? null };
}

const HARD = 0.4;
function hardQuestions(members: readonly MemberLearning[], slug: string): { test: TestId; id: string; asked: number; right: number }[] {
  const all = new Map<string, [number, number]>();
  for (const m of members)
    for (const [k, [n, r]] of Object.entries(m.asked)) {
      if (slugOf(k) !== slug) continue;
      const [a, b] = all.get(k) ?? [0, 0];
      all.set(k, [a + n, b + r]);
    }
  return [...all]
    .filter(([, [n]]) => n >= ENOUGH)
    .map(([k, [asked, r]]) => {
      const [, test, id] = k.split("/");
      return { test: test as TestId, id, asked, right: r / asked };
    })
    .sort((a, b) => a.right - b.right);
}

function findings(courses: readonly ListedCourse[], rows: readonly CourseFigures[], members: readonly MemberLearning[], o: { now: PeriodFigures; before: PeriodFigures | null; wanted: SkillUpAnalytics["wanted"]; at: Date }): Pick<SkillUpAnalytics, "working" | "improve"> {
  const working: (Finding & { weight: number })[] = [];
  const improve: (Finding & { weight: number })[] = [];
  for (const r of rows.filter((x) => x.learners >= ENOUGH)) {
    const course = courses.find((c) => c.slug === r.slug)!;
    if (r.completion! >= 0.5) working.push({ slug: r.slug, text: `${pc(r.completion!)} of learners finish ${r.title}`, detail: `${r.finished} of the ${r.learners} who started it.`, weight: r.learners * r.completion! });
    if (r.exam.tried >= ENOUGH && r.exam.passed / r.exam.tried >= 0.8) working.push({ slug: r.slug, text: `${r.title} prepares people for its exam`, detail: `${r.exam.passed} of ${r.exam.tried} passed.`, weight: r.exam.passed });
    const left = leavingPoint(lessonFigures(course, members, o.at));
    if (left) improve.push({ slug: r.slug, fix: "course", text: `Learners leave ${r.title} at lesson ${left.lesson.id}`, detail: `${left.lesson.stopped} of the ${left.of} who stopped were on “${left.lesson.title}”. Shorten it, or split it.`, weight: left.lesson.stopped * 3 });
    else if (r.completion! < 0.2) improve.push({ slug: r.slug, fix: "course", text: `Few learners finish ${r.title}`, detail: `${r.finished} of the ${r.learners} who started it. It has ${plural(r.lessons, "lesson")}.`, weight: r.learners });
    for (const [name, t] of [["exam", r.exam], ["final assessment", r.assessment]] as const)
      if (t.tried >= ENOUGH && t.passed / t.tried < 0.5) improve.push({ slug: r.slug, fix: "tests", text: `Most learners fail the ${name} of ${r.title}`, detail: `${t.passed} of ${t.tried} passed. See its hardest questions, or the pass mark.`, weight: t.tried * 2 });
    const hard = hardQuestions(members, r.slug).filter((q) => q.right < HARD);
    if (hard.length) improve.push({ slug: r.slug, text: `${plural(hard.length, "question")} in ${r.title} ${hard.length === 1 ? "is" : "are"} mostly answered wrong`, detail: "The lesson may not teach it, or the question may be unclear.", weight: hard.length });
  }
  for (const r of rows.filter((x) => x.open && x.waiting >= ENOUGH && x.waiting > x.learners)) improve.push({ slug: r.slug, text: `${r.title} is planned more than it's started`, detail: `${r.waiting} members have it on their learning path and haven't opened it.`, weight: r.waiting });
  const unopened = rows.filter((r) => r.open && !r.learners);
  if (unopened.length && unopened.length < rows.length) improve.push({ fix: "courses", text: `${plural(unopened.length, "open course")} ${unopened.length === 1 ? "hasn't" : "haven't"} been started by anyone`, detail: `${unopened.slice(0, 3).map((r) => r.title).join(", ")}${unopened.length > 3 ? ` and ${unopened.length - 3} more` : ""}. Move the ones that matter up the list.`, weight: 2 });
  if (o.wanted[0]) improve.push({ text: `Members want to learn ${o.wanted[0].key}, and no course teaches it`, detail: `${o.wanted[0].count} saved it as a skill to learn.`, wanted: true, weight: o.wanted[0].count });
  const { now, before } = o;
  if (before && Math.max(now.learners, before.learners) >= ENOUGH && before.learners) {
    const change = now.learners / before.learners - 1;
    const detail = `${now.learners} learning in this period, ${before.learners} in the one before.`;
    if (change >= 0.2) working.push({ text: `${pc(change)} more learners than before`, detail, weight: 100 });
    if (change <= -0.2) improve.push({ text: `${pc(-change)} fewer learners than before`, detail, weight: 100 });
  }
  if (now.learners >= ENOUGH && now.returning / now.learners >= 0.4) working.push({ text: "Learners come back", detail: `${now.returning} of ${now.learners} learned on more than one day.`, weight: 50 });
  const best = (list: (Finding & { weight: number })[]): Finding[] => list.sort((a, b) => b.weight - a.weight).slice(0, 8).map((f) => ({ text: f.text, detail: f.detail, ...(f.slug ? { slug: f.slug } : {}), ...(f.fix ? { fix: f.fix } : {}), ...(f.wanted ? { wanted: f.wanted } : {}) }));
  return { working: best(working), improve: best(improve) };
}

/** `accounts`: every member, whether or not they've opened Skill Up. */
function sharingOf(courses: readonly ListedCourse[], members: readonly MemberLearning[], from: string, to: string): SkillUpAnalytics["sharing"] {
  const inside = (iso: string) => {
    const d = dayOf(new Date(iso));
    return d >= from && d <= to;
  };
  const names = new Map(courses.flatMap((c) => [[c.slug, c.title] as const, ...lessonsOf(c).map((l) => [lessonKey(c, l), `${c.title}: ${l.id} ${l.title}`] as const)]));
  const sent = members.flatMap((m) => m.shares.sent.filter((s) => inside(s.at)));
  const counts = new Map<string, number>();
  for (const s of sent) counts.set(s.item, (counts.get(s.item) ?? 0) + 1);
  const top = [...counts].flatMap(([item, count]) => (names.has(item) ? [{ key: names.get(item)!, count }] : [])).sort((a, b) => b.count - a.count);
  return { shared: sent.length, opened: members.reduce((n, m) => n + m.shares.got.filter((s) => inside(s.at)).length, 0), top: top.slice(0, 8) };
}

export function skillUpAnalytics(courses: readonly ListedCourse[], members: readonly MemberLearning[], accounts: number, days: Period, at = new Date()): SkillUpAnalytics {
  const today = dayOf(at);
  const from = addDays(today, 1 - days);
  const since = members.flatMap((m) => Object.keys(m.days)).reduce<string | null>((a, d) => (!a || d < a ? d : a), null);
  const now = periodFigures(members, from, today);
  const beforeFrom = addDays(from, -days);
  const before = since && since <= beforeFrom ? periodFigures(members, beforeFrom, addDays(from, -1)) : null;
  const rows = courses.map((c) => courseFigures(c, members));
  const bySlug = new Map(courses.map((c) => [c.slug, c]));

  const wants = new Map<string, { key: string; count: number }>();
  for (const m of members)
    for (const s of new Set(m.saved.map((x) => x.trim()).filter(Boolean))) {
      const k = s.toLowerCase();
      wants.set(k, { key: wants.get(k)?.key ?? s, count: (wants.get(k)?.count ?? 0) + 1 });
    }
  const open = courses.filter((c) => c.open);
  // A skill only one person saved could be anything they typed, so it isn't shown.
  const wanted = [...wants.values()].filter((w) => w.count >= 2 && !courseFor(open, w.key)).sort((a, b) => b.count - a.count);

  const inPeriod = members.flatMap((m) => daysBetween(m, from, today).map(([, d]) => d));
  const seconds = inPeriod.reduce((n, d) => n + Object.values(d.lessons).reduce((a, [, s]) => a + s, 0), 0);
  const all = (f: (m: MemberLearning) => boolean) => members.filter(f).length;
  return {
    days,
    since,
    now,
    before,
    chart: chartOf(members, days, today),
    funnel: [
      { label: "Members", count: Math.max(accounts, members.length) },
      { label: "Started a course", count: all((m) => courses.some((c) => started(m, c.slug))) },
      { label: "Finished a lesson", count: all((m) => m.watched.some((k) => bySlug.has(slugOf(k)))) },
      { label: "Finished a course", count: all((m) => courses.some((c) => isFinished(m, c))) },
      { label: "Earned a certificate", count: all((m) => m.certificates.length > 0) },
    ],
    courses: rows,
    groups: {
      topic: grouped(rows, (r) => r.area),
      level: grouped(rows, (r) => levelLabel(bySlug.get(r.slug)!.level)),
      format: grouped(rows, (r) => (courseKind(bySlug.get(r.slug)!) === "watch" ? "Video" : "To read")),
    },
    ...findings(courses, rows, members, { now, before, wanted, at }),
    wanted: wanted.slice(0, 15),
    interests: INTERESTS.map((i) => ({ key: i.label, count: all((m) => m.interests.includes(i.id)), courses: open.filter((c) => c.interests.includes(i.id)).length }))
      .filter((i) => i.count)
      .sort((a, b) => b.count - a.count),
    sharing: sharingOf(courses, members, from, today),
    touch: share(inPeriod.reduce((n, d) => n + d.touch, 0), seconds),
    audio: share(inPeriod.reduce((n, d) => n + d.audio, 0), seconds),
  };
}

export interface CourseAnalytics {
  course: CourseFigures;
  lessons: LessonFigures[];
  /** The lesson most of those who stopped were on. */
  leaving: string | null;
  tests: (TestFigures & { test: TestId; label: string; /** Average minutes taken; null while none is recorded. */ minutes: number | null })[];
  /** Asked five times or more, the most missed first. `question` is null when the course's questions couldn't be read. */
  questions: { test: string; asked: number; right: number; question: string | null; lesson: string | null }[];
}
export const testLabel = (t: TestId) => (t === "exam" ? "Certification exam" : t === "assessment" ? "Final assessment" : `Module ${t.slice(5)} quiz`);

export function courseAnalytics(course: ListedCourse, members: readonly MemberLearning[], pack: StudyPack | null, at = new Date()): CourseAnalytics {
  const lessons = lessonFigures(course, members, at);
  const tests: TestId[] = [...course.modules.map((_, i) => `quiz-${i + 1}` as TestId), "assessment", "exam"];
  return {
    course: courseFigures(course, members),
    lessons,
    leaving: leavingPoint(lessons)?.lesson.id ?? null,
    tests: tests
      .map((test) => ({ test, label: testLabel(test), ...testFigures(members, course.slug, test), minutes: mean(members.flatMap((m) => m.log.filter((t) => t.slug === course.slug && t.test === test).map((t) => t.seconds / 60))) }))
      .filter((t) => t.tried),
    questions: hardQuestions(members, course.slug)
      .filter((q) => q.right < 0.7)
      .slice(0, 10)
      .map((q) => {
        const bank = pack && (q.test === "exam" ? pack.exam : q.test === "assessment" ? pack.assessment : (pack.quizzes[q.test.slice(5)] ?? []));
        const found = bank?.find((x) => x.id === q.id);
        return { test: testLabel(q.test), asked: q.asked, right: q.right, question: found?.q ?? null, lesson: found?.lesson ?? null };
      }),
  };
}
