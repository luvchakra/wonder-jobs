"use client";
import { fewFound, fewLine } from "@/domain/jobs/fewFound";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { wordsQuery } from "@/domain/jobs/latest";
import { useRouter, useSearchParams } from "next/navigation";
import { GitCompareArrows, Search, X } from "lucide-react";
import { EmptyState } from "@/components/common/States";
import type { CanonicalJob, FitLabel, JobMatch } from "@/domain/jobs/types";
import { useJobsStore } from "@/store/jobs";
import { useApplicationsStore } from "@/store/applications";
import { useDebounced } from "@/lib/useDebounce";
import { useNow } from "@/lib/motion";
import { Button } from "@/components/common/Button";
import { useUIStore } from "@/store/ui";
import { CLOSEST_LINE } from "@/wonderworks/find/closest";
import { ClosestNote, ResultsGrid, ResultsLine, ShowMore } from "@/wonderworks/find/parts";
import { JobCard } from "@/modules/jobs/components/JobCard";
import { EASY_APPLY_SOURCE, JobFiltersBar, SortMenu, type SourceSearch } from "@/modules/jobs/components/JobFilters";
import { CourseHints, FurtherHints } from "@/components/skillup/CourseHints";
import { savedTextMatches } from "@/domain/jobs/savedText";
import { FilteredBreakdown } from "@/modules/jobs/components/FilteredBreakdown";
import { CLEAR_FILTERS_PATCH, closestJobs } from "@/domain/jobs/closest";
import { applyJobFilters } from "@/domain/jobs/filterExplain";
import { findModeOf } from "@/domain/jobs/findMode";
import { JOB_TYPE_LABEL, jobTypeOf } from "@/domain/jobs/jobType";
import { alsoInOtherMode, otherModeCopy, otherModeFilters } from "@/domain/jobs/otherMode";
import { hiddenTag, revealedIds, showHiddenLabel } from "@/domain/jobs/showHidden";
import { placesOnly } from "@/domain/jobs/searchScope";
import { fieldTerms } from "@/services/jobs/matching";
import { deriveSearchIntent } from "@/services/jobs/searchIntent";
import { useCareerStore } from "@/store/career";
import { useLinkCheck } from "@/lib/useLinkCheck";
import { track } from "@/lib/analytics";
import { toast } from "@/components/feedback/Toast";
import { useBottomBar } from "@/wonderworks/chrome/MobileNav";
import { jobBriefKey, useCompanyBriefs } from "./useCompanyBriefs";
import type { CompanyBrief } from "@/domain/jobslake/companies";
import { cardStatus } from "@/domain/applications/cardStatus";
import type { Tone } from "@/components/common/Badge";

const PAGE = 24;
/** How many of the other mode's jobs show under the list ("Also full-time"); "See all" opens the rest. */
const ALSO_SHOWN = 3;

/**
 * The job list: search box, cards, compare, "Why was this filtered". The jobs come first on the page;
 * `header` is only for a line that must be seen before them (a search in progress), `footer` for
 * everything else (what was searched, roles, notes). `savedOnly` makes it the Saved shortlist. `searched`
 * (the search behind the jobs on screen) gives the one line above them: how many, for what, where, from how many sources.
 */
export function JobsBoard({ header, footer, lead, refineTop, searchAs, empty, sourceSearch, searched, searching, partTimeMiss, savedOnly = false, switchedTo }: { /** Another profile was picked under "Search as" than the one the list was found as: its name, and the list is set aside until Search. */ switchedTo?: { name: string; was: string }; header?: React.ReactNode; footer?: React.ReactNode; /** Full Time's role line, handed to the filter bar (JobFiltersBar's `lead`). */ lead?: React.ReactNode; refineTop?: React.ReactNode; searchAs?: { set: boolean; clear: () => void }; empty: React.ReactNode; sourceSearch?: SourceSearch; searched?: { query: string; locations: string[]; /** A role's or typed search (not the profile's own). */ focused?: boolean; /** The sources it asked (empty: every enabled one). */ sourceIds?: string[] } | null; /** Shown in place of an empty list while a search runs. */ searching?: React.ReactNode; /** Part Time's last search found nothing: what it was for. */ partTimeMiss?: string | null; savedOnly?: boolean }) {
  const params = useSearchParams();
  const jobs = useJobsStore((s) => s.jobs);
  const order = useJobsStore((s) => s.order);
  const matches = useJobsStore((s) => s.matches);
  const saved = useJobsStore((s) => s.saved);
  const removedFromPipeline = useJobsStore((s) => s.removedFromPipeline);
  const rejected = useJobsStore((s) => s.rejected);
  const save = useJobsStore((s) => s.save);
  const unsave = useJobsStore((s) => s.unsave);
  const filters = useJobsStore((s) => s.filters);
  const setFilters = useJobsStore((s) => s.setFilters);
  const sort = useJobsStore((s) => s.sort);
  const sources = useJobsStore((s) => s.sources);
  const refine = useJobsStore((s) => s.refine);
  const applications = useApplicationsStore((s) => s.applications);
  const now = useNow();
  const [limit, setLimit] = useState(PAGE);
  const [compare, setCompare] = useState<string[]>([]);
  const router = useRouter();
  // Stable across renders, so a card re-renders only when its own job, score or state changes — not on
  // every progress event of a running search.
  const toggleSave = useCallback((id: string) => (useJobsStore.getState().saved[id] ? unsave(id) : save(id)), [save, unsave]);
  const toggleCompare = useCallback((id: string) =>
    setCompare((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      if (ids.length >= 4) {
        toast.info("Compare up to 4 at a time", "Remove one to add another.");
        return ids;
      }
      return [...ids, id];
    }), []);
  // Saved filters its own jobs with its own words, kept here: Find's search words stay Find's.
  const [savedText, setSavedText] = useState("");
  const query = useDebounced(savedOnly ? savedText : filters.query, 250);

  // Deep links: /app/jobs?fit=strong, ?q=… — same as before; ?saved=1 is the Saved tab now. With
  // nothing given, the view kept for the mode stays (All until another is picked).
  useEffect(() => {
    if (savedOnly) return;
    if (params.get("saved") === "1") {
      router.replace("/app/saved");
      return;
    }
    const fit = params.get("fit") as FitLabel | null;
    const q = params.get("q");
    const exactFit = !!fit && params.get("exact") === "1";
    // A link's own view or words; otherwise the view the candidate left in Refine (kept per mode, owner 2026-10-23).
    if (fit || q) setFilters({ onlySaved: false, exactFit, ...(fit ? { minFit: fit } : {}), ...(q != null ? { query: q } : {}) });
    else setFilters({ onlySaved: false });
    // Only ever apply this once, from the URL the page was opened with — not on every filter change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The compare bar sits at the screen's foot: the round buttons there step aside for it.
  useBottomBar(compare.length > 0);
  const [compareMode, setCompareMode] = useState(false);

  const appByJob = useMemo(() => new Map(Object.values(applications).map((a) => [a.jobId, a])), [applications]);

  // Single source of truth for what's visible and why the rest is hidden — the results list and the
  // "Why Was This Filtered" breakdown below can never disagree, because they read the same computation.
  // Saved shows every bookmarked job whatever its fit; Find never shows only saved ones (that's the Saved tab).
  // Keyed on the filters other than the words (a new object on every keystroke) and the words after their
  // debounce — so typing doesn't re-filter and re-sort every job on each key, only once the words settle.
  const filtersKey = JSON.stringify({ ...filters, query: "" });
  const effective = useMemo(() => {
    const f = JSON.parse(filtersKey) as typeof filters;
    // Saved's words are its own plain look-up (savedTextMatches below), not Find's search. Saved keeps only
    // its own controls (job types, Hide Pipeline): Find's Refine — work mode, salary, level, places… — never
    // hides a job the candidate saved. Its own Easy Apply only narrows to the jobs posted on WonderWorks.
    if (savedOnly) return { ...f, query: "", onlySaved: true, minFit: null, exactFit: false, workModes: [], sourceIds: f.savedEasyApply ? [EASY_APPLY_SOURCE] : [], freshnessDays: null, minSalary: undefined, salaryListed: false, levels: [], company: "", locations: undefined, strictProfile: false };
    // Full Time with no places picked: the Career Profile's places.
    // Remote is a work mode (Work mode filters it), never a place: "Remote" alone would hide every other job.
    const places = placesOnly(f.locations ?? (f.skipProfile ? undefined : sourceSearch?.places));
    return { ...f, query, onlySaved: false, locations: places?.length ? places : undefined };
  }, [filtersKey, query, savedOnly, sourceSearch?.places]);
  // "Posted more than two weeks ago" and the freshness window don't need a minute's precision: re-check hourly.
  const hour = Math.floor(now / 3_600_000) * 3_600_000;
  const headline = useCareerStore((s) => s.dna.headline);
  const goal = useCareerStore((s) => s.dna.careerGoal);
  const field = useMemo(() => fieldTerms(headline, goal), [headline, goal]);
  const inPipeline = useMemo(() => new Set([...appByJob.values()].filter((a) => a.status !== "saved").map((a) => a.jobId)), [appByJob]);
  // Saved lists every saved job still known, newest saved first — not only those in Find's latest results.
  const listed = useMemo(() => (savedOnly ? Object.keys(saved).filter((id) => jobs[id]).sort((a, b) => saved[b].localeCompare(saved[a])) : order), [savedOnly, saved, jobs, order]);
  // A job taken out of the Pipeline is back in Find like a saved one: an old posting isn't hidden as too old.
  const kept = useMemo(() => (savedOnly ? saved : { ...removedFromPipeline, ...saved }), [savedOnly, saved, removedFromPipeline]);
  const filterResult = useMemo(() => applyJobFilters(listed, jobs, matches, rejected, kept, effective, hour, field, inPipeline), [listed, jobs, matches, rejected, kept, effective, hour, field, inPipeline]);
  // The same words' jobs in the other mode (Part Time's full-time ones, Full Time's part-time ones), from the
  // catalog on screen: counted with that mode's own filters, so "See all" opens exactly these.
  const also = useMemo(() => {
    if (savedOnly || !query.trim()) return null;
    const f = otherModeFilters({ ...(JSON.parse(filtersKey) as typeof filters), query }, refine);
    const places = placesOnly(f.locations ?? (f.skipProfile ? undefined : sourceSearch?.places));
    const there = applyJobFilters(listed, jobs, matches, rejected, kept, { ...f, onlySaved: false, locations: places?.length ? places : undefined }, hour, field, inPipeline);
    return alsoInOtherMode(findModeOf(effective), there, jobs);
  }, [savedOnly, query, filtersKey, refine, sourceSearch?.places, listed, jobs, matches, rejected, kept, hour, field, inPipeline, effective]);
  // What the catalog on screen was searched for ("" = the Career Profile's own search).
  const searchedFor = useJobsStore((s) => s.searchedFor);
  // Refine would leave the list empty: the closest jobs are listed instead, under a line that says so (domain/jobs/closest.ts).
  const near = useMemo(() => {
    if (savedOnly) return null;
    // The words alone, or with the places typed among them ("barista in Pune" searches "barista").
    const was = (wordsQuery(searchedFor) ?? "").trim().toLowerCase();
    const asked = was && [query, deriveSearchIntent(query).query].some((q) => q.trim().toLowerCase() === was) ? was : null;
    return closestJobs({ hidden: filterResult, order: listed, jobs, matches, rejected, saved: kept, filters: effective, now: hour, inPipeline, asked });
  }, [savedOnly, searchedFor, query, filterResult, listed, jobs, matches, rejected, kept, effective, hour, inPipeline]);
  const shownResult = near ?? filterResult;
  const results = useMemo(() => {
    const list = savedOnly && query.trim() ? shownResult.visibleIds.filter((id) => savedTextMatches(jobs[id], query)) : [...shownResult.visibleIds];
    // Among the closest, the ones too old to trust come last whatever the order.
    const old = (id: string) => (near && filterResult.hiddenReason[id] === "too_old" ? 1 : 0);
    // A job just taken out of the Pipeline (the last day) leads Find, so the candidate sees where it went.
    const back = (id: string) => (!savedOnly && removedFromPipeline[id] && hour - Date.parse(removedFromPipeline[id]) < 86_400_000 ? removedFromPipeline[id] : "");
    list.sort((a, b) => {
      if (old(a) !== old(b)) return old(a) - old(b);
      if (back(a) || back(b)) return back(b).localeCompare(back(a));
      if (sort === "date") return jobs[b].postedAt.localeCompare(jobs[a].postedAt);
      if (sort === "salary") return (jobs[b].salaryMax ?? 0) - (jobs[a].salaryMax ?? 0);
      // With words in the box, best match is how well a job answers them first, then how well it fits the profile.
      const rel = shownResult.relevance;
      const score = (id: string) => (rel ? 0.55 * (rel[id] ?? 0) * 100 + 0.45 * (matches[id]?.score ?? 0) : (matches[id]?.score ?? 0));
      return score(b) - score(a) || jobs[b].postedAt.localeCompare(jobs[a].postedAt);
    });
    return list;
  }, [shownResult, near, filterResult, jobs, matches, sort, savedOnly, query, removedFromPipeline, hour]);

  // A role's or typed search with few jobs above a low fit: say so, and fold the low fits (Full Time).
  const [unfoldedFor, setUnfoldedFor] = useState<string | null>(null);
  const few = useMemo(() => (searched?.focused && !savedOnly && !near && !effective.skipProfile && !effective.minFit ? fewFound(results, (id) => matches[id]?.fit) : null), [searched?.focused, savedOnly, near, effective.skipProfile, effective.minFit, results, matches]);
  const foldKey = `${searched?.query ?? ""}|${results.length}`;
  // None above a low fit: the low fits are the closest there is, so they show at once, under a line that says so.
  const lowFitsOnly = !!few && !few.kept.length;
  const folding = !!few && !lowFitsOnly && unfoldedFor !== foldKey;
  const shownIds = folding ? few!.kept : results;
  const visible = shownIds.slice(0, limit);
  // What the jobs listed ask for, so a course can say how many of them want what it teaches.
  const asked = useMemo(() => (savedOnly ? [] : (folding ? few!.kept : results).map((id) => jobs[id]?.skills ?? [])), [savedOnly, folding, few, results, jobs]);
  const titles = useMemo(() => (savedOnly ? [] : (folding ? few!.kept : results).map((id) => jobs[id]?.title ?? "")), [savedOnly, folding, few, results, jobs]);
  // On Find only, never on Saved: after the third job, or under what the page says when no job is listed.
  const search = { query: effective.query.trim() || searched?.query || "", skills: asked, titles, noun: "jobs", module: "jobs", settled: !header && !searching };
  const hints = !savedOnly && <CourseHints {...search} />;
  const further = savedOnly ? undefined : [1, 2].map((at) => <FurtherHints key={`more-${at}`} at={at} {...search} />);
  // Size and H-1B filings for the companies on screen, one request per page of new ones.
  const alsoShown = useMemo(() => also?.ids.slice(0, ALSO_SHOWN) ?? [], [also]);
  const briefs = useCompanyBriefs(useMemo(() => [...visible, ...alsoShown].flatMap((id) => (jobs[id] ? [jobs[id]] : [])), [visible, alsoShown, jobs]));
  // "Showing 14 jobs for “iam director” in Mumbai from 2 sources" — every number from what's on screen.
  const isSearching = !!searching;
  const partTime = !savedOnly && !!effective.skipProfile;
  // Part Time before its first search: the profile's results aren't Part Time's, so it asks for words instead.
  const partTimeIdle = partTime && !searchedFor && !searching;
  const summary = useMemo(() => {
    // While a search runs its banner says what's being searched; the jobs arriving under it aren't the last search's.
    if (savedOnly || header || !searched || !results.length || isSearching) return null;
    if (near) return `Showing the ${results.length.toLocaleString("en-IN")} closest ${results.length === 1 ? "job" : "jobs"}`;
    // Part Time's list is its own words' search: say those words (their places are in them).
    if (partTime && searchedFor) {
      const count = new Set(results.flatMap((id) => (jobs[id]?.lake?.sightings.length ? jobs[id].lake!.sightings.map((x) => x.sourceId) : (jobs[id]?.sourceIds ?? [])))).size;
      const words = effective.query.trim() || wordsQuery(searchedFor);
      // Part Time's empty box brought its latest jobs: say so, not “”.
      return `Showing ${results.length.toLocaleString("en-IN")} ${words ? `${results.length === 1 ? "job" : "jobs"} for “${words}”` : `latest part-time ${results.length === 1 ? "job" : "jobs"}`} from ${count} ${count === 1 ? "source" : "sources"}`;
    }
    // Few fit what was searched: the real count, and how many sources were asked (the line under the list opens each one's count).
    if (few) return fewLine(effective.query.trim() || searched.query, few.kept.length, searched.sourceIds?.length || sources.filter((s) => s.enabled).length);
    // Full Time: what is Looking for and where is the Location pill, both just above — the line counts.
    const what = effective.query.trim();
    const sourceCount = new Set(results.flatMap((id) => (jobs[id]?.lake?.sightings.length ? jobs[id].lake!.sightings.map((x) => x.sourceId) : (jobs[id]?.sourceIds ?? [])))).size;
    const n = results.length.toLocaleString("en-IN");
    return `Showing ${n} ${results.length === 1 ? "job" : "jobs"}${what ? ` for “${what}”` : ""} from ${sourceCount} ${sourceCount === 1 ? "source" : "sources"}`;
  }, [savedOnly, header, searched, results, effective.query, jobs, isSearching, partTime, searchedFor, few, near, sources]);
  // Nothing on screen answers the words typed: the empty list offers to search every source (once — not again under the box).
  const typed = effective.query.trim();
  const searchInEmpty = !!sourceSearch && !!typed && results.length === 0 && !savedOnly && !!filterResult.hiddenByReason.search_text;
  const typedPlaces = useMemo(() => {
    const i = deriveSearchIntent(typed);
    return !i.query && i.locations.length ? i.locations : undefined;
  }, [typed]);
  const showAlso = !!also?.ids.length && !isSearching && !partTimeIdle;
  const alsoCopy = also ? otherModeCopy(findModeOf(effective), also, query) : null;
  const seeAllThere = () => {
    if (!also) return;
    // The other mode, with these words and this catalog: nothing is searched again.
    useJobsStore.getState().switchFindMode(also.mode, useJobsStore.getState().filters.query);
    setLimit(PAGE);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // The jobs on screen are checked against their own sites; closed ones leave the list.
  useLinkCheck(visible);
  const closed = useJobsStore((s) => s.closed);
  // "Wonder found N opportunities" — the real catalog Wonder has, minus what the candidate set aside.
  const showAnyway = () => setFilters(CLEAR_FILTERS_PATCH);
  // "Show hidden" is for this search in this mode only: a new search or a mode switch hides them again.
  const mode = findModeOf(effective);
  const revealKey = `${searchedFor}|${mode}`;
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  const revealOn = revealedFor === revealKey;
  const [hiddenLimit, setHiddenLimit] = useState(PAGE);
  const hiddenShown = useMemo(() => (revealOn ? revealedIds(filterResult, (id) => matches[id]?.score ?? 0) : []), [revealOn, filterResult, matches]);

  return (
    // Under the page's 20px top padding, the search box sits 8px from the top bar: the same gap as between it and the chips.
    <div className="-mt-3">
      {header}
      <JobFiltersBar
        filters={effective}
        views={!savedOnly}
        onChange={(p) => {
          setFilters(p);
          setLimit(PAGE);
        }}
        sources={sources}
        compare={compareMode}
        onCompare={(on) => {
          setCompareMode(on);
          if (!on) setCompare([]);
        }}
        sourceSearch={sourceSearch}
        refineTop={refineTop}
        searchAs={searchAs}
        lead={lead}
        shortlist={savedOnly ? { text: savedText, onText: setSavedText } : undefined}
        className="mb-3"
      />
      {switchedTo && !savedOnly ? (
        // Never one profile's results under another's name (owner, 2026-11-28): the list waits for Search.
        <EmptyState icon={<Search className="size-5" aria-hidden />} title={`Press Search to search as ${switchedTo.name}`} body={`The last results were found as ${switchedTo.was}; pick it again to see them.`} />
      ) : partTimeIdle ? (
        partTimeMiss ? (
          <EmptyState icon={<Search className="size-5" aria-hidden />} title={`Nothing found for “${partTimeMiss}”`} body="No source lists that right now. Try other words, or fewer of them." />
        ) : partTimeMiss === "" ? (
          // The empty box's latest jobs found none (in these places and job types): say so, never ask for words.
          <EmptyState icon={<Search className="size-5" aria-hidden />} title="No part-time jobs here yet" body="None of the latest listings fit your places and job types in Refine. Widen them, or type the work you want." />
        ) : (
          <EmptyState icon={<Search className="size-5" aria-hidden />} title="Search for part-time work" body="Press Search for the latest part-time jobs, or type the work you want — for example “weekend barista in Pune” — first." />
        )
      ) : results.length === 0 ? (
        searching && !savedOnly ? (
          searching
        ) : showAlso && filterResult.hiddenByReason.other_mode ? (
          // The words' jobs are there, only in the other mode: say so, never offer to search again.
          <EmptyState icon={<Search className="size-5" aria-hidden />} title={alsoCopy!.emptyTitle} body={alsoCopy!.emptyBody} />
        ) : filterResult.hiddenTotal > 0 && !savedOnly ? (
          <FilteredBreakdown
            result={filterResult}
            onShowAnyway={() => {
              showAnyway();
              setLimit(PAGE);
            }}
            onFix={(patch) => {
              setFilters(patch);
              setLimit(PAGE);
            }}
            variant="empty"
            // The words typed hide what Wonder has: the answer is to search every source for them, not to drop them.
            search={searchInEmpty ? { label: sourceSearch!.describe(effective.query.trim(), effective.locations ?? []), run: () => sourceSearch!.run(effective.query.trim(), effective.locations ?? []), places: typedPlaces } : undefined}
          />
        ) : savedOnly && Object.keys(saved).some((id) => jobs[id]) ? (
          // Saved jobs exist, but the words or job types hide them all.
          <p role="status" className="rounded-[14px] border border-dashed border-line p-6 text-center text-[14px] text-ink-2">
            No saved job matches{query.trim() ? ` “${query.trim()}”` : " these filters"}.{" "}
            <button
              type="button"
              onClick={() => {
                setSavedText("");
                setFilters({ jobTypes: [], hideInPipeline: false });
              }}
              className="font-medium text-brand-600 hover:underline"
            >
              Clear
            </button>
          </p>
        ) : (
          empty
        )
      ) : (
        <>
          <h2 className="wj-sr-only">Job results</h2>
          {(near || lowFitsOnly) && (
            <ClosestNote
              text={CLOSEST_LINE}
              action={{
                label: "Change Refine",
                onClick: () => {
                  useUIStore.getState().setRefineOpen(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                },
              }}
            />
          )}
          {/* How many, from where — and the order they're in. */}
          {(summary || !savedOnly) && <ResultsLine summary={summary} sort={!savedOnly && <SortMenu />} pinned={!savedOnly} />}
          <ResultsGrid label="Job results" between={hints} further={further}>
            {visible.map((id) => (
              <li key={id}>
                <JobResult
                  id={id}
                  job={jobs[id]}
                  match={matches[id]}
                  brief={briefs.get(jobBriefKey(jobs[id]))}
                  saved={!!saved[id]}
                  onToggleSave={toggleSave}
                  status={closed[id] ? "posting closed" : appByJob.get(id) ? cardStatus(appByJob.get(id)!).label : removedFromPipeline[id] ? "Removed from Pipeline" : near && filterResult.hiddenReason[id] ? (filterResult.hiddenReason[id] === "search_text" ? "Part of your search" : hiddenTag(filterResult.hiddenReason[id], mode)) : undefined}
                  statusTone={!closed[id] && appByJob.get(id) ? cardStatus(appByJob.get(id)!).tone : near ? "neutral" : undefined}
                  compareSelected={compare.includes(id)}
                  onToggleCompare={compareMode ? toggleCompare : undefined}
                />
              </li>
            ))}
          </ResultsGrid>
          {compare.length > 0 && (
            <div className="fixed inset-x-4 bottom-[calc(var(--wj-mobile-nav-h)+1rem)] z-30 mx-auto flex max-w-md items-center gap-3 rounded-[16px] border border-line bg-surface p-3 shadow-lg md:bottom-6" role="region" aria-label="Compare opportunities">
              <GitCompareArrows className="size-5 shrink-0 text-brand-600" aria-hidden />
              <p className="min-w-0 flex-1 text-[13px] text-ink-2">{compare.length === 1 ? "Pick one more to compare" : `${compare.length} selected to compare`}</p>
              <Button size="sm" variant="ghost" onClick={() => setCompare([])} aria-label="Clear comparison" icon={<X className="size-4" aria-hidden />} />
              <Button
                size="sm"
                disabled={compare.length < 2}
                onClick={() => {
                  track("comparison_started", { count: compare.length });
                  router.push(`/app/jobs/compare?ids=${compare.join(",")}`);
                }}
              >
                Compare
              </Button>
            </div>
          )}
          {folding && visible.length === shownIds.length ? (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" onClick={() => setUnfoldedFor(foldKey)}>
                Show {few!.folded.toLocaleString("en-IN")} more
              </Button>
            </div>
          ) : (
            <ShowMore left={shownIds.length - visible.length} shown={visible.length} onClick={() => setLimit((l) => l + PAGE)} />
          )}
        </>
      )}
      {/* No jobs to sit among: the same row under what the page says. Never above jobs still arriving, or the other mode's below. */}
      {hints && !isSearching && (switchedTo || partTimeIdle || (results.length === 0 && !showAlso)) && <ul className="mt-4">{hints}</ul>}
      {showAlso && !switchedTo && (
        <section className="mt-6" aria-label={alsoCopy!.divider}>
          <div className="mb-3 flex items-center gap-3">
            <h2 className="shrink-0 text-[13px] font-semibold text-ink-2">{alsoCopy!.divider}</h2>
            <span className="h-px flex-1 bg-line" aria-hidden />
          </div>
          <ResultsGrid label={alsoCopy!.divider} between={results.length === 0 && hints}>
            {alsoShown.map((id) => {
              const t = jobTypeOf(jobs[id]);
              return (
                <li key={id}>
                  <JobResult id={id} job={jobs[id]} match={matches[id]} brief={briefs.get(jobBriefKey(jobs[id]))} saved={!!saved[id]} onToggleSave={toggleSave} status={t ? JOB_TYPE_LABEL[t] : undefined} statusTone="neutral" compareSelected={false} />
                </li>
              );
            })}
          </ResultsGrid>
          <div className="mt-3 flex justify-center">
            <Button size="sm" variant="outline" onClick={seeAllThere}>
              {alsoCopy!.seeAll}
            </Button>
          </div>
        </section>
      )}
      {footer}
      {/* What's hidden and why — below the jobs, so nothing stands between the candidate and the first one. */}
      {results.length > 0 && !near && !savedOnly && !partTimeIdle && !switchedTo && (
        <FilteredBreakdown
          result={filterResult}
          onShowAnyway={() => {
            showAnyway();
            setLimit(PAGE);
          }}
          reveal={{ label: showHiddenLabel(filterResult, mode), on: revealOn, toggle: () => setRevealedFor(revealOn ? null : revealKey) }}
        />
      )}
      {/* "Show hidden": the hidden jobs in place, each tagged with why — nothing in Refine or the profile changes. */}
      {revealOn && !near && results.length > 0 && !savedOnly && !partTimeIdle && !switchedTo && hiddenShown.length > 0 && (
        <section className="mt-4" aria-label="Hidden jobs">
          <ResultsGrid label="Hidden jobs">
            {hiddenShown.slice(0, hiddenLimit).map((id) => (
              <li key={id}>
                <JobResult id={id} job={jobs[id]} match={matches[id]} brief={briefs.get(jobBriefKey(jobs[id]))} saved={!!saved[id]} onToggleSave={toggleSave} status={hiddenTag(filterResult.hiddenReason[id], mode)} statusTone="neutral" compareSelected={false} />
              </li>
            ))}
          </ResultsGrid>
          <ShowMore left={hiddenShown.length - Math.min(hiddenLimit, hiddenShown.length)} shown={Math.min(hiddenLimit, hiddenShown.length)} onClick={() => setHiddenLimit((l) => l + PAGE)} />
        </section>
      )}
    </div>
  );
}

/** One card in the results, with its id-taking handlers bound here so the card itself can skip re-renders. */
const JobResult = memo(function JobResult({ id, onToggleSave, onToggleCompare, ...card }: { id: string; job: CanonicalJob; match?: JobMatch; brief?: CompanyBrief | null; saved: boolean; status?: string; statusTone?: Tone; compareSelected: boolean; onToggleSave: (id: string) => void; onToggleCompare?: (id: string) => void }) {
  return <JobCard {...card} onToggleSave={() => onToggleSave(id)} onToggleCompare={onToggleCompare ? () => onToggleCompare(id) : undefined} />;
});
