import type { CanonicalJob } from "@/domain/jobs/types";

/** A job as the public Find shows it: the posting's own facts, nothing about how it fits anyone. */
export type VisitorJob = Pick<CanonicalJob, "id" | "title" | "company" | "companyDomain" | "location" | "workMode" | "jobType" | "jobTypeFrom" | "salaryMin" | "salaryMax" | "currency" | "postedAt" | "skills" | "description"> & {
  /** Posted by a company on WonderWorks (applied to here, with an account), or found on another site. */
  origin: "wonderworks" | "outside";
  /** The posting on its own site. */
  applyUrl?: string;
  sourceName: string;
};
