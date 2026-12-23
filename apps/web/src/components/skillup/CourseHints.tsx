"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { coursesForSearch, type CourseBrief } from "@/domain/skills/courseCatalogue";
import { rupees } from "@/domain/skills/coursePrice";
import { CourseCover } from "@/components/skillup/CourseCard";
import { CommunityHint, useCommunityFor } from "@/components/network/CommunityHint";
import { readUserCookie } from "@/lib/auth/browser";
import { courseHref, useLastLessons, usePath, useWatched } from "@/components/skillup/Courses";

const KEEP_MS = 5 * 60_000;
const CARD = "flex min-h-[52px] w-[80%] max-w-[320px] shrink-0 snap-start items-center gap-2.5 rounded-[12px] border border-line bg-surface p-1.5 pr-3 hover:bg-bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 md:w-auto md:min-w-0 md:max-w-none md:flex-1 md:shrink md:basis-0";
const NO_SKILLS: string[][] = [];
/** The courses this member may open, asked for once and kept a few minutes: going back and forth on Find asks nothing again. */
let kept: { at: number; user: string | null; courses: Promise<CourseBrief[]> } | null = null;
function openCourses(): Promise<CourseBrief[]> {
  const user = readUserCookie() ?? null;
  if (kept && kept.user === user && Date.now() - kept.at < KEEP_MS) return kept.courses;
  const courses = fetch("/api/skill-up/courses?brief=1").then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    return ((await r.json()) as { courses: CourseBrief[] }).courses;
  });
  const mine = { at: Date.now(), user, courses };
  kept = mine;
  // A failed read isn't kept; the results simply show no courses.
  return courses.catch(() => {
    if (kept === mine) kept = null;
    return [];
  });
}

/**
 * Skill Up courses that go with what was searched, as one slim row among Find's results (owner, 2026-12-23: "start
 * suggesting relevant courses, keep it compact"), with the community that best fits it. A list item for `ResultsGrid`'s `between`. Nothing when neither
 * fits. A course already started, finished or on the learning path isn't suggested.
 */
export function CourseHints({ query, skills = NO_SKILLS, noun }: { query: string; /** What each listing found asks for; keep the array stable. */ skills?: string[][]; /** "jobs" */ noun: string }) {
  const [courses, setCourses] = useState<CourseBrief[]>([]);
  useEffect(() => {
    let off = false;
    void openCourses().then((c) => !off && setCourses(c));
    return () => {
      off = true;
    };
  }, []);
  const watched = useWatched();
  const last = useLastLessons();
  const path = usePath();
  const hints = useMemo(() => coursesForSearch(courses, { query, skills, skip: [...path, ...Object.keys(last), ...watched.map((k) => k.split("/")[0])] }), [courses, query, skills, path, last, watched]);
  const community = useCommunityFor(query);
  if (!hints.length && !community) return null;
  // Three to a row: a community takes the third course's place.
  const shown = community ? hints.slice(0, 2) : hints;
  const label = !community ? "Courses for this search" : shown.length ? "Courses and community" : "Community for this search";
  return (
    <li className="col-span-full">
      <div role="group" aria-label={label} className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-3">
        <p className="shrink-0 text-[12px] font-semibold text-ink-3">{label}</p>
        <div className="wj-scrollbar-none -mx-4 flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto scroll-px-4 px-4 md:mx-0 md:scroll-px-0 md:px-0">
          {shown.map(({ course: c, asked }) => (
            <Link key={c.slug} href={courseHref(c)} className={CARD}>
              <span className="block w-[68px] shrink-0 overflow-hidden rounded-[8px]">
                <CourseCover course={c} small />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold leading-5 text-ink">{c.title}</span>
                <span className="block truncate text-[12px] leading-4 text-ink-3">{c.offer ? `${rupees(c.offer.amount)} · ` : ""}{asked ? `${asked.listings} ${noun} ask for ${asked.skill}` : `${c.lessons} lessons · ${c.minutes} min`}</span>
              </span>
            </Link>
          ))}
          {community && <CommunityHint c={community} className={CARD} />}
        </div>
      </div>
    </li>
  );
}
