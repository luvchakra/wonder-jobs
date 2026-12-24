"use client";
import { useEffect, useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { Lock } from "lucide-react";
import type { Course } from "@/domain/skills/courses";

const Waiting = () => <p className="grid h-[640px] place-items-center text-[14px] text-ink-3">Opening…</p>;

/** What each course has to try, by its slug. Loaded only on that course's page, once the section is close. */
const ACTIVITIES: Record<string, ComponentType> = {
  "quantum-gates-and-entanglement": dynamic(() => import("./BlochPlayground"), { ssr: false, loading: Waiting }),
};

/** Practical work for the course, on every one (owner, 2026-12-24: "for every course create a section called hands on", "keep it empty by default"). */
export function CourseHandsOn({ course }: { course: Course }) {
  const Activity = ACTIVITIES[course.slug];
  return (
    <section id="hands-on" aria-labelledby="hands-on-title" className="min-w-0 scroll-mt-20 rounded-[18px] border border-line bg-surface p-4 md:p-5">
      <h2 id="hands-on-title" className="text-[17px] font-semibold text-ink">
        Hands on
      </h2>
      {!Activity ? (
        <p className="mt-2 text-[14px] text-ink-3">Nothing here yet.</p>
      ) : course.locked ? (
        <p className="mt-2 flex items-center gap-2 text-[14px] text-ink-3">
          <Lock className="size-4 shrink-0" aria-hidden />
          Opens when you buy the course.
        </p>
      ) : (
        <WhenNear>
          <Activity />
        </WhenNear>
      )}
    </section>
  );
}

/** Its contents once the learner has scrolled nearly to it: a page opened for the lessons doesn't load the 3D library. */
function WhenNear({ children }: { children: React.ReactNode }) {
  const mark = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !mark.current) return;
    const watch = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px 0px" });
    watch.observe(mark.current);
    return () => watch.disconnect();
  }, [near]);
  return near ? (
    children
  ) : (
    <div ref={mark}>
      <Waiting />
    </div>
  );
}
