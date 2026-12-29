"use client";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, CircleCheck, GraduationCap, Lock, PlayCircle, Share2 } from "lucide-react";
import { clock, courseKind, courseProgress, lessonKey, lessonsOf, thumbnailOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import { pathProgress, placeIn, resumeLesson } from "@/domain/skills/learningPath";
import { Fold } from "@/components/common/Fold";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { courseHref, useCourses, useLastLessons, useWatched } from "@/components/skillup/Courses";
import { CourseLanding } from "@/components/skillup/landing/CourseLanding";
import { SeriesHeader } from "@/components/skillup/landing/SeriesHeader";
import { UNDER_BAR, WITH_TABS } from "@/components/skillup/pinned";
import { courseSeries } from "@/domain/skills/courseSeries";
import { BuyCourse } from "@/components/skillup/BuyCourse";
import { CourseCard, CourseCover, CourseRail } from "@/components/skillup/CourseCard";
import { PathStrip } from "@/components/skillup/PathStrip";
import { LessonPlayer } from "@/components/skillup/LessonPlayer";
import { CourseAids, CourseResources, FinishStudy, ModuleStudy } from "@/components/skillup/study/CourseStudy";
import { CourseHandsOn } from "@/components/skillup/handson/CourseHandsOn";
import { finishedLearning } from "@/components/skillup/learnTime";
import { useStudy } from "@/components/skillup/study/useStudy";
import { CourseCommunity } from "@/components/network/related";
import { LessonReading } from "@/components/skillup/LessonReading";
import { courseShare, SKILL_UP_SHARE } from "@/components/skillup/share";
import { ShareCourse } from "@/components/skillup/ShareCourse";
import type { PlayerControl } from "@/components/skillup/player/VideoPlayer";
import { readShareMark, startOf } from "@/domain/skills/sharing";
import { Button } from "@/components/common/Button";
import { usePostAbout } from "@/wonderworks/chrome/postTarget";
import { useCareerStore } from "@/store/career";
import { flushRemote } from "@/store/remoteStorage";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { cn } from "@/lib/cn";

/**
 * A WonderWorks course. It opens on the page that describes it (`CourseLanding`); with `?learn=1`, a lesson named or a
 * press of play, on the lesson being watched or read with every lesson by module beside it. A video comes first on the page
 * (owner, 2026-12-29: "the top part should show the first video of this course … if the user ever played a video from this
 * course, then show that video and from where it was left off"), and everything else follows it.
 */
export default function CoursePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ play?: string; path?: string; lesson?: string; t?: string; r?: string; coupon?: string }> }) {
  const { slug } = use(params);
  const { play, path, lesson, t, r, coupon } = use(searchParams);
  const courses = useCourses();
  if (courses === undefined) return <PageLoading label="Opening the course…" />;
  if (courses === null) return <ErrorState page title="Couldn't open the course" body="Check your connection and try again." actions={[{ label: "Try again", onClick: () => window.location.reload() }, { label: "Back to Skill Up", href: "/app/skill-up", variant: "outline" }]} />;
  const course = courses.find((c) => c.slug === slug);
  if (!course) return <EmptyState page icon={<GraduationCap className="size-5" aria-hidden />} title="This course isn't available" body="It may have moved, or isn't open yet." action={{ label: "Back to Skill Up", href: "/app/skill-up" }} />;
  return <CourseView key={`${course.slug} ${lesson ?? ""}`} course={course} courses={courses} shared={lesson} from={t} code={readShareMark(r)} play={play === "1"} coupon={coupon} onPath={path === "1"} />;
}

/** A lesson's thumbnail in the list, with a tick once it's watched or read; the plain icon for a course without thumbnails. */
function LessonThumb({ course, lesson, seen, on }: { course: string; lesson: CourseLesson; seen: boolean; on: boolean }) {
  const picture = thumbnailOf(course, lesson.id);
  const tick = <CircleCheck className="size-5 shrink-0 text-success-600" aria-label={lesson.written ? "Read" : "Watched"} />;
  const Icon = lesson.written ? BookOpen : PlayCircle;
  if (!picture) return seen ? tick : <Icon className={cn("size-5 shrink-0", on ? "text-brand-600" : "text-ink-4")} aria-hidden />;
  return (
    <span className={cn("relative w-[92px] shrink-0 overflow-hidden rounded-[8px]", on && "ring-2 ring-brand-500")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture} alt="" width={640} height={360} loading="lazy" decoding="async" className="aspect-video w-full bg-ink object-cover" />
      {seen && <span className="absolute bottom-0.5 right-0.5 rounded-full bg-white">{tick}</span>}
    </span>
  );
}

/** How far this member has got, above the lesson: the share done, the lessons behind it, and the time left. */
function YourProgress({ course, className }: { course: Course; className?: string }) {
  const { watched: done, total, minutesLeft } = pathProgress([course], useWatched());
  const share = Math.round((done / total) * 100);
  return (
    <section aria-label="Your progress" className={className}>
      <p className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px] text-ink-3">
        <span>
          <span className="font-semibold text-ink">Your progress</span> · {done === total ? "Completed" : `${done} of ${total} ${{ read: "read", watch: "watched", both: "done" }[courseKind(course)]} · ${minutesLeft} min left`}
        </span>
        {/* A finished course is on their portfolio's draft by itself; publishing it stays their press there. */}
        {done === total && !course.limited && (
          <Link href="/app/network/portfolio" className="ml-auto font-semibold text-brand-600 hover:underline">
            Show it on my portfolio
          </Link>
        )}
        <span className="font-semibold tabular-nums text-brand-700">{share}%</span>
      </p>
      <span className="block h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className={cn("block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", done === total ? "bg-success-600" : "bg-brand-600")} style={{ width: `${share}%` }} />
      </span>
    </section>
  );
}

/** The text of a lesson that also has a video, under it: asked for the first time it's opened. */
function LessonText({ playing, ...lesson }: Omit<Parameters<typeof LessonReading>[0], "counts"> & { playing: boolean }) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  return (
    <Fold
      title="Read this lesson"
      hint="The same lesson as text, with its code and questions to check yourself"
      className="mt-4"
      onToggle={(on) => {
        setOpen(on);
        if (on) setAsked(true);
      }}
    >
      {asked && <LessonReading {...lesson} counts={open && !playing} />}
    </Fold>
  );
}

const ShareAction = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <Button variant="outline" icon={<Share2 className="size-4" aria-hidden />} onClick={onClick} className="shrink-0">
    {children}
  </Button>
);

/** While the video stays in view, a control the keyboard reaches further down stops under it, not behind it. */
const UNDER_PLAYER = "max-lg:portrait:[&_:is(a,button,input,select,textarea)]:scroll-mt-[calc(56.25vw+5rem)]";

function CourseView({ course, courses, shared, from, code, play, coupon, onPath }: { /** A coupon that came with the link. */ coupon?: string; /** The second a shared link starts its lesson at. */ from?: string; /** Came by a shared link: its code, or that it had none. */ code?: string; course: Course; courses: Course[]; /** The lesson a shared link names: shown first, wherever this member left off. */ shared?: string; /** Opened by a play button: the lesson starts by itself. */ play: boolean; /** Opened from the learning path: its next course follows. */ onPath: boolean }) {
  const params = useSearchParams();
  const learning = params.get("learn") === "1" || params.get("play") === "1" || params.has("lesson");
  const watched = useWatched();
  const markWatched = useCareerStore((s) => s.markLessonWatched);
  const last = useLastLessons()[course.slug];
  const opened = useCareerStore((s) => s.openedLesson);
  const left = useCareerStore((s) => s.leftLesson);
  const progress = courseProgress(course, watched);
  // The lesson opened; until one is, where they left off (or the first, once all are done).
  // Until it's bought, only its free lessons open.
  const closed = (l: CourseLesson) => !!course.locked && !course.offer?.free.includes(l.id);
  const resume = resumeLesson(course, last, watched);
  // Opened by a play button, it stays on the lesson that started.
  const [chosen, setChosen] = useState<CourseLesson | undefined>(() => lessonsOf(course).find((l) => l.id === shared && !closed(l)) ?? (play && resume && !closed(resume) ? resume : undefined));
  const lessons = lessonsOf(course).filter((l) => !closed(l));
  const [playing, setPlaying] = useState(play && lessons.length > 0);
  const [ending, setEnding] = useState(false);
  const [replay, setReplay] = useState(0);
  const [wide, setWide] = useState(false);
  /** This page on its lessons, without the lesson or the play it was opened with. */
  const here = `${courseHref(course)}?learn=1${onPath ? "&path=1" : ""}`;
  const player = useRef<Pick<PlayerControl, "hold">>(null);
  const [sharing, setSharing] = useState<{ lesson?: CourseLesson; at: number; resume?: () => void }>();
  // The video waits while the sheet is open, and goes on after if it was playing.
  const share = (lesson?: CourseLesson) => setSharing({ lesson, ...(player.current?.hold() ?? { at: 0 }) });
  const [start, setStart] = useState(() => {
    const lesson = lessonsOf(course).find((l) => l.id === shared);
    const at = startOf(from, lesson);
    return lesson && at ? { lesson: lesson.id, at } : undefined;
  });
  const { study: loaded } = useStudy(course.locked ? null : course.slug);
  // The lessons never wait for the quizzes, or fail with them.
  const study = loaded && typeof loaded === "object" ? loaded : null;
  const current = chosen ?? (resume && !closed(resume) ? resume : undefined) ?? lessons[0] ?? lessonsOf(course)[0];
  useEffect(() => {
    if (!play || !lessons.length) return;
    opened(course.slug, current.id);
    // Reloading the page mustn't start the video again.
    window.history.replaceState(window.history.state, "", here);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the lesson it opened with
  }, []);
  // Once they start it or move on, a reload opens where they left off, not the shared lesson again.
  useEffect(() => {
    if (!code) return;
    // Someone's link: kept under Shared with you. One with a code is counted for whoever sent it, without saying who opened it.
    void fetch("/api/skill-up/shares", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "open", code, course: course.slug, lesson: shared }), keepalive: true }).catch(() => {});
  }, [code, course.slug, shared]);
  const moved = playing || chosen?.id !== shared;
  useEffect(() => {
    if ((shared || code) && moved) window.history.replaceState(window.history.state, "", here);
  }, [shared, code, moved, here]);
  usePostAbout(course.limited ? null : { page: courseShare(course).url, title: course.title, module: SKILL_UP_SHARE });
  const open = (l: CourseLesson) => {
    setEnding(false);
    if (playing && l.id === current.id) setReplay((n) => n + 1);
    setChosen(l);
    opened(course.slug, l.id);
    setPlaying(true);
    document.getElementById("lesson")?.scrollIntoView({ block: "start" });
  };
  /** From the course's page to a lesson, playing. Back comes back here. */
  const enter = (l: CourseLesson) => {
    setEnding(false);
    setChosen(l);
    opened(course.slug, l.id);
    setPlaying(true);
    window.history.pushState(null, "", here);
  };
  const top = useRef<HTMLDivElement>(null);
  const was = useRef(learning);
  useEffect(() => {
    if (was.current === learning) return;
    was.current = learning;
    top.current?.scrollIntoView({ block: "start" });
  }, [learning]);
  const place = lessons.findIndex((l) => l.id === current.id);
  const previous = lessons[place - 1];
  const next = lessons[place + 1];
  const ended = (advance: boolean) => {
    markWatched(lessonKey(course, current));
    left(course.slug, current.id, 0);
    finishedLearning(course.slug, current.id);
    const then = advance && next ? next : current;
    setChosen(then);
    opened(course.slug, then.id);
    // The learning path's next course follows only when the learner lets lessons follow on.
    setEnding(advance && !next);
  };
  const go = (l: CourseLesson | undefined) =>
    l &&
    (() => {
      setEnding(false);
      setChosen(l);
      opened(course.slug, l.id);
      setPlaying(true);
    });
  const note = course.note && (
    <p className="rounded-[12px] bg-warning-100 px-3 py-2 text-[13px] text-warning-600">
      Who sees this: {course.note.startsWith("Hidden") ? "only admins" : course.note}. Change it in{" "}
      <Link href="/platform/jobs-lake/courses" className="font-semibold underline">
        Admin → Courses
      </Link>
      .
    </p>
  );
  const more = courses.filter((c) => c.slug !== course.slug && c.area === course.area);
  const sheet = sharing && (
    <ShareCourse
      course={course}
      lesson={sharing.lesson}
      at={sharing.at}
      onClose={() => {
        sharing.resume?.();
        setSharing(undefined);
      }}
    />
  );
  const series = courseSeries(course, courses);
  /** A video to play: it has the top of the page. A lesson to read keeps the course's title and tabs above it. */
  const video = lessons.length > 0 && !current.written;
  const page = cn("mx-auto max-w-6xl scroll-mt-20", series && !(learning && video) && WITH_TABS);
  if (!learning)
    return (
      <div ref={top} className={page}>
        <CourseLanding course={course} courses={courses} study={study} studyError={typeof loaded === "string" ? loaded : undefined} resume={lessons.length ? current : undefined} started={!!last || progress.watched > 0} coupon={coupon} progress={<YourProgress course={course} />} note={note} closed={closed} onOpen={enter} onShare={course.limited ? undefined : () => share()} />
        {sheet}
      </div>
    );
  const tabs = series && <SeriesHeader lessons still={video} course={course} series={series} />;
  const header = <PageHeader back={{ href: courseHref(course), label: "About this course" }} title={course.title} description={course.summary} actions={!course.limited && <ShareAction onClick={() => share()}>Share course</ShareAction>} className="mb-3 md:mb-4" />;
  const buy = course.offer && !course.bought && <BuyCourse course={course} offer={course.offer} code={coupon} />;
  const progressBar = !course.locked && <YourProgress course={course} className="mb-4 max-w-xl" />;
  const adminNote = note && <div className="mb-4">{note}</div>;
  const strip = onPath && <PathStrip course={course} courses={courses} ended={ending} hold={!!sharing} />;
  const lessonHead = (
    <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold text-ink">
          {current.id} {current.title}
        </h2>
        <p className="text-[14px] text-ink-3">{current.goal}</p>
      </div>
      {!course.limited && <ShareAction onClick={() => share(current)}>{current.written ? "Share lesson" : "Share video"}</ShareAction>}
    </div>
  );
  /** The lesson's text: the lesson itself, or under its video. */
  const reading = {
    course: course.slug,
    lesson: current,
    done: watched.includes(lessonKey(course, current)),
    last: current.id === lessons.at(-1)?.id,
    onDone: () => {
      ended(true);
      document.getElementById("lesson")?.scrollIntoView({ block: "start" });
    },
  };
  const content = (
    <section aria-label="Course content" className="overflow-hidden rounded-[18px] border border-line bg-surface lg:max-h-[calc(100dvh-2.5rem-var(--tabs,0px))] lg:overflow-y-auto">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-[15px] font-semibold text-ink">Course content</h2>
      </div>
      {course.modules.map((m, i) => m.lessons.length > 0 && (
        <section key={m.title} aria-labelledby={`module-${i}`}>
          <h3 id={`module-${i}`} className="bg-bg-soft px-4 py-2 text-[13px] font-semibold text-ink-2">
            {i + 1}. {m.title}
          </h3>
          <ol>
            {m.lessons.map((l) => {
              const seen = watched.includes(lessonKey(course, l));
              return (
                <li key={l.id} className="border-t border-line">
                  <button type="button" aria-current={current.id === l.id || undefined} onClick={() => (closed(l) ? document.getElementById("buy")?.scrollIntoView({ block: "center" }) : open(l))} className={cn("flex min-h-[64px] w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-bg-soft", current.id === l.id && "bg-brand-50")}>
                    {closed(l) ? <Lock className="size-5 shrink-0 text-ink-4" aria-label="Opens when you buy the course" /> : <LessonThumb course={course.slug} lesson={l} seen={seen} on={current.id === l.id} />}
                    <span className="min-w-0 flex-1 text-[14px] font-medium leading-snug text-ink">
                      {l.id} {l.title}
                      {course.locked && !closed(l) && <span className="ml-1.5 text-[12px] font-semibold text-success-600">Free</span>}
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink-3">{clock(l.seconds)}</span>
                  </button>
                </li>
              );
            })}
            {study && <ModuleStudy course={course} module={i + 1} study={study} />}
          </ol>
        </section>
      ))}
      {study && <FinishStudy course={course} study={study} />}
      {typeof loaded === "string" && <p className="border-t border-line px-4 py-3 text-[13px] text-ink-3">{loaded}</p>}
    </section>
  );
  const extras = (
    <>
      <CourseHandsOn course={course} />
      {study && <CourseResources course={course} study={study} />}
      {!course.locked && <CourseAids course={course} study={study} />}
      <CourseCommunity course={course} attach={course.limited ? undefined : { page: courseShare(course).url, title: course.title }} />
    </>
  );
  const others = more.length > 0 && (
    <div className="mt-8">
      <CourseRail title={`More in ${course.area}`}>
        {more.map((c) => (
          <CourseCard key={c.slug} course={c} />
        ))}
      </CourseRail>
    </div>
  );
  if (video)
    return (
      <div ref={top} className={page}>
        {/* From 1024px the lessons sit beside the player; on a phone everything follows it, edge to edge at the top. */}
        <div className={cn("flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-6", playing && UNDER_PLAYER)}>
          {/*
            Once it plays, it stays in view on an upright phone or tablet while the rest scrolls under it, as on YouTube.
            On its side, or on a computer, it would take the whole screen: there it scrolls away and plays on.
          */}
          <section id="lesson" aria-label={`Lesson ${current.id}`} className={cn("relative min-w-0 scroll-mt-40 max-lg:-mx-4 max-lg:-mt-5 max-lg:md:-mx-6", wide && "lg:col-span-2", playing && cn("z-20 has-[[role=menu]]:z-[85] max-lg:portrait:sticky", UNDER_BAR))}>
            <LessonPlayer
              course={course.slug}
              lesson={current}
              autoPlay={playing}
              replay={replay}
              wide={wide}
              onWide={() => setWide((w) => !w)}
              onPrevious={go(previous)}
              onNext={go(next)}
              next={next}
              onPlay={() => {
                setEnding(false);
                setChosen(current);
                opened(course.slug, current.id);
                setPlaying(true);
              }}
              onPlaying={() => {
                setEnding(false);
                // A shared link's moment is for its first play; from then on it's where they left it.
                setStart(undefined);
              }}
              onEnded={ended}
              start={start}
              place={placeIn(current, last)}
              onLeft={(at) => {
                left(course.slug, current.id, at);
                // Locked or in another app, the page may be stopped before its next save.
                if (document.hidden) void flushRemote();
              }}
              control={player}
              onShare={course.limited ? undefined : () => share(current)}
            />
            {/* Where the video ends and the page goes under it: a pale video has the page's own colour (owner, 2026-12-29: "create a nice divider"). */}
            <span aria-hidden data-testid="video-edge" className="pointer-events-none absolute inset-x-0 top-full lg:hidden">
              <span className="block h-[3px] bg-[image:var(--wj-gradient-brand)]" />
              <span className="block h-3 bg-gradient-to-b from-ink/20 to-transparent" />
            </span>
          </section>
          <div className="min-w-0 max-lg:pt-2 lg:col-start-1">
            {strip}
            {lessonHead}
            {current.reading && <LessonText key={current.id} {...reading} playing={playing} />}
            <div className="mt-5">
              {buy}
              {tabs}
              {header}
              {progressBar}
              {adminNote}
            </div>
          </div>
          <div className={cn("mt-2 min-w-0 lg:sticky lg:top-5 lg:col-start-2", wide ? "lg:row-span-2 lg:row-start-2 lg:mt-3" : "lg:row-span-3 lg:row-start-1 lg:mt-0")}>{content}</div>
          <div className="mt-6 flex min-w-0 flex-col gap-6 lg:col-start-1">{extras}</div>
        </div>
        {others}
        {sheet}
      </div>
    );
  return (
    <div ref={top} className={page}>
      {tabs}
      {header}
      {buy}
      {progressBar}
      {adminNote}
      {/* From 1024px the lessons sit beside the lesson; on a phone they follow it. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section id="lesson" aria-label={`Lesson ${current.id}`} className="min-w-0 scroll-mt-[calc(5rem+var(--tabs,0px))]">
          {!lessons.length && (
            <span className="block overflow-hidden rounded-[16px]">
              <CourseCover course={course} />
            </span>
          )}
          {strip}
          {lessonHead}
          {lessons.length > 0 && <LessonReading key={current.id} {...reading} />}
        </section>
        <div className="min-w-0 lg:sticky lg:top-[calc(1.25rem+var(--tabs,0px))] lg:row-span-2">{content}</div>
        <div className="flex min-w-0 flex-col gap-6">{extras}</div>
      </div>
      {others}
      {sheet}
    </div>
  );
}
