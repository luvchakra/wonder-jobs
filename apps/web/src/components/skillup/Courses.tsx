"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, CircleCheck, PlayCircle } from "lucide-react";
import { courseMinutes, courseProgress, topCourses, type Course } from "@/domain/skills/courses";
import { useCareerStore } from "@/store/career";

const NONE: string[] = [];

/** WonderWorks' own courses this member may open: undefined while loading, null when they couldn't be read. */
export function useCourses(): Course[] | null | undefined {
  const [courses, setCourses] = useState<Course[] | null>();
  useEffect(() => {
    let off = false;
    fetch("/api/skill-up/courses")
      .then((r) => (r.ok ? (r.json() as Promise<{ courses: Course[] }>) : null))
      .then((d) => !off && setCourses(d?.courses ?? null))
      .catch(() => !off && setCourses(null));
    return () => {
      off = true;
    };
  }, []);
  return courses;
}

/** The lessons this member has watched to the end, as "<course>/<lesson>". */
export const useWatched = () => useCareerStore((s) => s.courseLessonsWatched ?? NONE);

export const courseHref = (c: Pick<Course, "slug">) => `/app/skill-up/courses/${c.slug}`;

/** One course, as a row that opens it, with how far this member has got. */
export function CourseLink({ course }: { course: Course }) {
  const p = courseProgress(course, useWatched());
  const done = !p.next;
  const facts = [course.status === "draft" ? "Draft, only admins see this" : "", p.watched ? (done ? "Completed" : `${p.watched} of ${p.total} lessons watched`) : `${p.total} lessons`, `${courseMinutes(course)} min`].filter(Boolean);
  const Icon = done ? CircleCheck : PlayCircle;
  return (
    <Link href={courseHref(course)} className="flex min-h-[64px] items-center gap-3 rounded-[16px] border border-brand-200 bg-brand-50/40 px-4 py-3 hover:bg-brand-50">
      <Icon className="size-6 shrink-0 text-brand-600" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{course.title}</span>
        <span className="block text-[12px] text-ink-3">{facts.join(" · ")}</span>
        {p.watched > 0 && !done && (
          <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line" aria-hidden>
            <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round((p.watched / p.total) * 100)}%` }} />
          </span>
        )}
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
    </Link>
  );
}

/** Skill Up's own courses: the few that matter most now, and a way to the rest. Nothing at all when there are none to open. */
export function Courses({ courses, gaps }: { courses: Course[] | null | undefined; gaps: string[] }) {
  const watched = useWatched();
  const top = useMemo(() => topCourses(courses ?? [], watched, gaps), [courses, watched, gaps]);
  if (!courses?.length) return null;
  return (
    <section aria-labelledby="ww-courses" className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="ww-courses" className="text-[15px] font-semibold text-ink">
          WonderWorks courses
        </h2>
        {courses.length > top.length && (
          <Link href="/app/skill-up/courses" className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-brand-600">
            See all {courses.length}
          </Link>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {top.map((c) => (
          <li key={c.slug}>
            <CourseLink course={c} />
          </li>
        ))}
      </ul>
    </section>
  );
}
