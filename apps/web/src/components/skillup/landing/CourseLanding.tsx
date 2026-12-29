"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Atom, Award, BookOpen, Captions, Check, ChevronDown, ChevronRight, CircleCheck, ClipboardList, Download, GraduationCap, Headphones, Layers, ListChecks, Lock, Minus, MonitorSmartphone, PencilLine, Play, PlayCircle, Plus, Share2, type LucideIcon } from "lucide-react";
import { clock, courseKind, lessonKey, lessonsOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import { interestLabel, levelLabel } from "@/domain/skills/courseCatalogue";
import { courseLength, lengthOf, relatedCourses, requirementsOf, secondsOf, whoFor } from "@/domain/skills/coursePage";
import { courseSeries, type CourseSeries } from "@/domain/skills/courseSeries";
import { testOn, type StudyView } from "@/domain/skills/study";
import { Button } from "@/components/common/Button";
import { CourseCommunity } from "@/components/network/related";
import { BuyCourse, MyCoursePurchase } from "@/components/skillup/BuyCourse";
import { CourseCard, CourseCover, CourseRail } from "@/components/skillup/CourseCard";
import { courseHref, usePath, useWatched } from "@/components/skillup/Courses";
import { CourseHandsOn, hasHandsOn } from "@/components/skillup/handson/CourseHandsOn";
import { PathButton } from "@/components/skillup/PathButton";
import { Price } from "@/components/skillup/Price";
import { courseShare } from "@/components/skillup/share";
import { CourseAids, CourseResources, FinishStudy, ModuleStudy } from "@/components/skillup/study/CourseStudy";
import { useCareerStore } from "@/store/career";
import { cn } from "@/lib/cn";
import { CourseReviews, Stars } from "./CourseReviews";
import { SeriesHeader } from "./SeriesHeader";
import { useReviews } from "./useReviews";

const topicHref = (id: string) => `/app/skill-up?topic=${id}`;
const H2 = "text-[20px] font-semibold tracking-tight text-ink";
const MORE = "inline-flex min-h-11 items-center gap-1 text-[13.5px] font-semibold text-brand-600 hover:underline";

export interface LandingProps {
  course: Course;
  courses: Course[];
  study: StudyView | null;
  /** Why the quizzes and files aren't there, when they couldn't be read. */
  studyError?: string;
  /** Where Start or Continue goes; none when nothing is open to them. */
  resume?: CourseLesson;
  started: boolean;
  coupon?: string;
  /** Their progress, once they have some. */
  progress: React.ReactNode;
  /** The admin's note on who sees the course. */
  note: React.ReactNode;
  closed: (l: CourseLesson) => boolean;
  onOpen: (l: CourseLesson) => void;
  onShare?: () => void;
}

/**
 * A course's page before its lessons (owner, 2026-12-24, with six pictures of Udemy's: "take all the features that are
 * applicable"): what it is and what it teaches on the left, the preview and Start in a card that stays in view on the
 * right (on a phone, as in his picture of Udemy's app: the preview, the title, then Start, one column; one of a series has the series' cover and tabs first), then its content, requirements, series, related courses and reviews. Everything on it is the course's own or
 * counted from members; there are no badges, countdowns or numbers of ours.
 */
export function CourseLanding(p: LandingProps) {
  const series = courseSeries(p.course, p.courses);
  return (
    <>
      <div className="mb-1 flex items-center justify-between lg:hidden">
        <Link href="/app/skill-up" className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Skill Up
        </Link>
        {p.onShare && (
          <button type="button" onClick={p.onShare} aria-label="Share course" className="-mr-2.5 grid size-11 place-items-center rounded-full text-ink-2 hover:bg-bg-soft">
            <Share2 className="size-5" aria-hidden />
          </button>
        )}
      </div>
      {series && <SeriesHeader course={p.course} series={series} />}
      <About {...p} series={series} />
    </>
  );
}

function About(p: LandingProps & { series: CourseSeries | undefined }) {
  const { course, courses, series } = p;
  const { reviews, reload } = useReviews(course.slug);
  const lessons = lessonsOf(course);
  const kind = courseKind(course);
  const main = course.interests[0];
  const related = relatedCourses(course, courses);
  const listed = new Set([course.slug, ...(series?.tabs.map((t) => t.course.slug) ?? []), ...related.map((c) => c.slug)]);
  const more = courses.filter((c) => c.area === course.area && !listed.has(c.slug));
  const facts: [string, string][] = [
    [String(lessons.length), lessons.length === 1 ? "lesson" : "lessons"],
    [courseLength(course), { read: "to read", watch: "of video", both: "to watch and read" }[kind]],
    [levelLabel(course.level), "level"],
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_356px] lg:grid-rows-[auto_1fr_auto] lg:gap-x-6">
      <div className="lg:hidden">
        <div className="overflow-hidden rounded-[12px]">
          <Preview {...p} />
        </div>
      </div>
      <header className="pt-4 lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:rounded-t-[18px] lg:bg-[#17181f] lg:px-8 lg:pb-14 lg:pr-[404px] lg:pt-8 lg:text-white">
        <nav aria-label="Breadcrumb" className="max-lg:hidden">
          <ol className="flex flex-wrap items-center gap-x-1.5 text-[13px] font-semibold text-[#cfc4ff]">
            <li>
              <Link href="/app/skill-up" className="inline-flex min-h-8 items-center hover:underline">
                Skill Up
              </Link>
            </li>
            {main && (
              <li className="flex items-center gap-1.5">
                <ChevronRight className="size-3.5 text-white/60" aria-hidden />
                <Link href={topicHref(main)} className="inline-flex min-h-8 items-center hover:underline">
                  {interestLabel(main)}
                </Link>
              </li>
            )}
          </ol>
        </nav>
        <h1 className="text-[24px] font-semibold leading-tight tracking-tight text-ink lg:mt-2 lg:text-[32px] lg:!text-white">{course.title}</h1>
        <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-ink-3 lg:mt-2 lg:text-[17px] lg:text-white/90">{course.summary}</p>
        {!!reviews?.average && (
          <a href="#reviews" className="mt-3 inline-flex min-h-8 flex-wrap items-center gap-2 text-[14px] font-semibold text-[#8f5207] hover:underline lg:text-[#f6c667] lg:[&_svg]:!text-[#f6c667]">
            {reviews.average.toFixed(1)} <Stars value={reviews.average} />
            <span className="font-normal text-ink-3 lg:text-[#cfc4ff]">
              ({reviews.count.toLocaleString("en-IN")} {reviews.count === 1 ? "rating" : "ratings"})
            </span>
          </a>
        )}
        <p className="mt-2 text-[13.5px] text-ink-2 lg:hidden">
          {reviews?.learners ? `${reviews.learners.toLocaleString("en-IN")} learners · ` : ""}
          {levelLabel(course.level)} · {lessons.length} lessons · {courseLength(course)}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2 lg:mt-3 lg:text-white/85">
          <span>Created by WonderWorks</span>
          <span className="inline-flex items-center gap-1.5">
            <Captions className="size-4" aria-hidden /> {kind === "read" ? "English" : "English, with captions"}
          </span>
        </p>
      </header>

      <aside aria-label="Take this course" className="z-10 pt-4 lg:sticky lg:top-[calc(1.25rem+var(--tabs,0px))] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mr-6 lg:self-start lg:pt-8">
        <CourseOfferCard {...p} />
      </aside>

      <div className="flex min-w-0 flex-col gap-9 pt-6 lg:col-start-1 lg:row-start-2 lg:pt-0">
        {/* Over the band's lower edge, as a strip of facts; a phone has them under the title. */}
        <dl className="relative -mt-9 ml-8 flex flex-wrap divide-x divide-line rounded-[14px] border border-line bg-surface py-3 shadow-sm max-lg:hidden">
          {!!reviews?.average && <Fact value={reviews.average.toFixed(1)} label={reviews.count === 1 ? "1 rating" : `${reviews.count.toLocaleString("en-IN")} ratings`} />}
          {!!reviews?.learners && <Fact value={reviews.learners.toLocaleString("en-IN")} label="learners" />}
          {facts.map(([value, label]) => (
            <Fact key={label} value={value} label={label} />
          ))}
        </dl>
        {p.note && <div className="max-lg:-order-3">{p.note}</div>}
        <WhatYouLearn lessons={lessons} />
        <section aria-labelledby="topics-title">
          <h2 id="topics-title" className={H2}>
            Explore related topics
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {course.interests.map((i) => (
              <li key={i}>
                <Link href={topicHref(i)} className="inline-flex min-h-10 items-center rounded-[10px] border border-line-strong bg-surface px-3.5 text-[13.5px] font-semibold text-ink hover:bg-bg-soft">
                  {interestLabel(i)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <Includes course={course} study={p.study} kind={kind} />
        <Content {...p} />
        {/* The course's own material is here too, so none of it waits behind a lesson (owner, 2026-12-24: "don't remove any content"). */}
        <CourseHandsOn course={course} />
        {p.study && <CourseResources course={course} study={p.study} />}
        {!course.locked && <CourseAids told course={course} study={p.study} />}
        <section aria-labelledby="requirements-title">
          <h2 id="requirements-title" className={H2}>
            Requirements
          </h2>
          <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-snug text-ink-2">
            {requirementsOf(course, courses).map((r) => (
              <li key={r.text}>
                {r.text}{" "}
                {r.course && (
                  <Link href={courseHref(r.course)} className="font-semibold text-brand-600 underline">
                    {r.course.title}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
        <Description course={course} kind={kind} />
        {series && <Series course={course} series={series} />}
        {related.length > 0 && <Related courses={related} />}
        <section aria-labelledby="maker-title">
          <h2 id="maker-title" className={H2}>
            Instructor
          </h2>
          <div className="mt-3 flex items-center gap-4">
            <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
              <GraduationCap className="size-8" />
            </span>
            <div>
              <p className="text-[16px] font-semibold text-ink">WonderWorks</p>
              <p className="text-[13.5px] text-ink-3">
                {courses.length} courses · {courses.reduce((n, c) => n + lessonsOf(c).length, 0).toLocaleString("en-IN")} lessons
              </p>
            </div>
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-ink-2">Short, practical courses for work, made by WonderWorks.{kind !== "read" && " The narration is computer-generated."}</p>
        </section>
        {reviews ? <CourseReviews course={course} reviews={reviews} reload={reload} /> : reviews === null && <p className="text-[14px] text-ink-3">The reviews couldn&apos;t be loaded just now.</p>}
        <CourseCommunity course={course} attach={course.limited ? undefined : { page: courseShare(course).url, title: course.title }} />
      </div>
      {more.length > 0 && (
        <div className="mt-10 min-w-0 lg:col-span-2 lg:col-start-1 lg:row-start-3">
          <CourseRail title={`More in ${course.area}`}>
            {more.map((c) => (
              <CourseCard key={c.slug} course={c} />
            ))}
          </CourseRail>
        </div>
      )}
    </div>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-[92px] flex-1 flex-col-reverse items-center px-3 text-center">
      <dt className="text-[12.5px] text-ink-3">{label}</dt>
      <dd className="text-[16px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

/** The course's picture, which opens it. */
function Preview({ course, resume, started, onOpen }: Pick<LandingProps, "course" | "resume" | "started" | "onOpen">) {
  if (!resume) return <CourseCover course={course} />;
  return (
    <button type="button" onClick={() => onOpen(resume)} aria-label={`${started ? "Continue" : "Preview"} ${course.title}`} className="group relative block w-full">
      <CourseCover course={course} />
      <span aria-hidden className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black/85 via-black/20 to-transparent">
        <span className="grid size-16 place-items-center rounded-full bg-white text-[#17181f] shadow-lg transition-transform group-hover:scale-105 motion-reduce:transition-none">{resume.written ? <BookOpen className="size-7" /> : <Play className="ml-1 size-7" fill="currentColor" />}</span>
        <span className="absolute inset-x-0 bottom-3 text-center text-[15px] font-semibold text-white">{started ? "Continue this course" : "Preview this course"}</span>
      </span>
    </button>
  );
}

/** The preview, the price and the one press that opens the course; it stays in view beside the page from 1024px. */
function CourseOfferCard({ course, resume, started, coupon, progress, onOpen, onShare }: LandingProps) {
  const buying = !!course.offer && !course.bought && !!course.locked;
  const first = resume;
  return (
    <div className="lg:overflow-hidden lg:rounded-[16px] lg:border lg:border-line lg:bg-surface lg:shadow-lg">
      <div className="max-lg:hidden">
        <Preview course={course} resume={resume} started={started} onOpen={onOpen} />
      </div>
      <div className="flex flex-col gap-3 lg:p-5">
        {buying && course.offer ? (
          <BuyCourse bare course={course} offer={course.offer} code={coupon} />
        ) : (
          <>
            {!course.bought && !course.charged && !started && <p className="text-[26px] font-semibold leading-tight text-ink">Free</p>}
            {started && progress}
            {first && (
              <Button full size="lg" onClick={() => onOpen(first)}>
                {started ? `Continue: lesson ${first.id}` : "Start course"}
              </Button>
            )}
          </>
        )}
        <PathButton course={course} className="w-full" />
        {course.bought && <MyCoursePurchase slug={course.slug} />}
      </div>
      {onShare && (
        <button type="button" onClick={onShare} className="flex min-h-12 w-full items-center justify-center gap-2 border-t border-line bg-bg-soft text-[14px] max-lg:hidden font-semibold text-ink hover:text-brand-700">
          <Share2 className="size-4" aria-hidden /> Share course
        </button>
      )}
    </div>
  );
}

const FIRST_GOALS = 6;
function WhatYouLearn({ lessons }: { lessons: CourseLesson[] }) {
  const [all, setAll] = useState(false);
  const fold = lessons.length > FIRST_GOALS;
  const shown = fold && !all ? lessons.slice(0, FIRST_GOALS) : lessons;
  return (
    <section aria-labelledby="learn-title" className="max-lg:-order-2 lg:rounded-[16px] lg:border lg:border-line lg:bg-surface lg:p-6">
      <h2 id="learn-title" className={H2}>
        What you&apos;ll learn
      </h2>
      <ul className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:mt-4">
        {shown.map((l, i) => (
          <li key={l.id} className={cn("flex gap-3 text-[14px] leading-snug text-ink-2", fold && !all && i > 3 && "max-sm:hidden")}>
            <Check className="mt-0.5 size-4 shrink-0 text-ink" aria-hidden />
            {l.goal}
          </li>
        ))}
      </ul>
      {fold && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={cn(MORE, "mt-2")}>
          {all ? "Show less" : "Show more"} <ChevronDown className={cn("size-4", all && "rotate-180")} aria-hidden />
        </button>
      )}
    </section>
  );
}

/** Only what the course really has; its quizzes and files are counted from what was published. */
function Includes({ course, study, kind }: { course: Course; study: StudyView | null; kind: ReturnType<typeof courseKind> }) {
  const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
  const quizzes = study && testOn("quiz-1", course.slug, study.rules) ? study.quizzes.length : 0;
  const exam = !!study && study.rules && testOn("exam", course.slug, study.rules);
  const files = study?.files.filter((f) => !f.name.endsWith(".zip")).length ?? 0;
  const rows: [LucideIcon, string][] = [
    ...(kind === "read" ? [] : [[PlayCircle, `${lengthOf(secondsOf(lessonsOf(course).filter((l) => !l.written)))} of on-demand video`] as [LucideIcon, string]]),
    ...(kind === "watch" ? [] : [[BookOpen, `${lengthOf(secondsOf(lessonsOf(course).filter((l) => l.written)))} of reading`] as [LucideIcon, string]]),
    ...(quizzes ? [[ListChecks, many(quizzes, "quiz", "quizzes")] as [LucideIcon, string]] : []),
    ...(study?.assignments.length ? [[PencilLine, many(study.assignments.length, "assignment", "assignments")] as [LucideIcon, string]] : []),
    ...(files ? [[Download, many(files, "downloadable resource", "downloadable resources")] as [LucideIcon, string]] : []),
    ...(study?.terms.length && !course.locked ? [[Layers, many(study.terms.length, "flashcard", "flashcards")] as [LucideIcon, string]] : []),
    ...(hasHandsOn(course.slug) ? [[Atom, "Hands-on practice"] as [LucideIcon, string]] : []),
    ...(study?.assessmentQuestions && testOn("assessment", course.slug, study.rules) ? [[ClipboardList, exam ? "Final assessment and certification exam" : "Final assessment"] as [LucideIcon, string]] : []),
    ...(exam ? [[Award, "Certificate of completion"] as [LucideIcon, string]] : []),
    ...(kind === "read" ? [] : ([[Captions, "Captions in English"], [Headphones, "Audio-only listening"]] as [LucideIcon, string][])),
    [MonitorSmartphone, "Phone, tablet and computer"],
  ];
  return (
    <section aria-labelledby="includes-title">
      <h2 id="includes-title" className={H2}>
        This course includes
      </h2>
      <ul className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {rows.map(([Icon, text]) => (
          <li key={text} className="flex items-center gap-3 text-[14px] text-ink-2">
            <Icon className="size-[18px] shrink-0 text-ink-3" aria-hidden /> {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every module as a section that folds, the first open; pressing a lesson opens it. */
function Content({ course, study, studyError, closed, onOpen }: LandingProps) {
  const watched = useWatched();
  const modules = course.modules.map((m, i) => ({ ...m, i })).filter((m) => m.lessons.length);
  const [open, setOpen] = useState<number[]>(() => (modules[0] ? [modules[0].i] : []));
  const all = open.length === modules.length;
  const lessons = lessonsOf(course);
  return (
    <section aria-labelledby="content-title" className="max-lg:-order-1">
      <h2 id="content-title" className={H2}>
        Course content
      </h2>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-[13.5px] text-ink-3">
          {modules.length} {modules.length === 1 ? "section" : "sections"} · {lessons.length} lessons · {courseLength(course)} in all
        </p>
        <button type="button" onClick={() => setOpen(all ? [] : modules.map((m) => m.i))} className={MORE}>
          {all ? "Collapse all sections" : "Expand all sections"}
        </button>
      </div>
      <div className="mt-1 divide-y divide-line overflow-hidden border-y border-line lg:rounded-[14px] lg:border-x lg:bg-surface">
        {modules.map((m) => {
          const on = open.includes(m.i);
          return (
            <section key={m.i} aria-label={m.title}>
              <h3>
                <button type="button" aria-expanded={on} aria-controls={`section-${m.i}`} onClick={() => setOpen(on ? open.filter((x) => x !== m.i) : [...open, m.i])} className="flex min-h-14 w-full items-center gap-3 py-2 text-left lg:bg-bg-soft lg:px-4">
                  <ChevronDown className={cn("size-4 shrink-0 text-ink-2 transition-transform motion-reduce:transition-none max-lg:hidden", on && "rotate-180")} aria-hidden />
                  <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-ink">
                    <span className="lg:hidden">Section {m.i + 1} · </span>
                    {m.title}
                  </span>
                  <span className="shrink-0 text-[12.5px] text-ink-3 max-lg:hidden">
                    {m.lessons.length} {m.lessons.length === 1 ? "lesson" : "lessons"} · {lengthOf(secondsOf(m.lessons))}
                  </span>
                  <span aria-hidden className="grid size-6 shrink-0 place-items-center text-brand-600 lg:hidden">
                    {on ? <Minus className="size-5" /> : <Plus className="size-5" />}
                  </span>
                </button>
              </h3>
              <ul id={`section-${m.i}`} hidden={!on} className="border-t border-line [&>li:first-child]:border-t-0">
                {m.lessons.map((l, n) => {
                  const shut = closed(l);
                  const seen = watched.includes(lessonKey(course, l));
                  const Icon = seen ? CircleCheck : shut ? Lock : l.written ? BookOpen : PlayCircle;
                  return (
                    <li key={l.id} className="border-t border-line">
                      <button type="button" onClick={() => (shut ? document.getElementById("buy")?.scrollIntoView({ block: "center" }) : onOpen(l))} className="group flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-bg-soft lg:px-4">
                        <span aria-hidden className="w-5 shrink-0 text-center text-[14px] tabular-nums text-ink-2 lg:hidden">
                          {n + 1}
                        </span>
                        <Icon className={cn("size-[18px] shrink-0 max-lg:order-last max-lg:size-6", !seen && !shut && "max-lg:text-brand-600", seen ? "text-success-600" : "text-ink-3")} aria-label={seen ? (l.written ? "Read" : "Watched") : shut ? "Opens when you buy the course" : undefined} aria-hidden={!seen && !shut} />
                        <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink">
                          {l.title}
                          <span className="mt-0.5 block text-[12.5px] text-ink-3 lg:hidden">
                            {l.written ? "Reading" : "Video"} · {clock(l.seconds)} min{!l.written && " · CC"}
                          </span>
                        </span>
                        {!shut && <span className="shrink-0 text-[13px] font-semibold text-brand-600 group-hover:underline max-lg:hidden">{course.locked ? "Preview" : l.written ? "Read" : "Play"}</span>}
                        <span className="w-10 shrink-0 text-right text-[12.5px] tabular-nums text-ink-3 max-lg:hidden">{clock(l.seconds)}</span>
                      </button>
                    </li>
                  );
                })}
                {study && <ModuleStudy slim course={course} module={m.i + 1} study={study} />}
              </ul>
            </section>
          );
        })}
        {study && <FinishStudy slim course={course} study={study} />}
        {studyError && <p className="py-3 text-[13px] text-ink-3 lg:px-4">{studyError}</p>}
      </div>
    </section>
  );
}

const FIRST_SKILLS = 8;
function Description({ course, kind }: { course: Course; kind: ReturnType<typeof courseKind> }) {
  const [all, setAll] = useState(false);
  const skills = all ? course.skills : course.skills.slice(0, FIRST_SKILLS);
  return (
    <section aria-labelledby="description-title">
      <h2 id="description-title" className={H2}>
        Description
      </h2>
      <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
        {course.summary} It has {lessonsOf(course).length} short lessons to {{ read: "read", watch: "watch", both: "watch or read" }[kind]}, in your own time and order. People and companies in the examples are invented.
      </p>
      <h3 className="mt-4 text-[15px] font-semibold text-ink">Who this course is for</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{whoFor(course)}</p>
      {skills.length > 0 && (
        <>
          <h3 className="mt-4 text-[15px] font-semibold text-ink">Skills it teaches</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {skills.map((s) => (
              <li key={s} className="rounded-full bg-bg-soft px-3 py-1.5 text-[13px] text-ink-2">
                {s}
              </li>
            ))}
          </ul>
          {course.skills.length > FIRST_SKILLS && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={MORE}>
              {all ? "Show less" : `Show ${course.skills.length - FIRST_SKILLS} more`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Udemy's bundle, without a cart: every course in order, and one press to put them all on the learning path. */
function Series({ course, series: { name, tabs } }: { course: Course; series: CourseSeries }) {
  const series = tabs.map((t) => t.course);
  const path = usePath();
  const setPath = useCareerStore((s) => s.setLearningPath);
  const missing = series.filter((c) => !path.includes(c.slug));
  return (
    <section aria-labelledby="series-title">
      <h2 id="series-title" className={H2}>
        The whole {name} series
      </h2>
      <ol className="mt-3 flex flex-col gap-2.5">
        {series.map((c) => (
          <li key={c.slug}>
            <CourseRow course={c} here={c.slug === course.slug} />
          </li>
        ))}
      </ol>
      <div className="mt-3 flex justify-end">
        <Button variant={missing.length ? "outline" : "secondary"} disabled={!missing.length} onClick={() => setPath([...path, ...missing.map((c) => c.slug)])}>
          {missing.length ? `Add ${missing.length === series.length ? "all" : "the rest"} to my learning path` : "All in my learning path"}
        </Button>
      </div>
    </section>
  );
}

const FIRST_RELATED = 4;
function Related({ courses }: { courses: Course[] }) {
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby="related-title">
      <h2 id="related-title" className={H2}>
        Related courses
      </h2>
      <ul className="mt-3 flex flex-col gap-2.5">
        {(all ? courses : courses.slice(0, FIRST_RELATED)).map((c) => (
          <li key={c.slug}>
            <CourseRow course={c} />
          </li>
        ))}
      </ul>
      {!all && courses.length > FIRST_RELATED && (
        <Button full variant="outline" className="mt-3" onClick={() => setAll(true)}>
          Show more
        </Button>
      )}
    </section>
  );
}

function CourseRow({ course: c, here }: { course: Course; /** The course this page is about. */ here?: boolean }) {
  const inside = (
    <>
      <span className="w-[92px] shrink-0 overflow-hidden rounded-[8px] sm:w-[128px]">
        <CourseCover course={c} small />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold leading-snug text-ink group-hover:text-brand-700">{c.title}</span>
        <span className="mt-1 block text-[12.5px] text-ink-3">{here ? "This course" : `${levelLabel(c.level)} · ${lessonsOf(c).length} lessons · ${courseLength(c)}`}</span>
      </span>
      <span className="shrink-0 border-l border-line pl-3 text-[14px] font-semibold text-ink">{c.offer && !c.bought ? <Price offer={c.offer} /> : c.bought ? "Bought" : c.charged ? "Open" : "Free"}</span>
    </>
  );
  const box = "flex items-center gap-3 rounded-[14px] border border-line p-2.5";
  return here ? (
    <div aria-current="page" className={cn(box, "bg-bg-soft")}>
      {inside}
    </div>
  ) : (
    <Link href={courseHref(c)} className={cn(box, "group bg-surface hover:bg-bg-soft")}>
      {inside}
    </Link>
  );
}
