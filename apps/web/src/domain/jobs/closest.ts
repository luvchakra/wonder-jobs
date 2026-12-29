import type { CanonicalJob, JobFilters, JobMatch } from "./types";
import { applyJobFilters, FILTER_REASON_LABEL, type FilterReason, type FilterResult } from "./filterExplain";

/** The exact patch that clears every preference-driven filter without touching the search text (Find's "Show me anyway"). */
export const CLEAR_FILTERS_PATCH = { workModes: [] as never[], locations: [] as string[], levels: [] as never[], jobTypes: [] as never[], company: "", salaryListed: false, strictProfile: false, hideInPipeline: false, savedEasyApply: false, sourceIds: [] as never[], minFit: null, exactFit: false, freshnessDays: null, minSalary: undefined, onlySaved: false, includeOld: true };

/**
 * The closest jobs, for when Refine would leave the list empty (owner, 2026-12-29: "instead of not showing the job, is
 * better to show if you have the results and give a message at the top that they are not the ideal fit"). The search's
 * jobs with Refine's own limits lifted; Refine itself isn't changed. Still left out: jobs marked "not for me", the other
 * mode's kind of job (it has its own section), repeats, jobs in the Pipeline when those are hidden, and jobs that don't
 * answer the words, unless every source was already asked for these very words.
 */
export function closestJobs(p: {
  hidden: FilterResult;
  order: string[];
  jobs: Record<string, CanonicalJob>;
  matches: Record<string, JobMatch>;
  rejected: Record<string, string>;
  saved: Record<string, string>;
  filters: JobFilters;
  now: number;
  inPipeline?: ReadonlySet<string>;
  /** Every source was already searched for the words in the box. */
  wordsSearched: boolean;
}): FilterResult | null {
  if (p.hidden.visibleIds.length || !p.hidden.hiddenTotal) return null;
  const lift = (query: string) => applyJobFilters(p.order, p.jobs, p.matches, p.rejected, p.saved, { ...p.filters, ...CLEAR_FILTERS_PATCH, hideInPipeline: p.filters.hideInPipeline, query }, p.now, [], p.inPipeline);
  const near = lift(p.filters.query);
  if (near.visibleIds.length) return near;
  if (!p.wordsSearched || !p.filters.query.trim()) return null;
  const any = lift("");
  return any.visibleIds.length ? any : null;
}

/** Why the closest jobs aren't an ideal fit, the main reason first: "272 below your minimum fit, 27 posted more than 2 weeks ago". */
export function closestReasons(ids: string[], hidden: Pick<FilterResult, "hiddenReason">): string {
  const n: Partial<Record<FilterReason, number>> = {};
  for (const id of ids) {
    const r = hidden.hiddenReason[id];
    if (r) n[r] = (n[r] ?? 0) + 1;
  }
  return (Object.entries(n) as [FilterReason, number][])
    .sort((a, b) => b[1] - a[1])
    .map(([r, count]) => `${count.toLocaleString("en-IN")} ${FILTER_REASON_LABEL[r]}`)
    .join(", ");
}
