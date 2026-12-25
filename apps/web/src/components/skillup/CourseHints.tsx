"use client";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { coursesForFind, coursesPicked, prefsFromProfile, type CourseBrief } from "@/domain/skills/courseCatalogue";
import { rupees } from "@/domain/skills/coursePrice";
import { CourseCover } from "@/components/skillup/CourseCard";
import { CommunitiesHint, CommunityHint, useCommunityFor } from "@/components/network/CommunityHint";
import { cn } from "@/lib/cn";
import { readUserCookie } from "@/lib/auth/browser";
import { useCareerStore } from "@/store/career";
import { usePicks } from "@/components/skillup/usePicks";
import { courseHref, useLastLessons, usePath, useWatched } from "@/components/skillup/Courses";

const KEEP_MS = 5 * 60_000;
const CARD = "flex min-h-[52px] w-[72%] max-w-[320px] shrink-0 snap-start items-center gap-2.5 rounded-[12px] border border-line bg-surface p-1.5 pr-3 hover:bg-bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 md:w-auto md:min-w-0 md:max-w-none md:flex-1 md:shrink md:basis-0";
const NONE: string[][] = [];
const NO_TITLES: string[] = [];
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
 * Skill Up courses and a community, as one slim row among Find's results in every module (owner, 2026-12-23: "start
 * suggesting relevant courses, keep it compact", "add the suggestions in every category of find"): what a
 * model picks for the search (`usePicks`), its place held until it answers. Matching by words (`coursesForFind`) is only for
 * when no model is asked or it can't answer. No course shows when none fits, and the way to all communities when no community does. A list item for `ResultsGrid`'s `between`.
 * A course already started, finished or on the learning path isn't suggested.
 */
export function CourseHints({ query, skills = NONE, titles, noun, module, about, settled, ai = true }: { query: string; /** What each listing found asks for; keep the array stable. */ skills?: string[][]; /** Their titles, in the same order. */ titles: string[]; /** "jobs" */ noun: string; module: string; /** What the module is about, when the search says nothing. */ about?: string; /** No search is running, so the listings are all here and a model may be asked. */ settled: boolean; /** False where a search is never sent to a model. */ ai?: boolean }) {
  const [courses, setCourses] = useState<CourseBrief[]>();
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
  const dna = useCareerStore((s) => s.dna);
  const chosen = useCareerStore((s) => s.coursePrefs);
  const interests = useMemo(() => (chosen ?? prefsFromProfile(dna)).interests, [chosen, dna]);
  // While a search runs its listings keep arriving: the cards come first, this row catches up.
  const found = useDeferredValue(skills);
  const named = useDeferredValue(titles);
  const answer = usePicks({ query, module, titles, skills, settled, ai });
  const waiting = answer === "waiting";
  const picks = waiting ? undefined : answer;
  const hints = useMemo(() => {
    // Titles say a listing's field only where listings name skills: a sofa's title or a pro's says nothing to learn.
    const o = { query, skills: found, titles: found.length ? named : NO_TITLES, about, interests, max: 2, skip: [...path, ...Object.keys(last), ...watched.map((k) => k.split("/")[0])] };
    return picks ? coursesPicked(courses ?? [], picks.courses, o) : coursesForFind(courses ?? [], o);
  }, [courses, picks, query, found, named, about, interests, path, last, watched]);
  const fitting = useCommunityFor(query, module);
  const community = picks ? picks.community : fitting;
  if (!courses) return null;
  const card = ({ course: c, asked }: (typeof hints)[number]) => (
    <Link key={c.slug} href={courseHref(c)} className={CARD}>
      <span className="block w-[68px] shrink-0 overflow-hidden rounded-[8px]">
        <CourseCover course={c} small />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold leading-5 text-ink">{c.title}</span>
        <span className="block truncate text-[12px] leading-4 text-ink-3">
          {c.offer ? `${rupees(c.offer.amount)} · ` : ""}
          {asked ? `${asked.listings} ${noun} ask for ${asked.skill}` : `Course · ${c.lessons} lessons · ${c.minutes} min`}
        </span>
      </span>
    </Link>
  );
  return (
    <li className="col-span-full">
      <div role="group" aria-label="Learn and connect" aria-busy={waiting} className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-3">
        <p className="shrink-0 text-[12px] font-semibold text-ink-3">Learn and connect{picks && (hints.length > 0 || community) && <span className="font-normal"> · Picked by AI</span>}</p>
        {/* The community comes second, so on a phone it shows beside the first course before any swipe. */}
        <div className="wj-scrollbar-none -mx-4 flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto scroll-px-4 px-4 md:mx-0 md:scroll-px-0 md:px-0">
          {waiting ? (
            [0, 1].map((i) => <span key={i} aria-hidden className={cn(CARD, "bg-bg-soft motion-safe:animate-pulse")} />)
          ) : (
            <>
              {hints.slice(0, 1).map(card)}
              {community ? <CommunityHint c={community} className={CARD} /> : <CommunitiesHint className={CARD} />}
              {hints.slice(1).map(card)}
            </>
          )}
        </div>
      </div>
    </li>
  );
}
