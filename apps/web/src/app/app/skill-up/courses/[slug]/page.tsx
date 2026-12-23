"use client";
import { use, useState } from "react";
import { CircleCheck, GraduationCap } from "lucide-react";
import { clock, courseMinutes, courseProgress, lessonKey, lessonsOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { useCourses, useWatched } from "@/components/skillup/Courses";
import { LessonPlayer } from "@/components/skillup/LessonPlayer";
import { useCareerStore } from "@/store/career";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { cn } from "@/lib/cn";

const BACK = { href: "/app/skill-up/courses", label: "Courses" };

/** A WonderWorks course: the lesson being watched, then every lesson by module. */
export default function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const courses = useCourses();
  if (courses === undefined) return <PageLoading label="Opening the course…" />;
  if (courses === null) return <ErrorState title="Couldn't open the course" body="Check your connection and try again." actions={[{ label: "Try again", onClick: () => window.location.reload() }, { label: "Back to Skill Up", href: "/app/skill-up", variant: "outline" }]} />;
  const course = courses.find((c) => c.slug === slug);
  if (!course) return <EmptyState icon={<GraduationCap className="size-5" aria-hidden />} title="This course isn't available" body="It may have moved, or isn't open yet." action={{ label: "Back to Skill Up", href: "/app/skill-up" }} />;
  return <CourseView course={course} />;
}

function CourseView({ course }: { course: Course }) {
  const watched = useWatched();
  const markWatched = useCareerStore((s) => s.markLessonWatched);
  const progress = courseProgress(course, watched);
  // The lesson opened; until one is, the first not watched yet (or the first, once all are).
  const [chosen, setChosen] = useState<CourseLesson>();
  const [playing, setPlaying] = useState(false);
  const lessons = lessonsOf(course);
  const current = chosen ?? progress.next ?? lessons[0];
  const open = (l: CourseLesson) => {
    setChosen(l);
    setPlaying(true);
    document.getElementById("lesson")?.scrollIntoView({ block: "start" });
  };
  const ended = () => {
    markWatched(lessonKey(course, current));
    const next = lessons[lessons.findIndex((l) => l.id === current.id) + 1];
    if (next) setChosen(next);
    else {
      setChosen(current);
      setPlaying(false);
    }
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={BACK} title={course.title} description={course.summary} />
      {course.status === "draft" && <p className="mb-4 rounded-[12px] bg-warning-100 px-3 py-2 text-[13px] text-warning-600">Draft: only admins see this course.</p>}
      <section id="lesson" aria-label={`Lesson ${current.id}`} className="mb-6 scroll-mt-20">
        <LessonPlayer
          key={current.id}
          course={course.slug}
          lesson={current}
          autoPlay={playing}
          onPlay={() => {
            setChosen(current);
            setPlaying(true);
          }}
          onEnded={ended}
        />
        <h2 className="mt-3 text-[17px] font-semibold text-ink">
          {current.id} {current.title}
        </h2>
        <p className="text-[14px] text-ink-3">{current.goal}</p>
      </section>
      <p className="mb-3 text-[13px] text-ink-3">
        {progress.watched ? `${progress.watched} of ${progress.total} lessons watched` : `${progress.total} lessons`} · {courseMinutes(course)} min
      </p>
      <div className="flex flex-col gap-5">
        {course.modules.map((m, i) => (
          <section key={m.title} aria-labelledby={`module-${i}`}>
            <h2 id={`module-${i}`} className="mb-2 text-[15px] font-semibold text-ink">
              {i + 1}. {m.title}
            </h2>
            <ol className="overflow-hidden rounded-[16px] border border-line bg-surface">
              {m.lessons.map((l) => {
                const seen = watched.includes(lessonKey(course, l));
                return (
                  <li key={l.id} className="border-b border-line last:border-b-0">
                    <button type="button" aria-current={current.id === l.id || undefined} onClick={() => open(l)} className={cn("flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2", current.id === l.id && "bg-brand-50")}>
                      <span className="w-7 shrink-0 text-[13px] font-semibold tabular-nums text-brand-600">{l.id}</span>
                      <span className="min-w-0 flex-1 text-[14px] font-medium text-ink">{l.title}</span>
                      {seen && <CircleCheck className="size-4 shrink-0 text-success-600" aria-label="Watched" />}
                      <span className="shrink-0 text-[12px] tabular-nums text-ink-3">{clock(l.seconds)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
