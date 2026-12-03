import { stagesOf, type ModuleManifest } from "@/wonderworks/manifest";

/** WonderJobs' manifest: it describes the jobs portal that exists today and only points at its routes. */
export const jobsManifest: ModuleManifest = {
  id: "jobs",
  label: "Jobs",
  hint: "Full-time and part-time roles",
  icon: "Briefcase",
  accent: "lavender",
  status: "live",
  routes: { find: "/app/jobs", saved: "/app/saved", pipeline: "/app/applications", you: "/app/you" },
  persona: [
    { key: "careerDna", label: "Career Profile", type: "text" },
    { key: "resume", label: "Résumé", type: "text" },
  ],
  listing: [
    { key: "salary", label: "Salary", type: "money", facet: true },
    { key: "workMode", label: "Work mode", type: "choice", options: ["Remote", "Hybrid", "On-site"], facet: true },
    { key: "jobType", label: "Job type", type: "choice", facet: true },
    { key: "skills", label: "Skills", type: "list" },
  ],
  response: { verb: "apply", questions: true, states: ["new", "reviewing", "interview", "offer", "hired", "declined"], capability: "easy_apply" },
  pipeline: { label: "Pipeline", icon: "LayoutList", stages: stagesOf("Saved to apply", "Applied", "Interview", "Offer", "Hired / Closed"), sections: ["Calendar", "Insights", "Interview prep"] },
  post: { href: "/app/hiring?tab=jobs", label: "Post a job" },
  ownerSide: { workspace: "company" },
  trust: { reviews: "off" },
};

/**
 * Whether a page is one of Jobs' own (Find, Saved, Pipeline, You and what's under them). Only these ask a new account
 * for its CV first: the CV step belongs to Jobs, so another module never shows it (owner, 2026-12-03).
 */
export function isJobsPage(pathname: string): boolean {
  return Object.values(jobsManifest.routes).some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
