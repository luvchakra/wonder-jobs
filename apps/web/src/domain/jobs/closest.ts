import type { CanonicalJob, JobFilters, JobMatch } from "./types";
import { applyJobFilters, type FilterResult } from "./filterExplain";
import { partOf } from "@/domain/jobslake/closest";

/** The exact patch that clears every preference-driven filter without touching the search text (Find's "Show me anyway"). */
export const CLEAR_FILTERS_PATCH = { workModes: [] as never[], locations: [] as string[], levels: [] as never[], jobTypes: [] as never[], company: "", salaryListed: false, strictProfile: false, hideInPipeline: false, savedEasyApply: false, sourceIds: [] as never[], minFit: null, exactFit: false, freshnessDays: null, minSalary: undefined, onlySaved: false, includeOld: true };

/**
 * The closest jobs, for when Refine would leave the list empty (owner, 2026-12-29: "instead of not showing the job, is
 * better to show if you have the results and give a message at the top that they are not the ideal fit"). The search's
 * jobs with Refine's own limits lifted; Refine itself isn't changed. Still left out: jobs marked "not for me", the other
 * mode's kind of job (it has its own section), repeats, jobs in the Pipeline when those are hidden, and jobs that don't
 * answer the words. Only when every source was already asked for the words: jobs that answer what was asked of them (the
 * words without the places typed among them), else those with some of the words, best first. A job with none is never close.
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
  /** What every source was already asked for the words in the box; null when they weren't. */
  asked: string | null;
}): FilterResult | null {
  if (p.hidden.visibleIds.length || !p.hidden.hiddenTotal) return null;
  const lift = (query: string) => applyJobFilters(p.order, p.jobs, p.matches, p.rejected, p.saved, { ...p.filters, ...CLEAR_FILTERS_PATCH, hideInPipeline: p.filters.hideInPipeline, query }, p.now, [], p.inPipeline);
  const near = lift(p.filters.query);
  if (near.visibleIds.length) return near;
  const asked = p.filters.query.trim() ? p.asked?.trim() : "";
  if (!asked) return null;
  const same = lift(asked);
  if (same.visibleIds.length) return same;
  const any = lift("");
  const part = new Map(any.visibleIds.map((id) => [id, partOf({ ...p.jobs[id], enrichment: { tags: p.jobs[id].tags } }, asked)]));
  const visibleIds = any.visibleIds.filter((id) => part.get(id)! > 0).sort((a, b) => part.get(b)! - part.get(a)!);
  if (!visibleIds.length) return null;
  const most = part.get(visibleIds[0])!;
  return { ...any, visibleIds, hiddenTotal: any.totalCatalog - visibleIds.length, relevance: Object.fromEntries(visibleIds.map((id) => [id, part.get(id)! / most])) };
}
