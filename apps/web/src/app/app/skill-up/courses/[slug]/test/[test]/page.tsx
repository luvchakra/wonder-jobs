"use client";
import { use } from "react";
import { GraduationCap } from "lucide-react";
import { isTestId } from "@/domain/skills/study";
import { EmptyState, ErrorState, PageLoading } from "@/components/common/States";
import { useCourses } from "@/components/skillup/Courses";
import { TestRoom } from "@/components/skillup/study/TestRoom";
import { useStudy } from "@/components/skillup/study/useStudy";

/** A course's quiz, final assessment or certification exam (`quiz-1`, `assessment`, `exam`), over the whole screen. */
export default function TestPage({ params }: { params: Promise<{ slug: string; test: string }> }) {
  const { slug, test } = use(params);
  const courses = useCourses();
  const { study } = useStudy(slug);
  if (courses === undefined || study === undefined) return <PageLoading label="Opening the test…" />;
  const back = { label: "Back to the course", href: `/app/skill-up/courses/${slug}?learn=1` };
  if (courses === null || typeof study === "string") return <ErrorState page title="Couldn't open the test" body={typeof study === "string" ? study : "Check your connection and try again."} actions={[{ label: "Try again", onClick: () => window.location.reload() }, { ...back, variant: "outline" }]} />;
  const course = courses.find((c) => c.slug === slug);
  if (!course || !study || !isTestId(test)) return <EmptyState page icon={<GraduationCap className="size-5" aria-hidden />} title="This test isn't available" body="It may not be open yet." action={back} />;
  return <TestRoom key={test} course={course} study={study} test={test} />;
}
