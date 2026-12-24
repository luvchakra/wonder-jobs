"use client";
import { create } from "zustand";
import { wordsQuery } from "@/domain/jobs/latest";
import { persist } from "zustand/middleware";
import { createRemoteStorage } from "./remoteStorage";
import { bestIds, lastEntries, memoOnInputs, pick, readHistory as readHistoryOf, recentEntries, remembered, shortened, trimAside as trimAsideOf } from "@/wonderworks/catalog";
import type { CanonicalJob, JobFilters, JobMatch, JobQuality, JobSort, JobSource } from "@/domain/jobs/types";
import { JOB_SOURCES, reconcileSources } from "@/domain/jobs/sources";
import { computeMatch } from "@/services/jobs/matching";
import { blendAiFit, profileKey, type AiFit } from "@/domain/jobs/aiFit";
import { roleKey, scopeForJob } from "@/services/jobs/roleScope";
import { effectiveProfile } from "@/domain/career/profiles";
import { roleWithFileSkills } from "@/lib/roleFileCache";
import { applyAiRelevance, relevanceKey, type AiRelevance } from "@/domain/jobs/aiMatch";
import type { CareerDNA } from "@/domain/career/types";
import type { LearnedSignal } from "@/domain/career/learning";
import type { CareerRole } from "@/domain/career/roles";
import type { RejectionReason } from "@/domain/career/learning";
import { useCareerStore } from "./career";
import type { InteractionRecord } from "@/domain/career/learning";

/** What the learning loop keeps about a job the candidate chose. */
export function interactionFor(job: CanonicalJob, kind: InteractionRecord["kind"]): InteractionRecord {
  return { jobId: job.id, at: new Date().toISOString(), kind, industry: job.industry, workMode: job.workMode, title: job.title, company: job.company };
}
import { track } from "@/lib/analytics";
import { placesOnly } from "@/domain/jobs/searchScope";
import { MY_PROFILE, readProfileRefines, switchProfileRefine, type ProfileRefines } from "@/domain/jobs/profileRefine";
import { FIND_MODE_PATCH, findModeOf, readRefine, refineDefaults, refineOf, sameRefine, type FindMode, type RefineSettings } from "@/domain/jobs/findMode";

export const DEFAULT_FILTERS: JobFilters = { query: "", workModes: [], sourceIds: [], minFit: null, freshnessDays: null, onlySaved: false };

interface JobsState {
  sources: JobSource[];
  /** Canonical jobs known to the product (last run's universe). */
  jobs: Record<string, CanonicalJob>;
  order: string[];
  matches: Record<string, JobMatch>;
  quality: Record<string, JobQuality>;
  /** A model's fit read per job (domain/jobs/aiFit.ts), blended into the rule-based match within a fixed band. */
  aiFits: Record<string, AiFit>;
  /** The AI relevance check per job (domain/jobs/aiMatch.ts), for the words it was read against. */
  aiRelevance: Record<string, AiRelevance>;
  saved: Record<string, string>; // jobId → savedAt
  rejected: Record<string, string>;
  /** Postings found to have closed on the employer's or board's own site (jobId → when and why). They leave the
   *  catalog and aren't added back by a search for a week; a saved job stays, flagged, so nothing the candidate kept disappears. */
  closed: Record<string, { at: string; reason: string }>;
  /** When each job's original link was last found open (jobId → ISO time), so it isn't re-checked every visit. */
  linkOpenAt: Record<string, string>;
  markClosed: (jobId: string, reason: string) => void;
  markLinkOpen: (jobIds: string[]) => void;
  /** When the candidate last opened a job's Apply on the employer's site (jobId → ISO time): its page then asks how it went. */
  applyOpenedAt: Record<string, string>;
  markApplyOpened: (jobId: string) => void;
  /** For a job board's posting (Adzuna): the site it lives on, as found by following its link (jobId → "naukri.com"). */
  origins: Record<string, string>;
  setOrigins: (byJob: Record<string, string>) => void;
  filters: JobFilters;
  sort: JobSort;
  loaded: boolean;
  /** What the candidate typed for the search behind this catalog ("" = their profile's search), so a rescore keeps judging the jobs on it. */
  searchedFor: string;
  /** Part Time's last few searches, newest first (owner, 2026-10-22): only what the candidate typed and searched. */
  recentSearches: string[];
  /** A typed search ran: it goes to the top of the history (once, whatever its case). */
  rememberSearch: (text: string, where?: SearchHistoryOf) => void;
  /** The candidate's × on one history item. */
  forgetSearch: (text: string, where?: SearchHistoryOf) => void;
  /** Saved's own last few filter words, newest first, kept apart from Find's. */
  recentSavedSearches: string[];
  loadInitial: () => void;
  /** Re-score the catalog against the current Career DNA (after onboarding / DNA edits). */
  rescore: () => void;
  /** Compares one job with the Career Profile when it has no match yet (a job opened from Saved, Pipeline or a link, outside Find's list). */
  scoreOne: (id: string) => void;
  replaceCatalog: (jobs: CanonicalJob[], searchedFor?: string) => void;
  /** A running search's later arrivals, added after what's already listed (the run's final `replaceCatalog` settles the list). */
  appendCatalog: (jobs: CanonicalJob[]) => void;
  /** The profile's results as they were before a search for typed words replaced them (this session only). */
  beforeWords?: { jobs: Record<string, CanonicalJob>; order: string[]; matches: Record<string, JobMatch> };
  /** Clearing the typed words: bring the profile's results back. False when there's nothing kept to restore. */
  restoreProfileCatalog: () => boolean;
  /** The typed words' results, set aside when the profile's came back (Find's Full Time), this session only. */
  wordsCatalog?: { jobs: Record<string, CanonicalJob>; order: string[]; matches: Record<string, JobMatch>; searchedFor: string };
  /** Back to Part Time: the words' results set aside, if any, with the profile's kept aside again. False when none. */
  restoreWordsCatalog: () => boolean;
  /** The list as it was when a search started (this session only), so Stop can bring it back. */
  beforeRun?: { runId: string } & Pick<JobsState, "jobs" | "order" | "matches" | "searchedFor" | "beforeWords" | "wordsCatalog">;
  /** Called as a search starts: keeps the list as it is now. */
  keepBeforeRun: (runId: string) => void;
  /** Stop: the list as it was before that search started. False when nothing was kept for it. */
  restoreBeforeRun: (runId: string) => boolean;
  setMatches: (matches: JobMatch[]) => void;
  setAiFits: (fits: Record<string, AiFit>) => void;
  setAiRelevance: (reads: Record<string, AiRelevance>) => void;
  setQuality: (quality: JobQuality[]) => void;
  save: (jobId: string) => void;
  unsave: (jobId: string) => void;
  reject: (jobId: string, reason?: RejectionReason) => void;
  unreject: (jobId: string) => void;
  setFilters: (patch: Partial<JobFilters>) => void;
  setSort: (sort: JobSort) => void;
  /** Each Find mode's own Refine settings, kept between sessions (findMode.ts). */
  refine: Partial<Record<FindMode, RefineSettings>>;
  /** Full Time's level, places, salary and work mode for each profile ("" is My profile), and whose are in Refine now (profileRefine.ts). */
  profileRefine: ProfileRefines;
  refineProfile: string;
  /** Full Time: put that profile's level, places, salary and work mode in Refine, keeping the ones on screen for the profile they were. */
  pickProfileRefine: (profileId: string) => void;
  /** Find's slider: that mode's filters, with its own Refine settings back. */
  /** `words`: keep these in the box in the new mode ("See all N in Full Time Jobs"), instead of the mode's own. */
  switchFindMode: (mode: FindMode, words?: string) => void;
  /** Part Time's search words, kept while Full Time is on screen (and across reloads), so coming back shows them again. */
  partTimeQuery: string;
  setSourceEnabled: (id: string, enabled: boolean) => void;
  /** From the server: which sources this deployment can query. */
  setSourceAvailability: (available: Record<string, boolean>) => void;
  /** Put back jobs the candidate saved or applied to that dropped out of the catalog (found again on the server); the results list is unchanged. */
  restoreJobs: (jobs: CanonicalJob[]) => void;
  /** Jobs taken out of the Pipeline (jobId → when): back in the results, saying so on the card. */
  removedFromPipeline: Record<string, string>;
  /** A job whose application was removed from the Pipeline: back in Find's results (not hidden as not-for-me), marked as such. */
  returnFromPipeline: (jobId: string, job?: CanonicalJob) => void;
}

/** The jobs the candidate saved that are still known — kept whatever a new search returns. */
const savedJobs = (s: { jobs: Record<string, CanonicalJob>; saved: Record<string, string> }) => Object.fromEntries(Object.keys(s.saved).flatMap((id) => (s.jobs[id] ? [[id, s.jobs[id]] as const] : [])));

/** How much of the catalog a signed-in account keeps between sessions (the rest is re-discovered by runs). */
const PERSISTED_CATALOG = 300;
const PERSISTED_DESCRIPTION = 1500;
/** How many of the profile's results set aside under a typed search are kept between sessions. */
const PERSISTED_ASIDE = 150;

/** What a job is scored against for place and pay: the mode's Refine (as every search is), not the Career Profile's. */
const matchScope = (f: JobFilters, dna: { preferredLocations: string[] }) => ({ preferredLocations: placesOnly(f.locations ?? (f.skipProfile ? [] : dna.preferredLocations)) ?? [], minSalary: f.minSalary, levels: f.levels });

/** A job's match: a job a role's search found is judged on that role's words and goal (its AI read keyed to the role); others on the search shown. */
function scoreJob(job: CanonicalJob, ai: AiFit | undefined, rel: AiRelevance | undefined, c: { dna: CareerDNA; learnedSignals: LearnedSignal[]; searchQuery: string | undefined; scope: ReturnType<typeof matchScope>; roles: CareerRole[] | undefined }): JobMatch {
  const role = scopeForJob(job, c.roles);
  // A role's own level, skills, places and pay where set (domain/career/profiles.ts).
  // A role with its own résumé ranks with its file's skills (once read), not its stored copy.
  const dna = effectiveProfile(c.dna, roleWithFileSkills(job.foundAs ? c.roles?.find((r) => r.id === job.foundAs!.id) : undefined, c.dna.skills));
  const m = computeMatch(job, { dna, learnedSignals: c.learnedSignals, ...c.scope, ...(role ? { searchQuery: role.query, careerGoal: role.careerGoal, forRole: true } : { searchQuery: c.searchQuery }) });
  // The AI relevance check, for the words the job is judged on (the role's, or those typed).
  const words = role ? role.query : c.searchQuery;
  return applyAiRelevance(blendAiFit(m, ai, profileKey(dna, roleKey(role))), rel, words ? relevanceKey(words) : undefined);
}

/** New filters or sort, and what they set in Refine kept for their mode (the same object while nothing in it changed). */
function withRefine(s: JobsState, filters: JobFilters, sort: JobSort): Pick<JobsState, "filters" | "sort" | "refine"> {
  const mode = findModeOf(filters);
  const now = refineOf(filters, sort);
  return { filters, sort, refine: sameRefine(s.refine[mode], now) ? s.refine : { ...s.refine, [mode]: now } };
}

function restoredRefine(p: { refine?: unknown; hideInPipeline?: boolean; savedEasyApply?: boolean; skipProfile?: boolean; sort?: JobSort; partTimeQuery?: unknown }, filters: JobFilters): Pick<JobsState, "refine" | "filters" | "sort" | "partTimeQuery"> {
  const raw = (p.refine && typeof p.refine === "object" ? p.refine : {}) as Record<string, unknown>;
  const refine: JobsState["refine"] = {};
  for (const m of ["full_time", "part_time"] as const) {
    const r = readRefine(raw[m]);
    if (r) refine[m] = r;
  }
  const mode: FindMode = p.skipProfile ? "part_time" : "full_time";
  const { sort, ...narrowing } = refine[mode] ?? { ...refineDefaults(mode), hideInPipeline: !!p.hideInPipeline, sort: p.sort ?? "best_match" };
  // The mode's start, then everything kept for it (places, job types and view included); Part Time's words too.
  const partTimeQuery = typeof p.partTimeQuery === "string" ? p.partTimeQuery.slice(0, 200) : "";
  return { refine, sort, partTimeQuery, filters: { ...filters, ...FIND_MODE_PATCH[mode], ...narrowing, ...(p.savedEasyApply ? { savedEasyApply: true } : {}), ...(mode === "part_time" ? { query: partTimeQuery } : {}) } };
}

/** How many searches each history keeps. */
export const RECENT_SEARCHES = 5;

/** Which box a search history belongs to: Find's Part Time search, or Saved's filter. */
export type SearchHistoryOf = "find" | "saved";
const HISTORY_KEY = { find: "recentSearches", saved: "recentSavedSearches" } as const satisfies Record<SearchHistoryOf, keyof JobsState>;
const readHistory = (v: unknown): string[] => readHistoryOf(v, RECENT_SEARCHES);

export const useJobsStore = create<JobsState>()(
  persist(
    (set, get) => ({
      sources: JOB_SOURCES,
      jobs: {},
      order: [],
      matches: {},
      quality: {},
      aiFits: {},
      aiRelevance: {},
      saved: {},
      rejected: {},
      closed: {},
      linkOpenAt: {},
      applyOpenedAt: {},
      origins: {},
      markClosed: (jobId, reason) =>
        set((s) => {
          const closed = { ...s.closed, [jobId]: { at: new Date().toISOString(), reason } };
          if (s.saved[jobId]) {
            const j = s.jobs[jobId];
            if (!s.closed[jobId] && j) useCareerStore.getState().notify({ category: "job_closed", title: `A saved job closed: ${j.company}`, body: `${j.title} — ${reason}`, href: "/app/saved", action: "See saved jobs" });
            return { closed };
          }
          return { closed, order: s.order.filter((id) => id !== jobId) };
        }),
      setOrigins: (byJob) => set((s) => ({ origins: { ...s.origins, ...byJob } })),
      markApplyOpened: (id) => set((s) => ({ applyOpenedAt: { ...s.applyOpenedAt, [id]: new Date().toISOString() } })),
      markLinkOpen: (ids) => set((s) => ({ linkOpenAt: { ...s.linkOpenAt, ...Object.fromEntries(ids.map((id) => [id, new Date().toISOString()])) } })),
      filters: DEFAULT_FILTERS,
      sort: "best_match",
      loaded: false,
      searchedFor: "",
      recentSearches: [],
      recentSavedSearches: [],
      rememberSearch: (text, where = "find") =>
        set((s) => {
          const key = HISTORY_KEY[where];
          const next = remembered(s[key], text, RECENT_SEARCHES);
          return next === s[key] ? {} : { [key]: next };
        }),
      forgetSearch: (text, where = "find") => set((s) => ({ [HISTORY_KEY[where]]: s[HISTORY_KEY[where]].filter((x) => x !== text) })),
      loadInitial: () => {
        if (get().loaded) return;
        // Only jobs the candidate's own searches found (already rehydrated); nothing is invented.
        set({ loaded: true });
      },
      rescore: () => {
        const { jobs, order, loaded, aiFits, aiRelevance } = get();
        if (!loaded) return;
        const { dna, learnedSignals } = useCareerStore.getState();
        const roles = useCareerStore.getState().roles;
        const searchQuery = wordsQuery(get().searchedFor);
        const scope = matchScope(get().filters, dna);
        const matches: Record<string, JobMatch> = {};
        for (const id of order) matches[id] = scoreJob(jobs[id], aiFits[id], aiRelevance[id], { dna, learnedSignals, searchQuery, scope, roles });
        set({ matches });
      },
      scoreOne: (id) => {
        const { jobs, matches, aiFits, aiRelevance } = get();
        if (!jobs[id] || matches[id]) return;
        const { dna, learnedSignals, roles } = useCareerStore.getState();
        const m = scoreJob(jobs[id], aiFits[id], aiRelevance[id], { dna, learnedSignals, searchQuery: wordsQuery(get().searchedFor), scope: matchScope(get().filters, dna), roles });
        set((s) => ({ matches: { ...s.matches, [id]: m } }));
      },
      replaceCatalog: (list, searchedFor = "") =>
        set((s) => {
          // A posting found closed in the last week isn't brought back by a source that still lists it.
          const recent = Date.now() - 7 * 86_400_000;
          const live = list.filter((j) => !(s.closed[j.id] && Date.parse(s.closed[j.id].at) > recent && !s.saved[j.id]));
          // Words searched on top of the profile's results keep those results aside, so clearing the words brings them back.
          const beforeWords = !searchedFor ? undefined : s.searchedFor ? s.beforeWords : s.order.length ? { jobs: s.jobs, order: s.order, matches: Object.fromEntries(s.order.flatMap((id) => (s.matches[id] ? [[id, s.matches[id]] as const] : []))) } : undefined;
          return { jobs: { ...savedJobs(s), ...Object.fromEntries(live.map((j) => [j.id, j])) }, order: live.map((j) => j.id), loaded: true, searchedFor, beforeWords };
        }),
      appendCatalog: (list) =>
        set((s) => {
          const recent = Date.now() - 7 * 86_400_000;
          const fresh = list.filter((j) => !s.order.includes(j.id) && !(s.closed[j.id] && Date.parse(s.closed[j.id].at) > recent && !s.saved[j.id]));
          if (!fresh.length) return {};
          return { jobs: { ...s.jobs, ...Object.fromEntries(fresh.map((j) => [j.id, j])) }, order: [...s.order, ...fresh.map((j) => j.id)] };
        }),
      restoreProfileCatalog: () => {
        const kept = get().beforeWords;
        if (!kept) return false;
        const recent = Date.now() - 7 * 86_400_000;
        const order = kept.order.filter((id) => kept.jobs[id] && !(get().closed[id] && Date.parse(get().closed[id].at) > recent && !get().saved[id]));
        // The profile search's own scores come back too (the words' search re-scored any job both found).
        // The words' results are set aside, so going back to them (Part Time) shows them again.
        set((s) => ({
          jobs: { ...savedJobs(s), ...kept.jobs },
          order,
          matches: { ...s.matches, ...kept.matches },
          searchedFor: "",
          beforeWords: undefined,
          wordsCatalog: s.searchedFor && s.order.length ? { jobs: Object.fromEntries(s.order.flatMap((id) => (s.jobs[id] ? [[id, s.jobs[id]] as const] : []))), order: s.order, matches: Object.fromEntries(s.order.flatMap((id) => (s.matches[id] ? [[id, s.matches[id]] as const] : []))), searchedFor: s.searchedFor } : s.wordsCatalog,
        }));
        return true;
      },
      keepBeforeRun: (runId) => set((s) => ({ beforeRun: { runId, jobs: s.jobs, order: s.order, matches: s.matches, searchedFor: s.searchedFor, beforeWords: s.beforeWords, wordsCatalog: s.wordsCatalog } })),
      restoreBeforeRun: (runId) => {
        const kept = get().beforeRun;
        if (!kept || kept.runId !== runId) return false;
        const { runId: _id, ...was } = kept;
        void _id;
        // Saved jobs found by the stopped search stay saved; a posting found closed while it ran stays off the list.
        const recent = Date.now() - 7 * 86_400_000;
        set((s) => ({ ...was, jobs: { ...savedJobs(s), ...was.jobs }, order: was.order.filter((id) => !(s.closed[id] && Date.parse(s.closed[id].at) > recent && !s.saved[id])), beforeRun: undefined }));
        return true;
      },
      restoreWordsCatalog: () => {
        const kept = get().wordsCatalog;
        if (!kept) return false;
        set((s) => ({
          jobs: { ...savedJobs(s), ...kept.jobs },
          order: kept.order,
          matches: { ...s.matches, ...kept.matches },
          searchedFor: kept.searchedFor,
          // The profile's results go aside again, for the way back to Full Time.
          beforeWords: s.searchedFor ? s.beforeWords : s.order.length ? { jobs: s.jobs, order: s.order, matches: Object.fromEntries(s.order.flatMap((id) => (s.matches[id] ? [[id, s.matches[id]] as const] : []))) } : s.beforeWords,
          wordsCatalog: undefined,
        }));
        return true;
      },
      setMatches: (list) => set((s) => ({ matches: { ...s.matches, ...Object.fromEntries(list.map((m) => [m.jobId, m])) } })),
      setAiFits: (fits) => set((s) => ({ aiFits: { ...s.aiFits, ...fits } })),
      setAiRelevance: (reads) => set((s) => ({ aiRelevance: { ...s.aiRelevance, ...reads } })),
      setQuality: (list) => set((s) => ({ quality: { ...s.quality, ...Object.fromEntries(list.map((q) => [q.jobId, q])) } })),
      save: (jobId) => {
        track("job_saved", { jobId });
        track("opportunity_saved", { jobId, fit: get().matches[jobId]?.fit });
        set((s) => {
          const rejected = { ...s.rejected };
          delete rejected[jobId];
          return { saved: { ...s.saved, [jobId]: new Date().toISOString() }, rejected };
        });
        // Saving is evidence of what the candidate wants: learned the same way as "not for me".
        const saved = get().jobs[jobId];
        if (saved) useCareerStore.getState().recordInteraction(interactionFor(saved, "saved"));
      },
      unsave: (jobId) => {
        set((s) => {
          const saved = { ...s.saved };
          delete saved[jobId];
          return { saved };
        });
        useCareerStore.getState().clearInteraction(jobId, "saved");
      },
      reject: (jobId, reason) => {
        track("job_rejected", { jobId, reason: reason ?? "none" });
        track("opportunity_rejected", { jobId, reason: reason ?? "none", fit: get().matches[jobId]?.fit });
        const job = get().jobs[jobId];
        const at = new Date().toISOString();
        set((s) => {
          const saved = { ...s.saved };
          delete saved[jobId];
          return { rejected: { ...s.rejected, [jobId]: at }, saved };
        });
        // Every rejection feeds the learning loop (spec: "not for me" must actually influence future
        // ranking), whether or not the candidate gave a reason — a reason is what lets it target a
        // specific pattern (industry, work mode, seniority); without one it's just recorded.
        if (job) useCareerStore.getState().recordRejection({ jobId, at, reason, industry: job.industry, workMode: job.workMode, title: job.title, company: job.company });
        get().rescore();
      },
      unreject: (jobId) => {
        set((s) => {
          const rejected = { ...s.rejected };
          delete rejected[jobId];
          return { rejected };
        });
        useCareerStore.getState().clearRejection(jobId);
        get().rescore();
      },
      restoreJobs: (list) => set((s) => ({ jobs: { ...Object.fromEntries(list.map((j) => [j.id, j])), ...s.jobs } })),
      removedFromPipeline: {},
      returnFromPipeline: (jobId, job) =>
        set((s) => {
          const rejected = { ...s.rejected };
          delete rejected[jobId];
          const jobs = job && !s.jobs[jobId] ? { ...s.jobs, [jobId]: job } : s.jobs;
          // In the list on screen again, first, when the job is known.
          const order = jobs[jobId] && !s.order.includes(jobId) ? [jobId, ...s.order] : s.order;
          return { jobs, order, rejected, removedFromPipeline: { ...s.removedFromPipeline, [jobId]: new Date().toISOString() } };
        }),
      setFilters: (patch) => set((s) => withRefine(s, { ...s.filters, ...patch }, s.sort)),
      setSort: (sort) => set((s) => withRefine(s, s.filters, sort)),
      refine: {},
      profileRefine: {},
      refineProfile: MY_PROFILE,
      pickProfileRefine: (to) =>
        set((s) => {
          // Part Time keeps one Refine; the profile already in use changes nothing (and writes nothing).
          if (findModeOf(s.filters) !== "full_time" || to === s.refineProfile) return {};
          const { dna, roles } = useCareerStore.getState();
          const next = switchProfileRefine(s, to, { dna, roles: roles ?? [] });
          return { profileRefine: next.profileRefine, refineProfile: next.refineProfile, ...(next.patch ? withRefine(s, { ...s.filters, ...next.patch }, s.sort) : {}) };
        }),
      partTimeQuery: "",
      switchFindMode: (mode, keepWords) =>
        set((s) => {
          const kept = s.refine[mode] ?? refineDefaults(mode);
          const { sort, ...narrowing } = kept;
          // Leaving Part Time keeps its words; coming back puts them in the box again.
          const leaving = findModeOf(s.filters);
          const partTimeQuery = leaving === "part_time" ? s.filters.query : s.partTimeQuery;
          const words = keepWords !== undefined ? { query: keepWords } : mode === "part_time" ? { query: partTimeQuery } : {};
          return { ...withRefine(s, { ...s.filters, ...FIND_MODE_PATCH[mode], ...narrowing, ...words }, sort), partTimeQuery };
        }),
      setSourceEnabled: (id, enabled) => set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, enabled, chosen: true } : x)) })),
      setSourceAvailability: (available) =>
        set((s) => ({
          sources: s.sources.map((x) => {
            const now = available[x.id] ?? x.available;
            // A credentialed source: off while the server can't search it; on once it can, unless the candidate switched it off.
            const enabled = x.requiresSetup && now === false ? false : x.requiresSetup && now === true && !x.chosen ? (JOB_SOURCES.find((r) => r.id === x.id)?.enabled ?? x.enabled) : x.enabled;
            return { ...x, available: now, enabled };
          }),
        })),
    }),
    {
      name: "wj.jobs",
      storage: createRemoteStorage(),
      skipHydration: true,
      version: 2,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<JobsState> & { hideInPipeline?: boolean; savedEasyApply?: boolean; skipProfile?: boolean };
        // Re-read with a list on screen (another device's changes merged in): storage holds only its best, so the rest of the same list stays.
        const more = p.searchedFor === current.searchedFor && p.order?.length && current.order.length > p.order.length && p.order.every((id) => current.jobs[id]) ? current : undefined;
        const listed = more && { order: more.order.filter((id) => !p.closed?.[id]), jobs: { ...p.jobs, ...more.jobs }, matches: { ...more.matches, ...p.matches }, quality: { ...more.quality, ...p.quality } };
        // Each mode's Refine settings, and the last-used mode's applied to the filters (before WJ-355 only Hide Pipeline was kept).
        return { ...current, ...p, aiFits: p.aiFits ?? {}, aiRelevance: p.aiRelevance ?? {}, sources: reconcileSources(p.sources, Object.fromEntries(current.sources.map((x) => [x.id, x.available]))), jobs: p.jobs ?? {}, order: p.order ?? [], matches: p.matches ?? {}, quality: p.quality ?? {}, closed: p.closed ?? {}, removedFromPipeline: p.removedFromPipeline ?? {}, linkOpenAt: p.linkOpenAt ?? {}, applyOpenedAt: p.applyOpenedAt ?? {}, origins: p.origins ?? {}, recentSearches: readHistory(p.recentSearches), recentSavedSearches: readHistory(p.recentSavedSearches), ...restoredRefine(p, current.filters), profileRefine: readProfileRefines(p.profileRefine), refineProfile: typeof p.refineProfile === "string" ? p.refineProfile.slice(0, 80) : MY_PROFILE, ...listed };
      },
      // The best of the last discovery persists too, so the product remembers real jobs between sessions.
      partialize: (s) => {
        const closed = recentEntries(s.closed, (c) => c.at, 7, 500);
        const linkOpenAt = lastEntries(s.linkOpenAt, 500, (id) => !!s.jobs[id]);
        const origins = lastEntries(s.origins, 500, (id) => !!s.jobs[id]);
        const applyOpenedAt = lastEntries(s.applyOpenedAt, 300);
        // Hide Pipeline is the one filter kept between sessions (owner, 2026-10-17); the rest start fresh.
        const removedFromPipeline = lastEntries(s.removedFromPipeline, 300);
        const base = { removedFromPipeline, saved: s.saved, rejected: s.rejected, sources: s.sources, sort: s.sort, closed, linkOpenAt, applyOpenedAt, origins, searchedFor: s.searchedFor, recentSearches: s.recentSearches, recentSavedSearches: s.recentSavedSearches, refine: s.refine, profileRefine: s.profileRefine, refineProfile: s.refineProfile, hideInPipeline: !!s.filters.hideInPipeline, savedEasyApply: !!s.filters.savedEasyApply, skipProfile: !!s.filters.skipProfile, partTimeQuery: findModeOf(s.filters) === "part_time" ? s.filters.query : s.partTimeQuery };
        return { ...base, ...persistedCatalog(s) };
      },
    },
  ),
);

/**
 * The part of the catalog a signed-in account keeps between sessions (WonderWorks' catalog helpers). Persisting
 * runs on every change to the store, so this, the expensive part (sorting and copying up to 300 jobs), is
 * recomputed only when what it's made from changed.
 */
const memoCatalog = memoOnInputs(
  (jobs: JobsState["jobs"], order: string[], matches: JobsState["matches"], quality: JobsState["quality"], aiFits: JobsState["aiFits"], aiRelevance: JobsState["aiRelevance"], saved: JobsState["saved"], beforeWords: JobsState["beforeWords"], wordsCatalog: JobsState["wordsCatalog"]) =>
    buildPersistedCatalog({ jobs, order, matches, quality, aiFits, aiRelevance, saved, beforeWords, wordsCatalog }),
);
const persistedCatalog = (s: JobsState) => memoCatalog(s.jobs, s.order, s.matches, s.quality, s.aiFits, s.aiRelevance, s.saved, s.beforeWords, s.wordsCatalog);

/** A job kept short in storage; the trailing "…" tells the job page it has only the start. */
const storedJob = (j: CanonicalJob) => ((j.description?.length ?? 0) > PERSISTED_DESCRIPTION ? { ...j, description: shortened(j.description, PERSISTED_DESCRIPTION) } : j);

function buildPersistedCatalog(s: Pick<JobsState, "jobs" | "order" | "matches" | "quality" | "aiFits" | "aiRelevance" | "saved" | "beforeWords" | "wordsCatalog">) {
  // Every saved job is kept, in the results or not — saving it is how the candidate said to keep it.
  const keep = bestIds(s.order, (id) => s.matches[id]?.score ?? 0, PERSISTED_CATALOG, Object.keys(s.saved));
  const order = s.order.filter((id) => keep.has(id));
  const jobs = pick(s.jobs, keep, storedJob);
  const kept = Object.keys(jobs);
  const matches = pick(s.matches, kept);
  const quality = pick(s.quality, kept);
  const aiFits = Object.fromEntries(order.filter((id) => s.aiFits?.[id]).map((id) => [id, s.aiFits[id]]));
  // Only for the jobs kept, like the fit reads.
  const aiRelevance = Object.fromEntries(order.filter((id) => s.aiRelevance?.[id]).map((id) => [id, s.aiRelevance[id]]));
  // The profile's results set aside while typed words are searched: kept too, so clearing the words after
  // the phone reloads the tab brings them back instead of searching again.
  const beforeWords = trimAside(s.beforeWords);
  // Part Time's last results, set aside while Full Time shows the profile's: kept too, so Part Time shows
  // them after the app is reopened instead of asking to search again.
  const words = trimAside(s.wordsCatalog);
  const wordsCatalog = words && s.wordsCatalog ? { ...words, searchedFor: s.wordsCatalog.searchedFor } : undefined;
  return { jobs, order, matches, quality, aiFits, aiRelevance, beforeWords, wordsCatalog };
}

/** A set-aside list kept in storage: its best PERSISTED_ASIDE jobs, descriptions shortened. */
function trimAside(aside: Pick<JobsState, "jobs" | "order" | "matches"> | undefined) {
  const t = aside && trimAsideOf({ order: aside.order, items: aside.jobs }, (id) => aside.matches[id]?.score ?? 0, PERSISTED_ASIDE, storedJob);
  return aside && t ? { order: t.order, jobs: t.items, matches: pick(aside.matches, t.ids) } : undefined;
}
