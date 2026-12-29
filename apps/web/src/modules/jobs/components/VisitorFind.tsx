"use client";
import { memo } from "react";
import Link from "next/link";
import { ArrowUpRight, Zap } from "lucide-react";
import { CompanyLogo } from "@/wonderworks/brand/CompanyLogo";
import { ModuleFind, type FacetSpec, type FacetValues, type FindRun } from "@/wonderworks/find/ModuleFind";
import { APPLY_BTN, CARD_TARGET, ResultCard, SaveButton } from "@/wonderworks/find/parts";
import { shortPlace } from "@/wonderworks/find/place";
import { call } from "@/wonderworks/api";
import { jdSummary } from "@/domain/jobs/jdSummary";
import { JOB_TYPE_LABEL, jobTypeOf, type JobType } from "@/domain/jobs/jobType";
import { WORK_MODE_LABEL, type WorkMode } from "@/domain/jobs/types";
import { formatSalaryRange, relativeTime } from "@/lib/format";
import type { VisitorJob } from "../visitor";

const SORTS = { relevance: "Relevance", date: "Newest" };
const TYPES = Object.keys(JOB_TYPE_LABEL) as JobType[];
const MODES = Object.keys(WORK_MODE_LABEL) as WorkMode[];
const FACETS: FacetSpec[] = [
  { key: "mode", label: "Work mode", kind: "chips", any: "Any", options: MODES.map((m) => ({ value: m, label: WORK_MODE_LABEL[m] })), pill: (v) => (v ? WORK_MODE_LABEL[v as WorkMode] : "Any work mode") },
  { key: "type", label: "Job type", kind: "chips", any: "Any", options: TYPES.map((t) => ({ value: t, label: JOB_TYPE_LABEL[t] })), pill: (v) => (v ? JOB_TYPE_LABEL[v as JobType] : "Any type") },
];

/** Refine's values, then the order picked. A job whose type isn't stated is hidden only when a type was picked. */
export function refineVisitorJobs(list: VisitorJob[], v: FacetValues, sort: string) {
  const kept = list.filter((j) => (!v.mode || j.workMode === v.mode) && (!v.type || jobTypeOf(j) === v.type));
  return { kept: sort === "date" ? [...kept].sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "")) : kept, hidden: list.length - kept.length };
}

const search = (query: string, places: string[]) => call<FindRun<VisitorJob>>("/api/find/jobs", { body: { query, places } });
/** Save asks for an account before it gets here (wonderworks/find/visitor.tsx). */
const never = () => undefined;

const VisitorJobCard = memo(function VisitorJobCard({ item: j }: { item: VisitorJob; onOpen: (id: string) => void }) {
  const salary = formatSalaryRange(j.salaryMin, j.salaryMax, j.currency);
  const type = jobTypeOf(j);
  const page = `/j/${encodeURIComponent(j.id)}`;
  return (
    <ResultCard
      share={{ module: "jobs", noun: "job", title: j.title, facts: [j.company, shortPlace(j.location), WORK_MODE_LABEL[j.workMode], salary], lines: [], url: page }}
      aside={
        <>
          <CompanyLogo name={j.company} domain={j.companyDomain} logo size={48} />
          {j.origin === "wonderworks" ? (
            <Link href={`/app/jobs/${encodeURIComponent(j.id)}`} prefetch={false} aria-label={`Easy Apply to ${j.title} at ${j.company}`} className={APPLY_BTN}>
              <Zap className="size-3.5 shrink-0 fill-current" aria-hidden />
              Apply
            </Link>
          ) : j.applyUrl ? (
            <a href={j.applyUrl} target="_blank" rel="noopener noreferrer" aria-label={`Apply to ${j.title} at ${j.company} on the employer's site (opens in a new tab)`} title="Apply on the employer's site" className={APPLY_BTN}>
              Apply
              <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
            </a>
          ) : null}
        </>
      }
      title={
        <Link data-as-written="" href={page} prefetch={false} className={CARD_TARGET}>
          {j.title}
        </Link>
      }
      facts={[
        <span data-as-written="" key="c" className="font-semibold text-ink-2">{j.company}</span>,
        <span key="p" title={j.location}>{shortPlace(j.location)}</span>,
        WORK_MODE_LABEL[j.workMode],
        type && JOB_TYPE_LABEL[type],
        salary && <span key="s" className="font-semibold text-ink">{salary}</span>,
      ]}
      tags={j.skills.slice(0, 3)}
      summary={jdSummary(j.description)}
      summaryTitle="From the job description"
      footnote={`via ${j.sourceName}${j.postedAt ? ` · ${relativeTime(j.postedAt)}` : ""}`}
      actions={<SaveButton saved={false} onToggle={never} noun="job" />}
    />
  );
});

/** Jobs' Find on the public page (/find): the shared Find with Jobs' own fields. Match, résumés and tracking are in the app. */
export function JobsVisitorFind() {
  return (
    <ModuleFind
      module="jobs"
      noun={{ one: "job", many: "jobs" }}
      placeholder="Search jobs by role or skill"
      facets={FACETS}
      sorts={SORTS}
      search={search}
      refine={refineVisitorJobs}
      Card={VisitorJobCard}
      idle={{ title: "Search for a job", body: "Type a role or a skill, add a place under Refine, and press Search." }}
      dictateHint="Listening — say the role and where, e.g. “java developer in Pune”."
    />
  );
}
