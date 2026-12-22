"use client";
import { use, useState } from "react";
import { ExternalLink, GraduationCap, Play } from "lucide-react";
import { clock, courseMinutes, lessonsOf, watchable, type Course, type CourseLesson } from "@/domain/skills/courses";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { useCourses } from "@/components/skillup/Courses";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { cn } from "@/lib/cn";

const BACK = { href: "/app/skill-up", label: "Skill Up" };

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
  const [current, setCurrent] = useState<CourseLesson | undefined>(() => watchable(course)[0]);
  // YouTube is asked for a video only when the learner presses Play.
  const [playing, setPlaying] = useState(false);
  const open = (l: CourseLesson) => {
    setCurrent(l);
    setPlaying(true);
    document.getElementById("lesson")?.scrollIntoView({ block: "start" });
  };
  const draft = course.status === "draft";
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={BACK} title={course.title} description={course.summary} />
      {draft && <p className="mb-4 rounded-[12px] bg-warning-100 px-3 py-2 text-[13px] text-warning-600">Draft: only admins see this. Its videos are private, so each opens on YouTube for the channel&apos;s own account.</p>}
      {current && (
        <section id="lesson" aria-label={`Lesson ${current.id}`} className="mb-6 scroll-mt-20">
          <div className="relative aspect-video overflow-hidden rounded-[16px] bg-ink">
            {draft ? (
              <a href={`https://youtu.be/${current.youtubeId}`} target="_blank" rel="noopener noreferrer" className="absolute inset-0 flex items-center justify-center gap-2 text-[15px] font-semibold text-white">
                Watch on YouTube <ExternalLink className="size-4" aria-hidden />
              </a>
            ) : playing ? (
              <iframe key={current.id} src={`https://www.youtube-nocookie.com/embed/${current.youtubeId}?autoplay=1&rel=0&cc_load_policy=1`} title={`${current.id} ${current.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="absolute inset-0 size-full border-0" />
            ) : (
              <button type="button" onClick={() => setPlaying(true)} className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                <span className="flex size-14 items-center justify-center rounded-full bg-brand-600">
                  <Play className="size-6" fill="currentColor" aria-hidden />
                </span>
                <span className="text-[15px] font-semibold">Play lesson {current.id}</span>
              </button>
            )}
          </div>
          <h2 className="mt-3 text-[17px] font-semibold text-ink">
            {current.id} {current.title}
          </h2>
          <p className="text-[14px] text-ink-3">{current.goal}</p>
        </section>
      )}
      <p className="mb-3 text-[13px] text-ink-3">
        {lessonsOf(course).length} lessons · {courseMinutes(course)} min
      </p>
      <div className="flex flex-col gap-5">
        {course.modules.map((m, i) => (
          <section key={m.title} aria-labelledby={`module-${i}`}>
            <h2 id={`module-${i}`} className="mb-2 text-[15px] font-semibold text-ink">
              {i + 1}. {m.title}
            </h2>
            <ol className="overflow-hidden rounded-[16px] border border-line bg-surface">
              {m.lessons.map((l) => (
                <li key={l.id} className="border-b border-line last:border-b-0">
                  <button type="button" disabled={!l.youtubeId} aria-current={current?.id === l.id || undefined} onClick={() => open(l)} className={cn("flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left", l.youtubeId ? "hover:bg-surface-2" : "cursor-default", current?.id === l.id && "bg-brand-50")}>
                    <span className="w-7 shrink-0 text-[13px] font-semibold tabular-nums text-brand-600">{l.id}</span>
                    <span className="min-w-0 flex-1 text-[14px] font-medium text-ink">{l.title}</span>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink-3">{l.youtubeId ? clock(l.seconds) : "Coming soon"}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
