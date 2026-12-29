"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { lessonsOf, thumbnailOf, type Course, type CourseLesson } from "@/domain/skills/courses";
import type { MySharing } from "@/domain/skills/sharing";
import { CourseCover } from "@/components/skillup/CourseCard";
import { sharedHref } from "@/components/skillup/share";

/** What others sent this member and what they sent, once read; nothing while loading or when it can't be. */
export function useSharing(): MySharing | undefined {
  const [sharing, setSharing] = useState<MySharing>();
  useEffect(() => {
    let off = false;
    fetch("/api/skill-up/shares")
      .then((r) => (r.ok ? (r.json() as Promise<MySharing>) : undefined))
      .then((d) => !off && setSharing(d))
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, []);
  return sharing;
}

const FIRST = 3;

/** Courses and lessons by name, those this member can still open: "Shared with you" and "Your shares". */
export function SharedList({ title, courses, rows }: { title: string; courses: Course[]; rows: { item: string; note?: string }[] }) {
  const [all, setAll] = useState(false);
  const found = rows.flatMap(({ item, note }): { course: Course; lesson?: CourseLesson; note?: string }[] => {
    const [slug, id] = item.split("/");
    const course = courses.find((c) => c.slug === slug);
    const lesson = course && id ? lessonsOf(course).find((l) => l.id === id) : undefined;
    return course && (!id || lesson) ? [{ course, lesson, note }] : [];
  });
  if (!found.length) return null;
  return (
    <section aria-label={title}>
      <div className="mb-2 flex items-center justify-between lg:justify-start gap-3 md:mb-3 md:min-h-8">
        <h2 className="text-[18px] font-semibold leading-tight tracking-tight text-ink">{title}</h2>
        {found.length > FIRST && (
          <button type="button" onClick={() => setAll((x) => !x)} className="min-h-11 text-[13px] font-semibold text-brand-600 hover:underline max-md:-my-2">
            {all ? "Show fewer" : `Show all ${found.length}`}
          </button>
        )}
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 md:gap-2.5 lg:grid-cols-3">
        {(all ? found : found.slice(0, FIRST)).map(({ course, lesson, note }) => {
          const picture = lesson && thumbnailOf(course.slug, lesson.id);
          return (
            <li key={`${course.slug}/${lesson?.id ?? ""}`}>
              <Link href={sharedHref(course, lesson)} className="flex min-h-16 items-center gap-3 rounded-[16px] border border-line bg-surface p-2 md:p-2.5 hover:bg-bg-soft">
                <span className="w-24 shrink-0 overflow-hidden rounded-[10px]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- our own static thumbnail */}
                  {picture ? <img src={picture} alt="" width={640} height={360} loading="lazy" decoding="async" className="aspect-video w-full bg-ink object-cover" /> : <CourseCover course={course} small />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-ink">{lesson?.title ?? course.title}</span>
                  <span className="block truncate text-[12.5px] text-ink-3">{note ?? (lesson ? course.title : "Course")}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
