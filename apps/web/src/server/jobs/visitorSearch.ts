/** Jobs' Find for someone without an account: one WorksLake search, as short cards. Nothing about fit: there's no profile to compare with. */
import type { VisitorReach } from "@/domain/growth/visitorFind";
import { toCanonicalJob } from "@/domain/jobslake/wonderworks";
import type { VisitorJob } from "@/modules/jobs/visitor";
import { publicStatus, search, visiting } from "@/server/jobslake/core";

const MAX_RESULTS = 100;
const STATE = { ok: "ok", empty: "empty", needs_setup: "needs_setup", skipped: "skipped" } as const;

export async function searchJobsAsVisitor(input: { query: string; places: string[]; visitor: VisitorReach }) {
  const query = input.query.trim().slice(0, 120);
  const places = input.places.map((p) => p.trim()).filter(Boolean).slice(0, 5);
  const { response } = await search({ query: { text: query, locations: places }, searchMode: "balanced", limit: MAX_RESULTS, module: "jobs", ...(query ? {} : { latest: true }) }, { trigger: "search", closest: () => true, ...visiting(input) });
  const results: VisitorJob[] = response.results.map((o) => {
    const j = toCanonicalJob(o);
    const own = j.sourceIds.includes("employers");
    return {
      id: j.id,
      title: j.title,
      company: j.company,
      companyDomain: j.companyDomain,
      location: j.location,
      workMode: j.workMode,
      ...(j.jobType ? { jobType: j.jobType, jobTypeFrom: j.jobTypeFrom } : {}),
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      currency: j.currency,
      postedAt: j.postedAt,
      skills: (j.skills.length ? j.skills : j.tags).filter((t) => t.length <= 24).slice(0, 8),
      description: j.description.slice(0, 600),
      origin: own ? "wonderworks" : "outside",
      ...(own ? {} : { applyUrl: j.applyUrl }),
      sourceName: j.lake?.sightings[0]?.sourceName ?? "",
    };
  });
  const sources = response.sources.map(publicStatus).map((s) => ({ id: s.sourceId, name: s.sourceName, state: STATE[s.outcome as keyof typeof STATE] ?? ("unavailable" as const), count: response.results.filter((o) => o.sourceRecords.some((r) => r.sourceId === s.sourceId)).length, ...(s.message ? { message: s.message } : {}) }));
  return { searched: { query, places }, results, ...(response.closest ? { closest: response.closest } : {}), sources };
}
