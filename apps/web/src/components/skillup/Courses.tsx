"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, CircleCheck, PlayCircle } from "lucide-react";
import { courseMinutes, courseProgress, type Course } from "@/domain/skills/courses";
import type { LastLessons } from "@/domain/skills/learningPath";
import { useCareerStore } from "@/store/career";

const NONE: string[] = [];
const NO_LAST: LastLessons = {};

const CHANGED = "wj-courses-changed";
/** Asks for the list again wherever it's shown: a course was just bought. */
export const reloadCourses = () => window.dispatchEvent(new Event(CHANGED));

type CourseList = Course[] | null | undefined;
const Kept = createContext<{ courses: CourseList } | null>(null);

/** WonderWorks' own courses this member sees, those for sale included: undefined while loading, null when they couldn't be read. */
export function useCourses(): CourseList {
  const kept = useContext(Kept);
  const own = useLoaded(!kept);
  return kept ? kept.courses : own;
}
/** The pages inside share one list, so going from a course to the next of its series shows it at once. */
export function KeepCourses({ children }: { children: React.ReactNode }) {
  const courses = useLoaded(true);
  return <Kept.Provider value={useMemo(() => ({ courses }), [courses])}>{children}</Kept.Provider>;
}

function useLoaded(on: boolean): CourseList {
  const [courses, setCourses] = useState<Course[] | null>();
  useEffect(() => {
    if (!on) return;
    let off = false;
    const load = (again: boolean) =>
      fetch("/api/skill-up/courses")
        .then((r) => (r.ok ? (r.json() as Promise<{ courses: Course[] }>) : null))
        .catch(() => null)
        // A list already shown isn't lost to a failed reload.
        .then((d) => !off && (d || !again) && setCourses(d?.courses ?? null));
    void load(false);
    const changed = () => void load(true);
    window.addEventListener(CHANGED, changed);
    return () => {
      off = true;
      window.removeEventListener(CHANGED, changed);
    };
  }, [on]);
  return courses;
}

/** The lessons this member has watched or read to the end, as "<course>/<lesson>". */
export const useWatched = () => useCareerStore((s) => s.courseLessonsWatched ?? NONE);

/** The slugs on this member's learning path, in their order. */
export const usePath = () => useCareerStore((s) => s.learningPath ?? NONE);

/** The lesson last opened in each course. */
export const useLastLessons = () => useCareerStore((s) => s.courseLastLessons ?? NO_LAST);

/** Courses on the path set aside for now. */
export const usePaused = () => useCareerStore((s) => s.coursesPaused ?? NONE);

export const courseHref = (c: Pick<Course, "slug">) => `/app/skill-up/courses/${c.slug}`;
/** Its lessons, past the page that describes it: for someone already taking it. */
export const learnHref = (c: Pick<Course, "slug">) => `${courseHref(c)}?learn=1`;
/** Opens a course already playing where it was left; `path`: as part of the learning path, which goes on to its next course. */
export const playHref = (c: Pick<Course, "slug">, path = false) => `${courseHref(c)}?play=1${path ? "&path=1" : ""}`;

/** Opens a course on this lesson, already playing, wherever they left the course. */
export const lessonHref = (c: Pick<Course, "slug">, lesson: string) => `${courseHref(c)}?play=1&lesson=${lesson}`;

/** One course, as a row that opens it, with how far this member has got. */
export function CourseLink({ course }: { course: Course }) {
  const p = courseProgress(course, useWatched());
  const done = !p.next;
  const facts = [course.note ?? "", p.watched ? (done ? "Completed" : `${p.watched} of ${p.total} lessons done`) : `${p.total} lessons`, `${courseMinutes(course)} min`].filter(Boolean);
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
