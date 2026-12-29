"use client";
import { useState } from "react";
import Link from "next/link";
import { BookOpen, Lock, Play } from "lucide-react";
import type { LessonHit } from "@/domain/skills/courseSearch";
import { clock, thumbnailOf } from "@/domain/skills/courses";
import { CourseCover } from "@/components/skillup/CourseCard";
import { courseHref, lessonHref } from "@/components/skillup/Courses";
import { useFindText } from "@/wonderworks/find/text";
import { cn } from "@/lib/cn";

const FIRST = 3;
const MORE = 9;

/** "video", "videos", or "lessons" when some are to read. */
export const lessonWord = (hits: readonly LessonHit[]) => {
  const word = hits.every((h) => !h.lesson.written) ? "video" : "lesson";
  return hits.length === 1 ? word : `${word}s`;
};

/**
 * The lessons a search found, each a row of its own (owner, 2026-12-29: "I can't find the video even if I search with the
 * full name"): a tap opens its course on that lesson, playing. The best few, the rest behind a press.
 */
export function LessonsFound({ hits, heading }: { hits: LessonHit[]; /** Under the courses found: it says what follows. */ heading: boolean }) {
  const [count, setCount] = useState(FIRST);
  const text = useFindText();
  const title = lessonWord(hits).startsWith("video") ? "Videos" : "Lessons";
  const left = hits.length - count;
  return (
    <section aria-label={title}>
      {heading && <h2 className={cn("mb-2", text.title)}>{title}</h2>}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
        {hits.slice(0, count).map((h) => (
          <li key={`${h.course.slug}/${h.lesson.id}`}>
            <LessonRow {...h} />
          </li>
        ))}
      </ul>
      {left > 0 && (
        <button type="button" onClick={() => setCount(count + MORE)} className={cn("min-h-11", text.link)}>
          Show {Math.min(left, MORE)} more
        </button>
      )}
    </section>
  );
}

function LessonRow({ course, lesson }: LessonHit) {
  const text = useFindText();
  const picture = thumbnailOf(course.slug, lesson.id);
  const locked = !!course.locked && !course.offer?.free.includes(lesson.id);
  const Icon = locked ? Lock : lesson.written ? BookOpen : Play;
  return (
    <Link href={locked ? courseHref(course) : lessonHref(course, lesson.id)} className="group flex h-full items-center gap-3 rounded-[16px] border border-line bg-surface p-2 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-500">
      <span className="relative w-[132px] shrink-0 overflow-hidden rounded-[10px]" aria-hidden>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- our own static thumbnail
          <img src={picture} alt="" width={640} height={360} decoding="async" className="aspect-video w-full bg-ink object-cover" />
        ) : (
          <CourseCover course={course} small />
        )}
        <span className="absolute bottom-1 right-1 grid size-8 place-items-center rounded-full bg-black/75 text-white ring-1 ring-white/40">
          <Icon className={cn("size-4", Icon === Play && "ml-0.5 fill-current")} />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 pr-1">
        <span className={cn("line-clamp-2 group-hover:text-brand-700", text.title)}>{lesson.title}</span>
        <span className={cn("line-clamp-2", text.facts)}>{course.title}</span>
        <span className={cn(text.facts, !locked && text.reason)}>{locked ? "Opens when you buy the course" : lesson.written ? `To read · ${Math.max(1, Math.round(lesson.seconds / 60))} min` : `Play video · ${clock(lesson.seconds)}`}</span>
      </span>
    </Link>
  );
}
