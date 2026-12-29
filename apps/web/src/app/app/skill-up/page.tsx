"use client";
import { Fragment, Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, GraduationCap, Search, SlidersHorizontal, Target } from "lucide-react";
import { EXPERIENCE, LEVELS, interestLabel, prefsFromProfile, suggestCourses, topicsOf } from "@/domain/skills/courseCatalogue";
import { searchSkillUp } from "@/domain/skills/courseSearch";
import { placeRows, topicOfCourses } from "@/domain/skills/relatedJobs";
import { TOPIC_MAX } from "@/domain/skills/courseRequests";
import { myLearning } from "@/domain/skills/learningPath";
import type { Course, CourseLevel, InterestId } from "@/domain/skills/courses";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { CourseCard, CourseRail } from "@/components/skillup/CourseCard";
import { CourseChoices } from "@/components/skillup/CourseChoices";
import { CourseSearch } from "@/components/skillup/CourseSearch";
import { LessonsFound, lessonWord } from "@/components/skillup/LessonsFound";
import { MyLearning } from "@/components/skillup/MyLearning";
import { RelatedRow, useRelatedJobs } from "@/components/skillup/RelatedRow";
import { MyCertificates } from "@/components/skillup/study/MyCertificates";
import { TopicLinks } from "@/components/network/related";
import { useCourses, useLastLessons, usePath, usePaused, useWatched } from "@/components/skillup/Courses";
import { SharedList, useSharing } from "@/components/skillup/SharedLists";
import { useSkillGaps } from "@/components/skillup/useSkillGaps";
import { useCareerStore } from "@/store/career";
import { Button } from "@/components/common/Button";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { useFindText } from "@/wonderworks/find/text";
import { cn } from "@/lib/cn";

type Topic = InterestId | "mine" | null;

/** On a phone this page is compact (owner, 2026-12-29): the line of help and the button beside it share one middle line. */
const HEADER = "max-md:mb-2.5 max-md:items-center max-md:[&>div]:pt-0 max-md:[&_p]:mt-0";

/**
 * Skill Up (owner, 2026-12-23: "all the courses and everything appears in a very nice layout, and users can basically
 * choose based on their work experience and interest … very Udemy style and easy to search"): one search box over every
 * course and lesson, topics to browse by, and rows of courses that suit the member, each saying why.
 */
export default function SkillUpPage() {
  return (
    <Suspense fallback={<PageLoading label="Opening Skill Up…" />}>
      <SkillUp />
    </Suspense>
  );
}

function SkillUp() {
  const courses = useCourses();
  const sharing = useSharing();
  const text = useFindText();
  if (courses === undefined) return <PageLoading label="Opening the courses…" />;
  if (courses === null) return <ErrorState page title="Couldn't open the courses" body="Check your connection and try again." actions={[{ label: "Try again", onClick: () => window.location.reload() }]} />;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Skill Up" description={courses.some((c) => c.charged) ? "Courses in short lessons." : "Free courses, in short lessons."} actions={<Button size="sm" variant="outline" href="/app/skill-up/request" className={cn("max-md:h-9 max-md:px-3", text.strong)}>Request a course</Button>} className={HEADER} descriptionClassName={cn(text.line, "md:text-[13px]")} />
      {courses.length ? <Catalogue courses={courses} received={sharing?.received} /> : <EmptyState icon={<GraduationCap className="size-5" aria-hidden />} title="No courses open yet" body="WonderWorks' own courses will be listed here." />}
      <MyCertificates />
      {sharing && sharing.sent.length > 0 && (
        <div className="mt-5 md:mt-8">
          <SharedList title="Your shares" courses={courses} rows={sharing.sent.map((s) => ({ item: s.item, note: s.opened === undefined ? undefined : s.opened ? `Opened by ${s.opened} ${s.opened === 1 ? "friend" : "friends"}` : "Not opened yet" }))} />
        </div>
      )}
      <Link href="/app/skill-up/skills" className="mt-5 flex min-h-14 items-center gap-3 rounded-[16px] border border-line bg-surface px-3 py-2 hover:bg-bg-soft md:mt-8 md:min-h-16 md:px-4 md:py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-brand-100 text-brand-700">
          <Target className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block", text.title)}>Skills to build</span>
          <span className={cn("block", text.facts)}>What the jobs that fit you ask for, and where to learn it</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
      </Link>
    </div>
  );
}

function Catalogue({ courses, received = [] }: { courses: Course[]; /** What others sent this member. */ received?: string[] }) {
  const params = useSearchParams();
  const topics = useMemo(() => topicsOf(courses), [courses]);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [topic, setTopic] = useState<Topic>(() => {
    const t = params.get("topic");
    return t === "mine" || topics.some((x) => x.id === t) ? (t as Topic) : null;
  });
  const [level, setLevel] = useState<CourseLevel | "">(() => LEVELS.find((l) => l.id === params.get("level"))?.id ?? "");
  const [choosing, setChoosing] = useState(false);
  const typed = useDeferredValue(query);
  const text = useFindText();

  // Coming back from a course finds the page as it was left.
  useEffect(() => {
    const p = new URLSearchParams();
    if (typed.trim()) p.set("q", typed.trim());
    if (topic) p.set("topic", topic);
    if (level) p.set("level", level);
    const next = `${window.location.pathname}${p.size ? `?${p}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
  }, [typed, topic, level]);

  const watched = useWatched();
  const dna = useCareerStore((s) => s.dna);
  const chosen = useCareerStore((s) => s.coursePrefs);
  const savePrefs = useCareerStore((s) => s.setCoursePrefs);
  const rememberSearch = useCareerStore((s) => s.rememberCourseSearch);
  const prefs = useMemo(() => chosen ?? prefsFromProfile(dna), [chosen, dna]);
  const { report } = useSkillGaps();
  const path = usePath();
  const last = useLastLessons();
  const paused = usePaused();
  const learning = useMemo(() => myLearning(courses, { path, last, watched, paused }), [courses, path, last, watched, paused]);
  /** Taking, on the path, then finished: what My courses lists. */
  const mine = useMemo(() => [...new Set([...learning.taking, ...learning.path, ...learning.done])], [learning]);
  const suggested = useMemo(() => suggestCourses(courses, { prefs, gaps: report.gaps.map((g) => g.skill), watched, skip: mine.map((c) => c.slug) }), [courses, prefs, report, watched, mine]);
  const areas = useMemo(() => [...new Set(courses.map((c) => c.area))], [courses]);
  // The jobs a subject leads to, under some of the course rows, Recommended for you first (owner, 2026-12-29: "category
  // wise … few and far in between").
  const jobsOn = useRelatedJobs();
  const jobRows = useMemo(() => {
    const subjects = [topicOfCourses(suggested.map((s) => s.course)), ...areas.map((a) => topicOfCourses(courses.filter((c) => c.area === a)))];
    return placeRows(subjects.map((t) => (t ? [t] : [])), { has: (t) => jobsOn(t).length > 0, gaps: [1, 1, 2, 3, 3], max: 5, own: true });
  }, [suggested, areas, courses, jobsOn]);
  const jobRow = (at: number) => jobRows.has(at) && <RelatedRow topic={jobRows.get(at)!} className="-mt-2.5 md:-mt-4" />;

  const browsing = !typed.trim() && !topic && !level;
  const hits = useMemo(() => {
    const found = searchSkillUp(courses, typed, (c) => (!topic || (topic === "mine" ? mine.includes(c) : c.interests.includes(topic))) && (!level || c.level === level));
    // My courses keep their own order until something is typed.
    return topic === "mine" && !typed.trim() ? { ...found, courses: mine.flatMap((c) => found.courses.filter((h) => h.course === c)) } : found;
  }, [courses, mine, typed, topic, level]);
  const listed = useMemo(() => new Set(hits.lessons.map((h) => h.lesson)), [hits]);
  const lessonsFound = hits.lessons.length > 0 && <LessonsFound key={typed} hits={hits.lessons} heading={!hits.lessonsLead && hits.courses.length > 0} />;
  const request = { label: "Request this course", href: `/app/skill-up/request?topic=${encodeURIComponent(typed.trim().slice(0, TOPIC_MAX))}` };
  const clear = () => {
    setQuery("");
    setTopic(null);
    setLevel("");
  };
  // What leads is counted first.
  const courseCount: [number, string] = [hits.courses.length, hits.courses.length === 1 ? "course" : "courses"];
  const lessonCount: [number, string] = [hits.lessons.length, lessonWord(hits.lessons)];
  const counts = (hits.lessonsLead ? [lessonCount, courseCount] : [courseCount, lessonCount]).filter(([n], i, all) => n > 0 || (i === 0 && all.every(([m]) => !m)));
  const said = [EXPERIENCE.find((e) => e.id === prefs.experience)?.label, ...prefs.interests.map(interestLabel)].filter(Boolean) as string[];
  const chip = (on: boolean) => cn("min-h-9 shrink-0 rounded-full border px-3.5 transition-colors md:min-h-10 md:px-4", text.pill, on ? "border-brand-600 bg-brand-600 text-white" : cn("border-line bg-surface", text.pillTone), !on && "hover:border-brand-200 hover:bg-brand-50/60");

  return (
    <>
      <div className="flex flex-col gap-2 md:gap-3">
        <div className="flex gap-2">
          <CourseSearch value={query} onValue={setQuery} />
          <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value as CourseLevel | "")} className={cn("h-11 shrink-0 rounded-full border bg-surface px-4 max-sm:hidden md:h-12", text.pill, text.pillTone, level ? "border-brand-600 text-brand-700" : "border-line")}>
            <option value="">Any level</option>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-label="Topics" className="wj-scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0 md:pb-1">
          {/* On a phone the level is the first choice in the row, so the search box keeps the full width. */}
          <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value as CourseLevel | "")} className={cn("min-h-9 shrink-0 rounded-full border bg-surface px-3 sm:hidden", text.pill, text.pillTone, level ? "border-brand-600 text-brand-700" : "border-line")}>
            <option value="">Any level</option>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <button type="button" aria-pressed={!topic} onClick={() => setTopic(null)} className={chip(!topic)}>
            All
          </button>
          {mine.length > 0 && (
            <button type="button" aria-pressed={topic === "mine"} onClick={() => setTopic(topic === "mine" ? null : "mine")} className={chip(topic === "mine")}>
              My courses
            </button>
          )}
          {topics.map((t) => (
            <button key={t.id} type="button" aria-pressed={topic === t.id} onClick={() => setTopic(topic === t.id ? null : t.id)} className={chip(topic === t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {browsing ? (
        <div className="mt-3.5 flex flex-col gap-5 md:mt-6 md:gap-8">
          <MyLearning learning={learning} courses={courses} suggested={suggested} />
          <SharedList title="Shared with you" courses={courses} rows={received.map((item) => ({ item }))} />
          {suggested.length > 0 ? (
            <CourseRail compact title="Recommended for you" hint={said.length ? `For: ${said.slice(0, 4).join(", ")}${said.length > 4 ? ` and ${said.length - 4} more` : ""}` : undefined} action={{ label: "Change", onClick: () => setChoosing(true) }}>
              {suggested.map((s) => (
                <CourseCard key={s.course.slug} compact course={s.course} why={s.why} />
              ))}
            </CourseRail>
          ) : (
            <button type="button" onClick={() => setChoosing(true)} className="flex min-h-16 items-center gap-3 rounded-[18px] border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-left hover:border-brand-400 md:min-h-20 md:gap-4 md:px-6 md:py-4">
              <span className="wj-gradient-bg grid size-10 shrink-0 place-items-center rounded-full text-white md:size-11">
                <SlidersHorizontal className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block", text.title)}>Find the right course for you</span>
                <span className={cn("block", text.facts)}>Choose your work experience and interests</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-brand-600" aria-hidden />
            </button>
          )}
          {jobRow(0)}
          {areas.map((a, i) => (
            <Fragment key={a}>
              <CourseRail compact title={a}>
                {courses
                  .filter((c) => c.area === a)
                  .map((c) => (
                    <CourseCard key={c.slug} compact course={c} />
                  ))}
              </CourseRail>
              {jobRow(i + 1)}
            </Fragment>
          ))}
        </div>
      ) : (
        <section aria-label="Courses found" className="mt-1.5 md:mt-5">
          <div className="mb-1 flex min-h-11 items-center justify-between lg:justify-start gap-3 md:mb-3">
            <p role="status" className={text.line}>
              {hits.closest ? (
                <>Nothing matches all of “{typed.trim()}”. The closest:</>
              ) : (
                <>
                  {counts.map(([n, word], i) => (
                    <Fragment key={word}>
                      {i > 0 && " and "}
                      <span className="font-semibold text-ink">{n}</span> {word}
                    </Fragment>
                  ))}
                  {typed.trim() && <> for “{typed.trim()}”</>}
                </>
              )}
            </p>
            <button type="button" onClick={clear} className={cn("min-h-11 shrink-0", text.link)}>
              Show all courses
            </button>
          </div>
          {topic && topic !== "mine" && <TopicLinks topic={topic} />}
          {hits.courses.length || hits.lessons.length ? (
            // A course or lesson opened from a search: its words are kept, as Enter in the box keeps them.
            <div onClick={(e) => (e.target as HTMLElement).closest("a") && rememberSearch(query)} className="flex flex-col gap-3 md:gap-4">
              {hits.lessonsLead && lessonsFound}
              {hits.courses.length > 0 && (
                <ul aria-label="Courses" className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                  {hits.courses.map((h) => (
                    <li key={h.course.slug}>
                      <CourseCard compact course={h.course} lessons={h.lessons.filter((l) => !listed.has(l))} />
                    </li>
                  ))}
                </ul>
              )}
              {!hits.lessonsLead && lessonsFound}
              {hits.closest && (
                <Button variant="outline" href={request.href} className="self-start">
                  {request.label}
                </Button>
              )}
            </div>
          ) : (
            <EmptyState icon={<Search className="size-5" aria-hidden />} title={typed.trim() ? "No course or lesson matches" : "No course matches"} body={typed.trim() ? "Try another word, or ask us for this course." : "Choose any level and topic."} action={typed.trim() ? request : { label: "Show all courses", onClick: clear }} />
          )}
        </section>
      )}
      {choosing && <CourseChoices value={prefs} topics={topics} onSave={savePrefs} onClose={() => setChoosing(false)} />}
    </>
  );
}
