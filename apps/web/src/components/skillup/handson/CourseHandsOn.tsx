"use client";
import { useEffect, useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { Lock, Maximize, Minimize } from "lucide-react";
import type { Course } from "@/domain/skills/courses";
import { Button } from "@/components/common/Button";
import { cn } from "@/lib/cn";

const Waiting = () => <p className="grid h-[640px] place-items-center text-[14px] text-ink-3">Opening…</p>;

/** What each course has to try, by its slug. Loaded only on that course's page, once the section is close. */
const ACTIVITIES: Record<string, ComponentType> = {
  "quantum-gates-and-entanglement": dynamic(() => import("./BlochPlayground"), { ssr: false, loading: Waiting }),
};

/** There is something to try in this course. */
export const hasHandsOn = (slug: string) => slug in ACTIVITIES;

/**
 * Full screen for a section (owner, 2026-12-24): the browser's own where it has it, else (an iPhone) the section laid over
 * the whole page. Escape or the button leaves either. The section stays the same element, so nothing in it starts over.
 */
function useFullScreen(box: React.RefObject<HTMLElement | null>) {
  const [full, setFull] = useState<"own" | "over" | null>(null);
  useEffect(() => {
    const changed = () => setFull((was) => (document.fullscreenElement && document.fullscreenElement === box.current ? "own" : was === "own" ? null : was));
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, [box]);
  useEffect(() => {
    if (full !== "over") return;
    const page = document.documentElement;
    const before = page.style.overflow;
    page.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFull(null);
    document.addEventListener("keydown", key);
    return () => {
      page.style.overflow = before;
      document.removeEventListener("keydown", key);
    };
  }, [full]);
  const toggle = async () => {
    if (full === "over") return setFull(null);
    if (full === "own") return void document.exitFullscreen().catch(() => {});
    try {
      if (!document.fullscreenEnabled || !box.current) throw new Error("none here");
      await box.current.requestFullscreen({ navigationUI: "hide" });
    } catch {
      setFull("over");
    }
  };
  return { full: !!full, toggle };
}

/** Practical work for the course, on every one (owner, 2026-12-24: "for every course create a section called hands on", "keep it empty by default"). */
export function CourseHandsOn({ course }: { course: Course }) {
  const Activity = ACTIVITIES[course.slug];
  const box = useRef<HTMLElement>(null);
  const { full, toggle } = useFullScreen(box);
  return (
    <section ref={box} id="hands-on" aria-labelledby="hands-on-title" data-full={full || undefined} className={cn("group/full min-w-0 bg-surface", full ? "fixed inset-0 z-[120] overflow-y-auto px-4 pb-6 md:px-8" : "scroll-mt-[calc(5rem+var(--tabs,0px))] rounded-[18px] border border-line p-4 md:p-5")}>
      <div className={cn("flex min-h-10 items-center justify-between gap-3", full && "sticky top-0 z-10 -mx-4 bg-surface px-4 py-2 md:-mx-8 md:px-8")}>
        <h2 id="hands-on-title" className="text-[17px] font-semibold text-ink">
          Hands on
        </h2>
        {Activity && !course.locked && (
          <Button variant="ghost" size="sm" onClick={() => void toggle()} icon={full ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}>
            {full ? "Exit full screen" : "Full screen"}
          </Button>
        )}
      </div>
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
