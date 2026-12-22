"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, PlayCircle } from "lucide-react";
import { courseMinutes, lessonsOf, type Course } from "@/domain/skills/courses";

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

export const courseHref = (c: Pick<Course, "slug">) =>
  `/app/skill-up/courses/${c.slug}`;

/** One course, as a row that opens it. */
export function CourseLink({ course }: { course: Course }) {
  return (
    <Link
      href={courseHref(course)}
      className="flex min-h-[64px] items-center gap-3 rounded-[16px] border border-brand-200 bg-brand-50/40 px-4 py-3 hover:bg-brand-50"
    >
      <PlayCircle className="size-6 shrink-0 text-brand-600" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">
          {course.title}
        </span>
        <span className="block text-[12px] text-ink-3">
          {course.status === "draft"
            ? "Draft, only admins see this"
            : "Free WonderWorks course"}{" "}
          · {lessonsOf(course).length} lessons · {courseMinutes(course)} min
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
    </Link>
  );
}

/** Skill Up's own courses. Nothing at all when there are none to open. */
export function Courses({ courses }: { courses: Course[] | null | undefined }) {
  if (!courses?.length) return null;
  return (
    <section aria-labelledby="ww-courses" className="mb-6">
      <h2 id="ww-courses" className="mb-2 text-[15px] font-semibold text-ink">
        WonderWorks courses
      </h2>
      <ul className="flex flex-col gap-2">
        {courses.map((c) => (
          <li key={c.slug}>
            <CourseLink course={c} />
          </li>
        ))}
      </ul>
    </section>
  );
}
