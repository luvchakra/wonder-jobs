"use client";
import { Fragment, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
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

const topicIn = (t: string | null, topics: { id: InterestId }[]): Topic => (t === "mine" || topics.some((x) => x.id === t) ? (t as Topic) : null);
const levelIn = (l: string | null): CourseLevel | "" => LEVELS.find((x) => x.id === l)?.id ?? "";

/** What is shown, in the address, without a step of its own for Back. */
function keepAddress(o: { subject: string | null; q: string; topic: Topic; level: CourseLevel | "" }) {
  const p = new URLSearchParams();
  if (o.subject) p.set("subject", o.subject);
  if (o.q.trim()) p.set("q", o.q.trim());
  if (o.topic) p.set("topic", o.topic);
  if (o.level) p.set("level", o.level);
  const next = `${window.location.pathname}${p.size ? `?${p}` : ""}`;
  // Next hears of an address only when it's given no state of its own; useSearchParams has to know that a subject is left.
  const leaves = !o.subject && new URLSearchParams(window.location.search).has("subject");
  if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(leaves ? null : window.history.state, "", next);
}

function Catalogue({ courses, received = [] }: { courses: Course[]; /** What others sent this member. */ received?: string[] }) {
  const params = useSearchParams();
  const topics = useMemo(() => topicsOf(courses), [courses]);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [topic, setTopic] = useState<Topic>(() => topicIn(params.get("topic"), topics));
  const [level, setLevel] = useState<CourseLevel | "">(() => levelIn(params.get("level")));
  const [choosing, setChoosing] = useState(false);
  const typed = useDeferredValue(query);
  const text = useFindText();
  const areas = useMemo(() => [...new Set(courses.map((c) => c.area))], [courses]);
  // A row's heading opens all of that row's courses (owner, 2026-12-29). It is a step of its own, so the browser's Back
  // returns to the rows: the address says which subject is open, and what was chosen in between goes with it.
  const subject = areas.find((a) => a === params.get("subject")) ?? null;
  const [wasSubject, setWasSubject] = useState(subject);
  if (subject !== wasSubject) {
    setWasSubject(subject);
    setQuery(params.get("q") ?? "");
    setTopic(topicIn(params.get("topic"), topics));
    setLevel(levelIn(params.get("level")));
  }

  // Coming back from a course finds the page as it was left. The subject is read from the address, not from `subject`:
  // choosing a topic has just taken it out.
  useEffect(() => {
    keepAddress({ subject: new URLSearchParams(window.location.search).get("subject"), q: typed, topic, level });
  }, [typed, topic, level]);

  const pills = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const was = useRef(subject);
  useEffect(() => {
    const before = was.current;
    was.current = subject;
    if (!subject && !before) return;
    // Its topic's button may be far along the row on a phone.
    const row = pills.current;
    const on = row?.querySelector<HTMLElement>("button[aria-pressed=true]");
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "instant" });
    if (subject === before) return;
    if (subject) {
      // Its courses from the top of the page, with the keyboard and a screen reader at the line that says what they are.
      window.scrollTo({ top: 0, behavior: "instant" });
      line.current?.focus({ preventScroll: true });
    } else if (document.activeElement === document.body) {
      // Back: the browser returns to the place on the page, and the keyboard to the heading.
      [...document.querySelectorAll<HTMLElement>("main h2 a")].find((a) => a.textContent === before)?.focus({ preventScroll: true });
    }
  }, [subject]);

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
  // The jobs a subject leads to, under some of the course rows, Recommended for you first (owner, 2026-12-29: "category
  // wise … few and far in between").
  const jobsOn = useRelatedJobs();
  const jobRows = useMemo(() => {
    const subjects = [topicOfCourses(suggested.map((s) => s.course)), ...areas.map((a) => topicOfCourses(courses.filter((c) => c.area === a)))];
    return placeRows(subjects.map((t) => (t ? [t] : [])), { has: (t) => jobsOn(t).length > 0, gaps: [1, 1, 2, 3, 3], max: 5, own: true });
  }, [suggested, areas, courses, jobsOn]);
  const jobRow = (at: number) => jobRows.has(at) && <RelatedRow topic={jobRows.get(at)!} className="-mt-2.5 md:-mt-4" />;

  const browsing = !typed.trim() && !topic && !level && !subject;
  const inSubject = useMemo(() => (subject ? courses.filter((c) => c.area === subject) : []), [courses, subject]);
  /** The topic that lists the very same courses as the subject open, if there is one: its button shows as chosen. */
  const sameTopic = topics.find((t) => t.count === inSubject.length && inSubject.every((c) => c.interests.includes(t.id)))?.id;
  const shownTopic = subject ? sameTopic : topic;
  const linksTopic = subject ? (sameTopic ?? topicOfCourses(inSubject)) : topic === "mine" ? null : topic;
  const hits = useMemo(() => {
    const found = searchSkillUp(courses, typed, (c) => (!subject || c.area === subject) && (!topic || (topic === "mine" ? mine.includes(c) : c.interests.includes(topic))) && (!level || c.level === level));
    // My courses keep their own order until something is typed.
    return topic === "mine" && !typed.trim() ? { ...found, courses: mine.flatMap((c) => found.courses.filter((h) => h.course === c)) } : found;
  }, [courses, mine, subject, typed, topic, level]);
  const listed = useMemo(() => new Set(hits.lessons.map((h) => h.lesson)), [hits]);
  const lessonsFound = hits.lessons.length > 0 && <LessonsFound key={typed} hits={hits.lessons} heading={!hits.lessonsLead && hits.courses.length > 0} />;
  const request = { label: "Request this course", href: `/app/skill-up/request?topic=${encodeURIComponent(typed.trim().slice(0, TOPIC_MAX))}` };
  const show = (q: string, t: Topic, l: CourseLevel | "") => {
    // All of it at once, so the address never says half of the choice.
    keepAddress({ subject: null, q, topic: t, level: l });
    setQuery(q);
    setTopic(t);
    setLevel(l);
  };
  const choose = (t: Topic) => show(query, t, level);
  const clear = () => show("", null, "");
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
        <div ref={pills} role="group" aria-label="Topics" className="relative wj-scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0 md:pb-1">
          {/* On a phone the level is the first choice in the row, so the search box keeps the full width. */}
          <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value as CourseLevel | "")} className={cn("min-h-9 shrink-0 rounded-full border bg-surface px-3 sm:hidden", text.pill, text.pillTone, level ? "border-brand-600 text-brand-700" : "border-line")}>
            <option value="">Any level</option>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <button type="button" aria-pressed={!topic && !subject} onClick={() => choose(null)} className={chip(!topic && !subject)}>
            All
          </button>
          {mine.length > 0 && (
            <button type="button" aria-pressed={topic === "mine"} onClick={() => choose(topic === "mine" ? null : "mine")} className={chip(topic === "mine")}>
              My courses
            </button>
          )}
          {topics.map((t) => (
            <button key={t.id} type="button" aria-pressed={shownTopic === t.id} onClick={() => choose(shownTopic === t.id ? null : t.id)} className={chip(shownTopic === t.id)}>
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
              <CourseRail compact title={a} href={`/app/skill-up?subject=${encodeURIComponent(a)}`}>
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
            <p ref={line} role="status" tabIndex={-1} className={cn(text.line, "outline-none")}>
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
                  {subject && <> in <span className="font-semibold text-ink">{subject}</span></>}
                  {typed.trim() && <> for “{typed.trim()}”</>}
                </>
              )}
            </p>
            <button type="button" onClick={clear} className={cn("min-h-11 shrink-0", text.link)}>
              Show all courses
            </button>
          </div>
          {linksTopic && <TopicLinks topic={linksTopic} />}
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
