"use client";
import { useDeferredValue, useMemo } from "react";
import { coursesForFind, coursesPicked, fieldsIn, prefsFromProfile } from "@/domain/skills/courseCatalogue";
import { CommunitiesHint, CommunityHint, useCommunityFor } from "@/components/network/CommunityHint";
import { cn } from "@/lib/cn";
import { useCareerStore } from "@/store/career";
import { usePicks } from "@/components/skillup/usePicks";
import { CourseTile, HINT_TILE, HintRow, RelatedRow, useMyCourses, useOpenCourses, useTopicJobs } from "@/components/skillup/RelatedRow";

const NONE: string[][] = [];
const NO_TITLES: string[] = [];
interface Search {
  query: string;
  /** What each listing found asks for; keep the array stable. */
  skills?: string[][];
  /** Their titles, in the same order. */
  titles: string[];
  /** "jobs" */
  noun: string;
  module: string;
  /** What the module is about, when the search says nothing. */
  about?: string;
  /** No search is running, so the listings are all here and a model may be asked. */
  settled: boolean;
  /** False where a search is never sent to a model. */
  ai?: boolean;
}
/** The first row's two courses, and two for each row further down. */
const FIRST = 2;
const MOST = 6;

/** The courses that go with a search, best first, and the community picked with them. */
function useHints({ query, skills = NONE, titles, module, about, settled, ai = true }: Search) {
  const courses = useOpenCourses();
  const skip = useMyCourses();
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
    const o = { query, skills: found, titles: found.length ? named : NO_TITLES, about, interests, max: MOST, skip };
    return picks ? coursesPicked(courses ?? [], picks.courses, o) : coursesForFind(courses ?? [], o);
  }, [courses, picks, query, found, named, about, interests, skip]);
  return { courses, waiting, picks, hints };
}
const about = ({ asked }: { asked?: { skill: string; listings: number } }, noun: string) => (asked ? `${asked.listings} ${noun} ask for ${asked.skill}` : undefined);

/**
 * Skill Up courses and a community, as one slim row among Find's results in every module (owner, 2026-12-23: "start
 * suggesting relevant courses, keep it compact", "add the suggestions in every category of find"): what a
 * model picks for the search (`usePicks`), its place held until it answers. Matching by words (`coursesForFind`) is only for
 * when no model is asked or it can't answer. No course shows when none fits, and the way to all communities when no community does. A list item for `ResultsGrid`'s `between`.
 * A course already started, finished or on the learning path isn't suggested.
 */
export function CourseHints(search: Search) {
  const { courses, waiting, picks, hints } = useHints(search);
  const fitting = useCommunityFor(search.query, search.module);
  const community = picks ? picks.community : fitting;
  if (!courses) return null;
  const card = (h: (typeof hints)[number]) => <CourseTile key={h.course.slug} course={h.course} note={about(h, search.noun)} />;
  return (
    <li className="col-span-full">
      <HintRow label="Learn and connect" note={picks && (hints.length > 0 || community) ? "Picked by AI" : undefined} busy={waiting}>
        {waiting ? (
          [0, 1].map((i) => <span key={i} aria-hidden className={cn(HINT_TILE, "bg-bg-soft motion-safe:animate-pulse")} />)
        ) : (
          <>
            {hints.slice(0, 1).map(card)}
            {/* The community comes second, so on a phone it shows beside the first course before any swipe. */}
            {community ? <CommunityHint c={community} className={HINT_TILE} /> : <CommunitiesHint className={HINT_TILE} />}
            {hints.slice(1, FIRST).map(card)}
          </>
        )}
      </HintRow>
    </li>
  );
}

/**
 * A slim row further down a long list on Find (owner, 2026-12-29: "you can put it randomly after every 3, 4 entries …
 * few and far in between"): never what a row above it showed. Outside Jobs, `at` 1 is the jobs the searched subject leads
 * to; the others are the next courses that fit. Nothing when nothing fits, for a list no words were searched for, or where
 * what is searched says nothing about work (`ai` false).
 */
export function FurtherHints({ at, ...search }: Search & { at: number }) {
  const { waiting, picks, hints } = useHints(search);
  const jobsHere = search.module !== "jobs";
  const topic = jobsHere && at === 1 ? fieldsIn(search.query).find((f) => f.sure)?.id : undefined;
  const jobs = useTopicJobs(topic);
  if (waiting || !search.query.trim() || search.ai === false) return null;
  if (jobs.length) return <li className="col-span-full"><RelatedRow topic={topic!} /></li>;
  const from = FIRST * (jobsHere && at > 1 ? at - 1 : at);
  const next = jobsHere && at === 1 ? [] : hints.slice(from, from + FIRST);
  if (!next.length) return null;
  return (
    <li className="col-span-full">
      <HintRow label="More courses" note={picks ? "Picked by AI" : undefined}>
        {next.map((h) => (
          <CourseTile key={h.course.slug} course={h.course} note={about(h, search.noun)} />
        ))}
      </HintRow>
    </li>
  );
}
