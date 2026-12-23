"use client";
import { GraduationCap } from "lucide-react";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { CourseLink, useCourses } from "@/components/skillup/Courses";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";

/** Every WonderWorks course this member may open, under its area. */
export default function CoursesPage() {
  const courses = useCourses();
  if (courses === undefined) return <PageLoading label="Opening the courses…" />;
  if (courses === null) return <ErrorState title="Couldn't open the courses" body="Check your connection and try again." actions={[{ label: "Try again", onClick: () => window.location.reload() }, { label: "Back to Skill Up", href: "/app/skill-up", variant: "outline" }]} />;
  if (!courses.length) return <EmptyState icon={<GraduationCap className="size-5" aria-hidden />} title="No courses open yet" body="WonderWorks' own courses will be listed here." action={{ label: "Back to Skill Up", href: "/app/skill-up" }} />;
  const areas = [...new Set(courses.map((c) => c.area))];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ href: "/app/skill-up", label: "Skill Up" }} title="WonderWorks courses" description="Short video lessons, free to watch." />
      <div className="flex flex-col gap-6">
        {areas.map((area, i) => (
          <section key={area} aria-labelledby={`area-${i}`}>
            <h2 id={`area-${i}`} className="mb-2 text-[15px] font-semibold text-ink">
              {area}
            </h2>
            <ul className="flex flex-col gap-2">
              {courses
                .filter((c) => c.area === area)
                .map((c) => (
                  <li key={c.slug}>
                    <CourseLink course={c} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
