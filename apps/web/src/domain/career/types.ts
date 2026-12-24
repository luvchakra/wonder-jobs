import type { CareerHistory } from "./history";

export interface CareerDNA {
  name: string;
  headline: string;
  careerGoal: string;
  yearsExperience: number;
  seniority: "junior" | "mid" | "senior" | "lead" | "director";
  skills: { name: string; level: 1 | 2 | 3 | 4 | 5 }[];
  industries: string[];
  preferredLocations: string[];
  workModes: ("remote" | "hybrid" | "onsite")[];
  minSalary?: number;
  currency: string;
  strengths: string[];
  growthAreas: string[];
  /** Work history, education and contact details — what a résumé is rendered from. Optional: older profiles have none. */
  history?: CareerHistory;
  /** What the candidate calls this profile among their profiles (e.g. "IAM"); unset reads "My profile". */
  profileName?: string;
  /** My profile's own search words, as a role has; unset reads them from Role you want (`profileSearchQuery`). */
  searchWords?: string;
  updatedAt: string;
}

/** Industry choices offered in onboarding and the Career DNA editor (postings are classified into the same names). */
export const INDUSTRIES = ["Technology", "Fintech", "Consumer", "E-commerce", "Mobility", "Education", "Gaming", "Travel", "Telecom", "Healthcare", "Media"];

/** A brand-new account before onboarding: nothing invented, everything to be filled by the candidate. */
export const EMPTY_DNA: CareerDNA = {
  name: "",
  headline: "",
  careerGoal: "",
  yearsExperience: 0,
  seniority: "mid",
  skills: [],
  industries: [],
  preferredLocations: [],
  workModes: ["remote", "hybrid", "onsite"],
  currency: "INR",
  strengths: [],
  growthAreas: [],
  updatedAt: new Date(0).toISOString(),
};

export interface ActivityItem {
  id: string;
  at: string;
  kind: "search_completed" | "resume_tailored" | "application_prepared" | "job_saved" | "run_completed" | "interview_scheduled";
  title: string;
  subtitle: string;
  href: string;
}

export interface UpcomingItem {
  id: string;
  at: string;
  kind: "interview" | "follow_up" | "scheduled_run";
  title: string;
  subtitle: string;
  href: string;
}

export interface CareerInsight {
  id: string;
  title: string;
  body: string;
  metric?: { label: string; value: string; delta?: string };
  series?: number[];
  suggestion?: { text: string; href: string };
}

export interface Notification {
  id: string;
  at: string;
  category:
    | "strong_opportunity"
    | "workflow_completed"
    | "workflow_requires_input"
    | "follow_up_due"
    | "interview_upcoming"
    | "provider_issue"
    | "scheduled_run_failed"
    | "application_status"
    | "materials_ready"
    | "job_closed"
    | "recruiter_message"
    | "booking_update";
  title: string;
  body: string;
  href: string;
  /** The button's words, when this notification's action is more specific than its category's. */
  action?: string;
  /** The WonderWorks module it belongs to, when it isn't plain from its link (see `notificationModule`). */
  module?: string;
  read: boolean;
}
