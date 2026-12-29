"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { type CourseBrief } from "@/domain/skills/courseCatalogue";
import { rupees } from "@/domain/skills/coursePrice";
import type { InterestId } from "@/domain/skills/courses";
import { topicJobSearch, type RelatedJob, type RelatedJobs } from "@/domain/skills/relatedJobs";
import { CourseCover } from "@/components/skillup/CourseCard";
import { courseHref, useLastLessons, usePath, useWatched } from "@/components/skillup/Courses";
import { cn } from "@/lib/cn";
import { readUserCookie } from "@/lib/auth/browser";
import { inferCountry, remoteOpenTo } from "@/services/jobs/normalize";
import { useCareerStore } from "@/store/career";
import { useJobsStore } from "@/store/jobs";

/**
 * The slim rows that lead from one place to another (owner, 2026-12-23 and 2026-12-29): courses and a community among
 * Find's results (CourseHints), related jobs on Skill Up, related jobs and courses in Communities. One look and one set
 * of kept answers for all of them. WonderWorks' own listings and courses, never paid advertising.
 */
export const HINT_TILE = "flex min-h-[52px] w-[72%] max-w-[320px] shrink-0 snap-start items-center gap-2.5 rounded-[12px] border border-line bg-surface p-1.5 pr-3 hover:bg-bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 md:w-auto md:min-w-0 md:max-w-none md:flex-1 md:shrink md:basis-0";
const TITLE = "block truncate text-[14px] font-semibold leading-5 text-ink";
const UNDER = "block truncate text-[12px] leading-4 text-ink-3";

export function HintRow({ label, note, busy, className, children }: { label: string; note?: string; busy?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} aria-busy={busy} className={cn("flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-3", className)}>
      <p className="shrink-0 text-[12px] font-semibold text-ink-3">
        {label}
        {note && <span className="font-normal"> · {note}</span>}
      </p>
      <div className="wj-scrollbar-none -mx-4 flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto scroll-px-4 px-4 md:mx-0 md:scroll-px-0 md:px-0">{children}</div>
    </div>
  );
}

export function CourseTile({ course: c, note }: { course: CourseBrief; /** In place of its length. */ note?: string }) {
  return (
    <Link href={courseHref(c)} className={HINT_TILE}>
      <span className="block w-[68px] shrink-0 overflow-hidden rounded-[8px]">
        <CourseCover course={c} small />
      </span>
      <span className="min-w-0 flex-1">
        <span className={TITLE}>{c.title}</span>
        <span className={UNDER}>
          {c.offer ? `${rupees(c.offer.amount)} · ` : ""}
          {note ?? `Course · ${c.lessons} lessons · ${c.minutes} min`}
        </span>
      </span>
    </Link>
  );
}

function JobTile({ job }: { job: RelatedJob }) {
  return (
    <Link href={`/app/jobs/${encodeURIComponent(job.id)}`} className={cn(HINT_TILE, "pl-3")}>
      <span className="min-w-0 flex-1" data-as-written="">
        <span className={TITLE}>{job.title}</span>
        <span className={UNDER}>{[job.company, job.place].filter(Boolean).join(" · ")}</span>
      </span>
    </Link>
  );
}

/* ---- What the rows are made of, each asked for once and kept in this browser. ---- */

const COURSES_KEEP_MS = 5 * 60_000;
/** The courses this member may open: going back and forth on Find asks nothing again. */
let keptCourses: { at: number; user: string | null; courses: Promise<CourseBrief[]> } | null = null;
function openCourses(): Promise<CourseBrief[]> {
  const user = readUserCookie() ?? null;
  if (keptCourses && keptCourses.user === user && Date.now() - keptCourses.at < COURSES_KEEP_MS) return keptCourses.courses;
  const courses = fetch("/api/skill-up/courses?brief=1").then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    return ((await r.json()) as { courses: CourseBrief[] }).courses;
  });
  const mine = { at: Date.now(), user, courses };
  keptCourses = mine;
  // A failed read isn't kept; the rows simply show no courses.
  return courses.catch(() => {
    if (keptCourses === mine) keptCourses = null;
    return [];
  });
}

/** Undefined until they're read. */
export function useOpenCourses(): CourseBrief[] | undefined {
  const [courses, setCourses] = useState<CourseBrief[]>();
  useEffect(() => {
    let off = false;
    void openCourses().then((c) => !off && setCourses(c));
    return () => {
      off = true;
    };
  }, []);
  return courses;
}

/** Courses started, finished or on the learning path: not suggested again. */
export function useMyCourses(): string[] {
  const watched = useWatched();
  const last = useLastLessons();
  const path = usePath();
  return useMemo(() => [...path, ...Object.keys(last), ...watched.map((k) => k.split("/")[0])], [path, last, watched]);
}

/** The jobs are the same for everyone, so this browser keeps them an hour and most visits ask the server nothing. */
const JOBS_KEEP_MS = 60 * 60_000;
const JOBS_KEY = "wj.relatedjobs1";
let keptJobs: { at: number; topics: Promise<RelatedJobs> } | null = null;
function relatedJobs(): Promise<RelatedJobs> {
  if (keptJobs && Date.now() - keptJobs.at < JOBS_KEEP_MS) return keptJobs.topics;
  try {
    const had = JSON.parse(localStorage.getItem(JOBS_KEY) ?? "null") as { at: number; topics: RelatedJobs } | null;
    if (had?.topics && Date.now() - had.at < JOBS_KEEP_MS) {
      keptJobs = { at: had.at, topics: Promise.resolve(had.topics) };
      return keptJobs.topics;
    }
  } catch {
    /* Blocked or unreadable: asked for. */
  }
  const at = Date.now();
  const topics = fetch("/api/skill-up/related/jobs").then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    const { topics } = (await r.json()) as { topics: RelatedJobs };
    try {
      localStorage.setItem(JOBS_KEY, JSON.stringify({ at, topics }));
    } catch {
      /* Full or blocked: kept in this tab only. */
    }
    return topics;
  });
  const mine = { at, topics };
  keptJobs = mine;
  return topics.catch(() => {
    if (keptJobs === mine) keptJobs = null;
    return {};
  });
}

const NO_JOBS: RelatedJob[] = [];
/** Shown in a row, before the way to more of them. */
const JOBS_SHOWN = 3;
/** Nearest first: in the member's own places' countries, then remote for anywhere, then the rest. */
function near(job: RelatedJob, places: string[], countries: Set<string>): number {
  if (!places.length) return 0;
  if (job.country && countries.has(job.country)) return 0;
  return job.remote && remoteOpenTo({ location: job.place, workMode: "remote" }, places) ? 1 : 2;
}

/** The jobs a subject leads to, nearest first, without those this member put aside or found closed. */
export function useRelatedJobs(/** False: nothing to show them for, so they aren't asked for. */ wanted = true): (topic: InterestId) => RelatedJob[] {
  const [topics, setTopics] = useState<RelatedJobs>({});
  useEffect(() => {
    if (!wanted) return;
    let off = false;
    void relatedJobs().then((t) => !off && setTopics(t));
    return () => {
      off = true;
    };
  }, [wanted]);
  const places = useCareerStore((s) => s.dna.preferredLocations);
  const rejected = useJobsStore((s) => s.rejected);
  const closed = useJobsStore((s) => s.closed);
  return useMemo(() => {
    const countries = new Set(places.map(inferCountry).filter(Boolean));
    return (topic) => {
      const list = topics[topic]?.filter((j) => !rejected[j.id] && !closed[j.id]);
      if (!list?.length) return NO_JOBS;
      // Among those as near, one of each title before a second of any: three different jobs say more than one job three times.
      const times = new Map<string, number>();
      return list
        .map((job) => {
          const key = `${near(job, places, countries)}|${job.title.toLowerCase()}`;
          const nth = times.get(key) ?? 0;
          times.set(key, nth + 1);
          return { job, far: near(job, places, countries), nth };
        })
        .sort((a, b) => a.far - b.far || a.nth - b.nth)
        .map((x) => x.job);
    };
  }, [topics, places, rejected, closed]);
}
export function useTopicJobs(topic: InterestId | undefined): RelatedJob[] {
  const jobs = useRelatedJobs(!!topic);
  return useMemo(() => (topic ? jobs(topic).slice(0, JOBS_SHOWN) : NO_JOBS), [jobs, topic]);
}

/** A subject's jobs, with its courses beside them where asked, and the way to more in Find. Nothing when there are none. */
export function RelatedRow({ topic, courses, className }: { topic: InterestId; courses?: CourseBrief[]; className?: string }) {
  const jobs = useTopicJobs(topic);
  const search = topicJobSearch(topic);
  if (!jobs.length && !courses?.length) return null;
  const tiles = [jobs.slice(0, 1).map((j) => <JobTile key={j.id} job={j} />), courses?.map((c) => <CourseTile key={c.slug} course={c} />), jobs.slice(1, courses?.length ? 2 : undefined).map((j) => <JobTile key={j.id} job={j} />)];
  return (
    <HintRow label={!courses?.length ? "Related jobs" : jobs.length ? "Related jobs and courses" : "Related courses"} className={className}>
      {tiles}
      {jobs.length > 0 && (
        <Link href={`/app/jobs?search=${encodeURIComponent(search)}&mode=full_time`} className={cn(HINT_TILE, "w-auto pl-3 md:flex-none")}>
          <span className="min-w-0 flex-1">
            <span className={TITLE}>More jobs</span>
            <span className={UNDER}>{search}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-ink-4" aria-hidden />
        </Link>
      )}
    </HintRow>
  );
}

