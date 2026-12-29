"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Check, ChevronRight, CircleCheck, EllipsisVertical, ListVideo, Pause, Play, Plus, RotateCcw, Route, X } from "lucide-react";
import { courseProgress, lessonKey, lessonsOf, type Course } from "@/domain/skills/courses";
import { courseFacts, type Suggestion } from "@/domain/skills/courseCatalogue";
import { moveInPath, pathProgress, resumeLesson, type MyLearning as Learning } from "@/domain/skills/learningPath";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { CourseCover } from "@/components/skillup/CourseCard";
import { courseHref, learnHref, playHref, useLastLessons, usePath, usePaused, useWatched } from "@/components/skillup/Courses";
import { useCareerStore } from "@/store/career";
import { toast } from "@/components/feedback/Toast";
import { cn } from "@/lib/cn";

/** Path steps shown before "Show all"; one more is simply shown. */
const STEPS = 3;
/** Courses being taken listed under the one to continue; My courses has the rest. */
const ALSO = 2;

function Bar({ course }: { course: Course }) {
  const p = courseProgress(course, useWatched());
  return (
    <span className="flex items-center gap-2 text-[12px] text-ink-3">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round((p.watched / p.total) * 100)}%` }} />
      </span>
      {p.watched} of {p.total} lessons
    </span>
  );
}

/** The course to open now, the lesson it opens at, and one press to get there. */
function Current({ course }: { course: Course }) {
  const watched = useWatched();
  const next = resumeLesson(course, useLastLessons()[course.slug], watched);
  return (
    <div className="flex flex-col gap-2.5 md:gap-3">
      <div className="flex items-center gap-3 md:items-start">
        <span className="block w-28 shrink-0 overflow-hidden rounded-[10px] sm:w-40">
          <CourseCover course={course} small />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{course.title}</span>
          {next && (
            <span className="line-clamp-2 text-[13px] leading-snug text-ink-3">
              Lesson {next.id}: {next.title}
            </span>
          )}
          {/* On a phone the bar sits beside the picture, so it takes no line of its own. */}
          <span className="mt-0.5 md:hidden">
            <Bar course={course} />
          </span>
        </span>
      </div>
      <span className="max-md:hidden">
        <Bar course={course} />
      </span>
      <Button href={playHref(course, usePath().includes(course.slug))} full className="max-md:h-10" icon={<Play className="size-4" fill="currentColor" aria-hidden />} aria-label={`Continue ${course.title}`}>
        Continue
      </Button>
    </div>
  );
}

/** One course on the path: its place, how far the member has got, play, and more to do with it. */
function Step({ course, n, onMore }: { course: Course; n: number; onMore: (c: Course) => void }) {
  const p = courseProgress(course, useWatched());
  const started = !!useLastLessons()[course.slug] || p.watched > 0;
  const done = !p.next;
  const paused = usePaused().includes(course.slug) && !done;
  const round = "grid size-11 shrink-0 place-items-center rounded-full hover:bg-bg-soft";
  return (
    <li className="flex items-center">
      <Link href={started ? learnHref(course) : courseHref(course)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-[12px] py-0.5 hover:bg-bg-soft md:min-h-[52px] md:py-1.5">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold", done ? "bg-success-600 text-white" : started && !paused ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700")}>{done ? <Check className="size-4" strokeWidth={2.6} aria-hidden /> : n}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-ink">{course.title}</span>
          <span className="block truncate text-[12px] text-ink-3">{done ? "Completed" : paused ? `Paused · ${p.watched} of ${p.total} lessons done` : started ? `${p.watched} of ${p.total} lessons done` : courseFacts(course)}</span>
        </span>
      </Link>
      {!done && !course.locked && (
        <Link href={playHref(course, true)} aria-label={`Play ${course.title}`} className={cn(round, "text-brand-700")}>
          <Play className="size-5" fill="currentColor" aria-hidden />
        </Link>
      )}
      <button type="button" aria-haspopup="dialog" aria-label={`More for ${course.title}`} onClick={() => onMore(course)} className={cn(round, "-mr-3 text-ink-3")}>
        <EllipsisVertical className="size-5" aria-hidden />
      </button>
    </li>
  );
}

/** What else can be done with a course on the path. Anything that changes progress or the path can be undone. */
function StepMenu({ course, onClose }: { course: Course; onClose: () => void }) {
  const watched = useWatched();
  const last = useLastLessons()[course.slug];
  const path = usePath();
  const paused = usePaused().includes(course.slug);
  const store = useCareerStore.getState;
  const p = courseProgress(course, watched);
  const before = watched.filter((k) => k.startsWith(`${course.slug}/`));
  const undo = { label: "Undo", onClick: () => store().setCourseLessons(course.slug, before, last) };
  const items: { label: string; icon: React.ReactNode; run: () => void }[] = [
    ...(p.next
      ? [
          paused
            ? { label: "Resume this course", icon: <Play className="size-5" aria-hidden />, run: () => store().pauseCourse(course.slug, false) }
            : { label: "Pause this course", icon: <Pause className="size-5" aria-hidden />, run: () => store().pauseCourse(course.slug, true) },
          {
            label: "Mark as done",
            icon: <CircleCheck className="size-5" aria-hidden />,
            run: () => {
              store().setCourseLessons(course.slug, lessonsOf(course).map((l) => lessonKey(course, l)), last);
              toast.success(`${course.title} marked as done`, undefined, undo);
            },
          },
        ]
      : []),
    ...(p.watched || last
      ? [
          {
            label: "Start over",
            icon: <RotateCcw className="size-5" aria-hidden />,
            run: () => {
              store().setCourseLessons(course.slug, []);
              toast.info(`${course.title} starts from lesson 1 again`, "Quiz results and certificates stay.", undo);
            },
          },
        ]
      : []),
    {
      label: "Remove from my path",
      icon: <X className="size-5" aria-hidden />,
      run: () => {
        store().toggleLearningPath(course.slug);
        toast.info(`${course.title} removed from your path`, undefined, { label: "Undo", onClick: () => store().setLearningPath([...path]) });
      },
    },
  ];
  return (
    <Modal open onClose={onClose} title={course.title} size="sm">
      <ul className="-mx-2">
        {items.map((i) => (
          <li key={i.label}>
            <button
              type="button"
              onClick={() => {
                i.run();
                onClose();
              }}
              className="flex min-h-[52px] w-full items-center gap-4 rounded-[12px] px-2 text-left text-[15px] font-medium text-ink hover:bg-bg-soft"
            >
              <span className="text-ink-3">{i.icon}</span>
              {i.label}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** The whole path: how far along it is, what's next, and one press that plays it in order. */
function PlayPath({ path, next, main }: { path: Course[]; next: Course | undefined; /** No course is being continued, so this is the page's main button. */ main: boolean }) {
  const watched = useWatched();
  const last = useLastLessons();
  const p = pathProgress(path, watched);
  const lesson = next && resumeLesson(next, last[next.slug], watched);
  return (
    <div className="mb-1.5 flex flex-col gap-1.5 md:mb-2 md:gap-2.5">
      <span className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round((p.watched / p.total) * 100)}%` }} />
      </span>
      <p className="text-[12px] text-ink-3">
        {p.watched} of {p.total} lessons done{p.minutesLeft > 0 && ` · ${p.minutesLeft} min left`}
      </p>
      {next && lesson ? (
        <Button href={playHref(next, true)} variant={main ? "primary" : "secondary"} full className="max-md:h-10" icon={<ListVideo className="size-4 shrink-0" aria-hidden />} aria-label={`Play my path: ${next.title}, lesson ${lesson.id}`}>
          <span className="truncate">Play my path</span>
        </Button>
      ) : (
        <p className="text-[13px] font-medium text-ink-2">{p.minutesLeft ? path.some((c) => c.locked) ? "What's left is paused or still to be bought. Open one to go on." : "Every course left is paused. Press play on one to go on." : "You've finished your path."}</p>
      )}
    </div>
  );
}

const card = "min-w-0 rounded-[18px] border border-line bg-surface p-3 md:p-4";
const heading = "text-[16px] font-semibold leading-tight text-ink";
const quiet = "min-h-11 text-[13px] font-semibold text-brand-600 hover:underline";

/** First under Skill Up's search and topics: the course to continue and the others being taken, beside the member's own path. */
export function MyLearning({ learning, courses, suggested }: { learning: Learning; courses: Course[]; suggested: Suggestion[] }) {
  const { taking, path } = learning;
  const current = taking[0];
  const [more, setMore] = useState<Course>();
  const [editing, setEditing] = useState(false);
  const [all, setAll] = useState(false);
  const id = useId();
  const others = taking.slice(1, 1 + ALSO);
  // Folded, the steps shown start at the first one still to finish, so what's next is always in view.
  const from = Math.max(0, Math.min(path.findIndex((c) => !learning.done.includes(c)), path.length - STEPS));
  const steps = all || path.length <= STEPS + 1 ? path : path.slice(from, from + STEPS);
  return (
    <div className={cn("grid gap-3 md:gap-4", current && "md:grid-cols-2")}>
      {current && (
        <section aria-labelledby={`${id}-now`} className={card}>
          <h2 id={`${id}-now`} className={cn(heading, "mb-2 md:mb-3")}>
            {taking.length > 1 ? "Courses I'm taking" : "Continue learning"}
          </h2>
          <Current course={current} />
          {others.length > 0 && (
            <ul className="mt-2 border-t border-line pt-1 md:mt-3 md:pt-2">
              {others.map((c) => (
                <li key={c.slug}>
                  <Link href={learnHref(c)} className="flex min-h-11 items-center gap-3 rounded-[12px] py-0.5 hover:bg-bg-soft md:min-h-[52px] md:py-1.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">{c.title}</span>
                      <Bar course={c} />
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {path.length ? (
        <section aria-labelledby={`${id}-path`} className={card}>
          <div className="-mt-3 flex items-center justify-between lg:justify-start gap-3">
            <h2 id={`${id}-path`} className={heading}>
              My learning path
            </h2>
            <button type="button" onClick={() => setEditing(true)} aria-label="Edit my learning path" className={quiet}>
              Edit
            </button>
          </div>
          <PlayPath path={path} next={learning.next} main={!current} />
          <ol>
            {steps.map((c) => (
              <Step key={c.slug} course={c} n={path.indexOf(c) + 1} onMore={setMore} />
            ))}
          </ol>
          {path.length > STEPS + 1 && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={quiet}>
              {all ? "Show fewer" : `Show all ${path.length} courses`}
            </button>
          )}
        </section>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="flex min-h-16 items-center gap-3 rounded-[18px] border border-brand-200 bg-brand-50 px-3 py-2.5 text-left hover:border-brand-400 md:min-h-20 md:gap-4 md:p-4">
          <span className="wj-gradient-bg grid size-10 shrink-0 place-items-center rounded-full text-white md:size-11">
            <Route className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-ink max-md:leading-tight">Create my learning path</span>
            <span className="block text-[13px] text-ink-3 max-md:leading-snug">Choose courses and put them in your order</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-brand-600" aria-hidden />
        </button>
      )}
      {more && <StepMenu course={more} onClose={() => setMore(undefined)} />}
      {editing && <PathEditor path={path} courses={courses} suggested={suggested} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** The path in a sheet: reorder and remove what's on it, add from the rest (the recommended ones first). Each press is saved. */
function PathEditor({ path, courses, suggested, onClose }: { path: Course[]; courses: Course[]; suggested: Suggestion[]; onClose: () => void }) {
  const saved = usePath();
  const toggle = useCareerStore((s) => s.toggleLearningPath);
  const save = useCareerStore((s) => s.setLearningPath);
  // The order to add from is fixed while the sheet is open, so nothing jumps under a finger.
  const [order] = useState(() => [...new Set([...suggested.map((s) => s.course), ...courses])]);
  const rest = order.filter((c) => !path.includes(c));
  const shown = path.map((c) => c.slug);
  const small = "grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-bg-soft hover:text-ink disabled:opacity-30";
  const move = (slug: string, by: 1 | -1) => save(moveInPath(saved, shown, slug, by));
  return (
    <Modal
      open
      onClose={onClose}
      title="My learning path"
      footer={
        <Button className="w-full" onClick={onClose}>
          Done
        </Button>
      }
    >
      {path.length > 0 && (
        <ol aria-label="On my path" className="mb-6 divide-y divide-line">
          {path.map((c, i) => (
            <li key={c.slug} className="flex min-h-[52px] items-center">
              <span className="w-6 shrink-0 text-[13px] font-semibold text-ink-3">{i + 1}</span>
              <span className="line-clamp-2 min-w-0 flex-1 text-[14px] font-medium leading-snug text-ink">{c.title}</span>
              <button type="button" aria-label={`Move ${c.title} up`} disabled={i === 0} onClick={() => move(c.slug, -1)} className={small}>
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Move ${c.title} down`} disabled={i === path.length - 1} onClick={() => move(c.slug, 1)} className={small}>
                <ArrowDown className="size-4" aria-hidden />
              </button>
              <button type="button" aria-label={`Remove ${c.title}`} onClick={() => toggle(c.slug)} className={small}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
      {rest.length > 0 && (
        <>
          <h3 className="mb-1 text-[14px] font-semibold text-ink">Add courses</h3>
          <ul className="divide-y divide-line">
            {rest.map((c) => (
              <li key={c.slug}>
                <button type="button" aria-label={`Add ${c.title}`} onClick={() => toggle(c.slug)} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left hover:bg-bg-soft">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium leading-snug text-ink">{c.title}</span>
                    <span className="block truncate text-[12px] text-ink-3">{suggested.find((s) => s.course === c)?.why ?? courseFacts(c)}</span>
                  </span>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                    <Plus className="size-4" strokeWidth={2.4} aria-hidden />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
