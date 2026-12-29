import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import { clock, courseKind, type Course, type CourseLesson } from "@/domain/skills/courses";
import { CourseCover } from "@/components/skillup/CourseCard";
import { Price } from "@/components/skillup/Price";
import { courseShare, sharedHref, sharedPicture } from "@/components/skillup/share";
import { present } from "@/wonderworks/listing/SharedListingView";
import { cn } from "@/lib/cn";

/**
 * A course or lesson someone shared, for a visitor without an account: its picture, what it teaches and its lessons.
 * Watching needs an account, which leads straight back to what was shared.
 */
export function SharedCourse({ course, lesson, start, code }: { course: Course; lesson?: CourseLesson; /** The second the video starts at, when the sender chose one. */ start: number; code?: string }) {
  const share = courseShare(course, lesson);
  const next = encodeURIComponent(sharedHref(course, lesson, start, code));
  const picture = sharedPicture(course, lesson);
  const paid = course.offer;
  /** Something of it plays without paying: this lesson, or for the course any lesson. */
  const free = !paid || (lesson ? paid.free.includes(lesson.id) : paid.free.length > 0);
  const verb = { read: "Read", watch: "Watch", both: "Start" }[lesson ? (lesson.written ? "read" : "watch") : courseKind(course)];
  return (
    <article className="overflow-hidden rounded-[20px] border border-line bg-surface">
      <Link href={`/sign-up?next=${next}`} aria-label={`${verb} ${share.title}`} className="group relative block">
        {/* eslint-disable-next-line @next/next/no-img-element -- our own static thumbnail */}
        {picture ? <img src={picture} alt="" width={960} height={540} className="aspect-video w-full bg-ink object-cover" /> : <CourseCover course={course} />}
        {verb === "Watch" && (
          <span className="absolute inset-0 grid place-items-center" aria-hidden>
            <span className="grid size-16 place-items-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-white/30 transition-transform group-hover:scale-105">
              <Play className="size-7 translate-x-0.5" fill="currentColor" />
            </span>
          </span>
        )}
      </Link>
      <div className="p-5 sm:p-7">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-brand-600">Shared with you · Skill Up {share.noun}</p>
        <h1 className="mt-2 text-[26px] font-semibold leading-tight text-ink">{share.title}</h1>
        <p className="mt-2 text-[15px] text-ink-2">{[...present(share.facts), ...(start ? [`Starts at ${clock(start)}`] : [])].join(" · ")}</p>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{share.details}</p>
        {paid && <Price offer={paid} large className="mt-4" />}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <Link href={`/sign-up?next=${next}`} className="wj-gradient-bg wj-press inline-flex h-12 items-center justify-center gap-2 rounded-[12px] px-6 text-[15px] font-semibold text-white shadow-brand hover:brightness-105">
            {!paid ? `${verb} free` : free ? (lesson ? `${verb} free` : "Try it free") : "See the course"} <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link href={`/sign-in?next=${next}`} className="inline-flex h-12 items-center justify-center rounded-[12px] border border-line px-5 text-[14px] font-medium text-ink hover:bg-bg-soft">
            I have an account
          </Link>
        </div>
        <p className="mt-3 text-[12px] text-ink-4">{paid ? "You need a free WonderWorks account. Pay once and keep the course." : `You need a free WonderWorks account to ${verb.toLowerCase()} it.`}</p>
        <h2 className="mt-7 text-[16px] font-semibold text-ink">{lesson ? `More in ${course.title}` : "What's in it"}</h2>
        {course.modules.map((m, i) => m.lessons.length > 0 && (
          <section key={m.title} className="mt-4">
            <h3 className="text-[13px] font-semibold text-ink-2">
              {i + 1}. {m.title}
            </h3>
            <ol className="mt-1 divide-y divide-line">
              {m.lessons.map((l) => (
                <li key={l.id} aria-current={l.id === lesson?.id || undefined} className={cn("flex items-baseline justify-between gap-3 py-2 text-[14px] text-ink", l.id === lesson?.id && "font-semibold text-brand-700")}>
                  <span>
                    {l.id} {l.title}
                  </span>
                  <span className="shrink-0 text-[12px] tabular-nums text-ink-3">{clock(l.seconds)}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </article>
  );
}
