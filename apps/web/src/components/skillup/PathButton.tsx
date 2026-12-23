"use client";
import { Check, Plus } from "lucide-react";
import type { Course } from "@/domain/skills/courses";
import { Button } from "@/components/common/Button";
import { usePath } from "@/components/skillup/Courses";
import { useCareerStore } from "@/store/career";
import { cn } from "@/lib/cn";

/** Puts a course on the member's learning path, or takes it off: a round + on a card, a worded button on the course's page. */
export function PathButton({ course, round, className }: { course: Pick<Course, "slug" | "title">; round?: boolean; className?: string }) {
  const on = usePath().includes(course.slug);
  const toggle = useCareerStore((s) => s.toggleLearningPath);
  const Icon = on ? Check : Plus;
  if (!round)
    return (
      <Button variant={on ? "secondary" : "outline"} aria-pressed={on} icon={<Icon className="size-4" aria-hidden />} onClick={() => toggle(course.slug)} className={className}>
        {on ? "In my learning path" : "Add to my learning path"}
      </Button>
    );
  return (
    <button type="button" aria-pressed={on} aria-label={`${course.title}: in my learning path`} title={on ? "In my learning path" : "Add to my learning path"} onClick={() => toggle(course.slug)} className={cn("grid size-11 place-items-center rounded-full", className)}>
      <span className={cn("grid size-8 place-items-center rounded-full transition-colors", on ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100")}>
        <Icon className="size-4" strokeWidth={2.4} aria-hidden />
      </span>
    </button>
  );
}
