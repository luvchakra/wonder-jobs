"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { lessonsOf, type Course } from "@/domain/skills/courses";
import type { CourseSeries } from "@/domain/skills/courseSeries";
import { lengthOf, secondsOf } from "@/domain/skills/coursePage";
import { coverLook } from "@/components/skillup/CourseCard";
import { courseHref, learnHref } from "@/components/skillup/Courses";
import { UNDER_BAR } from "@/components/skillup/pinned";
import { cn } from "@/lib/cn";

/** The tab just pressed: each course is a page of its own, so the next one takes the keyboard's place back. */
let pressed: string | null = null;

/**
 * The top of a course that is one of a series (owner, 2026-12-24): the series' cover and a tab for each of its courses,
 * by level, which stay in view as the page scrolls. A tab is a link to that course's own page. Beside the lessons it's the tabs alone, and they keep to the lessons.
 */
export function SeriesHeader({ course, series, lessons, still }: { course: Course; series: CourseSeries; /** On the lessons, not the page about the course. */ lessons?: boolean; /** Under the lesson's video, which has the top of the page: the tabs scroll with it. */ still?: boolean }) {
  const row = useRef<HTMLUListElement>(null);
  const here = useRef<HTMLAnchorElement>(null);
  const start = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const tab = here.current;
    if (!tab || !row.current) return;
    // The current tab in view, where the row is wider than the screen.
    row.current.scrollLeft = tab.offsetLeft - (row.current.clientWidth - tab.offsetWidth) / 2;
    if (pressed === course.slug) {
      tab.focus({ preventScroll: true });
      if (still) window.scrollTo({ top: 0, behavior: "instant" });
      // Pressed from further down the last course: this one starts at its top, under the tabs.
      const at = getComputedStyle(bar.current!);
      const past = start.current!.getBoundingClientRect().top - (parseFloat(at.top) || 0) - (parseFloat(at.getPropertyValue("--wj-top-hidden")) || 0);
      if (past < 0 && !still) window.scrollBy({ top: past, behavior: "instant" });
    }
    pressed = null;
  }, [course.slug, still]);
  const all = series.tabs.flatMap((t) => lessonsOf(t.course));
  return (
    <>
      {!lessons && (
        <div className="overflow-hidden rounded-t-[16px] border border-b-0 border-line lg:rounded-t-[18px]">
          <Cover series={series} facts={`${series.tabs.length} courses · ${all.length} lessons`} time={lengthOf(secondsOf(all))} />
        </div>
      )}
      <div ref={start} />
      <nav ref={bar} aria-label={`${series.name} series`} className={cn("z-20 mb-4 overflow-hidden rounded-b-[16px] border border-line bg-surface lg:mb-6 lg:rounded-b-[18px] [@media(max-height:520px)]:static", lessons ? "rounded-t-[16px] lg:rounded-t-[18px]" : "border-t-0", !still && "sticky", !still && UNDER_BAR)}>
        <ul ref={row} className="relative flex overflow-x-auto px-1 [scrollbar-width:none] lg:px-5">
          {series.tabs.map(({ course: c, label }) => {
            const on = c.slug === course.slug;
            return (
              <li key={c.slug} className="flex-1 shrink-0 lg:flex-none">
                <Link
                  ref={on ? here : undefined}
                  href={lessons ? learnHref(c) : courseHref(c)}
                  scroll={false}
                  aria-current={on ? "page" : undefined}
                  onClick={(e) => {
                    if (!on && !e.metaKey && !e.ctrlKey && !e.shiftKey) pressed = c.slug;
                  }}
                  className={cn("relative flex min-h-12 items-center justify-center whitespace-nowrap px-2 text-[14px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand-500 sm:px-3 lg:px-5 lg:text-[15px]", on ? "text-brand-700 after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-brand-600" : "text-ink-3 hover:text-ink")}
                >
                  {label}
                  <span className="sr-only">: {c.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** On a phone a slim band, so that Start course is on the first screen (owner, 2026-12-24: "Shrink the phone cover"). */
function Cover({ series, facts, time }: { series: CourseSeries; facts: string; /** Left out on a phone, where it would wrap. */ time: string }) {
  const look = coverLook(series.tabs[0].course);
  return (
    <div className={cn("relative isolate aspect-[5/1] min-h-[66px] overflow-hidden bg-gradient-to-br text-white sm:aspect-[4/1]", look.colours)}>
      {series.cover ? (
        <picture>
          <source media="(min-width: 640px)" srcSet={series.cover.wide} width={1920} height={480} />
          <img src={series.cover.phone} alt="" width={1080} height={216} decoding="sync" fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover" />
        </picture>
      ) : (
        <span aria-hidden className="absolute inset-y-0 right-[8%] -z-10 grid place-items-center [&_svg]:size-11 [&_svg]:opacity-80 sm:[&_svg]:size-20 md:[&_svg]:size-32">
          {look.icon}
        </span>
      )}
      <div className="flex h-full w-[66%] flex-col justify-center gap-0.5 pl-3.5 sm:w-[53%] sm:gap-1.5 sm:pl-6 md:gap-3 md:pl-8">
        <p className="text-balance text-[16px] font-extrabold leading-[1.15] tracking-tight [text-shadow:0_2px_10px_rgb(0_0_0/0.45)] sm:text-[26px] md:text-[34px] lg:text-[42px]">{series.name}</p>
        <p className="text-[12px] font-medium leading-4 text-white/90 [text-shadow:0_1px_6px_rgb(0_0_0/0.5)] sm:text-[14px] sm:leading-normal md:text-[16px]">
          {facts}
          <span className="max-md:hidden"> · {time}</span>
        </p>
      </div>
    </div>
  );
}
