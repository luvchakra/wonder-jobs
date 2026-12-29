import { WORK_MODE_LABEL, type CanonicalJob } from "./types";
import { JOB_TYPE_LABEL, jobTypeOf } from "./jobType";
import { formatSalaryRange } from "@/lib/format";
import { emailHref, sections, whatsappHref, xPost, type ShareMessage, type ShareSummary } from "@/wonderworks/listing/share";
import { branded } from "@/lib/brand/current";

/**
 * Sharing a job with someone else (owner, 2026-10-19): a link to its public page on WonderWorks, whose
 * preview card shows the job, and a message that reads well in WhatsApp and email. Every detail is the
 * posting's own — nothing the candidate's profile says about it (fit, score, notes) leaves the account.
 * The WonderWorks line is the marketing, kept to one sentence.
 */
export type ShareJob = Pick<CanonicalJob, "id" | "title" | "company" | "location" | "workMode" | "salaryMin" | "salaryMax" | "currency" | "jobType" | "jobTypeFrom">;

/** The closing marketing line on a shared job's image, caption and post. */
export const SHARE_HINT = "Find jobs that fit you, free, on WonderWorks";

export const SHARE_PITCH = "WonderWorks is an AI job-search agent that finds jobs that fit you, from real sources.";

/** The job's public page. */
export function shareUrl(origin: string, id: string): string {
  return `${origin.replace(/\/+$/, "")}/j/${encodeURIComponent(id)}`;
}

/** "Mumbai · On-site · Full-time · ₹12L–15L" — the facts as the posting gives them, missing ones left out. */
export function shareFacts(job: ShareJob): string {
  const type = jobTypeOf(job);
  const salary = formatSalaryRange(job.salaryMin, job.salaryMax, job.currency);
  return [job.location, WORK_MODE_LABEL[job.workMode], type ? JOB_TYPE_LABEL[type] : null, salary].filter(Boolean).join(" · ");
}

export type { ShareMessage };

/** The crisp message: the role, its facts, the summary's one-line hook (when there is one) and the link. The job's details go on its share image. */
export function shareMessage(job: ShareJob, url: string, home: string, summary?: ShareSummary | null): ShareMessage {
  const role = `${job.title} at ${job.company}`;
  const facts = shareFacts(job);
  const hook = summary?.hook ?? "";
  const found = branded("Found with WonderWorks, the AI job-search agent.");
  return {
    subject: `Job you might like: ${role}`,
    body: sections(["Hi,"], "I came across this role and thought of you:", [role, facts], hook, (summary?.highlights ?? []).map((h) => `• ${h}`), `See the job and apply: ${url}`, ["—", `${branded(`Found with WonderWorks. ${SHARE_PITCH}`)} ${home}`]),
    whatsapp: sections([`*${role}*`, facts], hook, `Thought of you for this one. ${found}`, url),
    text: sections([role, facts], hook, found),
    x: xPost(role, [facts, hook].filter(Boolean).join("\n"), `${branded(SHARE_HINT)} #hiring #jobs`),
    caption: sections([role, facts], hook, `See the job and apply: ${url}`, [`${branded(SHARE_HINT)}.`, branded("#hiring #jobs #WonderWorks")]),
  };
}

export { emailHref, whatsappHref };
