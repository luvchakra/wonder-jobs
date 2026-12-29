import type { CourseOffer } from "./coursePrice";

/** WonderWorks' own courses in Skill Up (owner, 2026-12-22): the shape the course pages read, and which skills a course teaches. */
export interface CourseLesson {
  /** "1.1": module and place in it. */
  id: string;
  title: string;
  /** What the learner can do after it. */
  goal: string;
  seconds: number;
  /** A video lesson: its file name in the media bucket, without its ending. */
  file?: string;
  /** A lesson to read, not watch; its text is asked for when it's opened. */
  written?: true;
  /** A video lesson that can be read too: its text is under the video. */
  reading?: true;
}
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type InterestId = "identity" | "cybersecurity" | "cloud" | "development" | "privacy" | "ai" | "operations" | "marketing" | "hr" | "finance" | "sales" | "data" | "support" | "quantum" | "management" | "communication" | "sap" | "design";
export interface CourseModule {
  title: string;
  lessons: CourseLesson[];
}
export interface Course {
  slug: string;
  title: string;
  /** The heading it is listed under. */
  area: string;
  summary: string;
  level: CourseLevel;
  /** The interests it suits (`INTERESTS` in courseCatalogue.ts), most important first. */
  interests: InterestId[];
  /** Skill names, as postings and profiles write them, that this course teaches. */
  skills: string[];
  modules: CourseModule[];
  /** Until an admin chooses who may open it (Admin → Courses). draft: only platform admins. live: every signed-in member. */
  status: "draft" | "live";
  /** Renamed by an admin: its thumbnail has the first title on it, so the drawn cover is used. */
  plainCover?: true;
  /** For sale, or only on a paid plan: its thumbnail says FREE, so that is covered or the picture isn't used. */
  charged?: true;
  /** Not open to every member (a plan's, chosen people's, not open yet or hidden): it can't be shared. */
  limited?: true;
  /** For sale one by one: its price, and which lessons are free. */
  offer?: CourseOffer;
  /** This member hasn't paid for it: only its free lessons open. */
  locked?: true;
  /** This member has bought it. */
  bought?: true;
  /** Sent only to a platform admin: who sees this course, when that isn't everyone. */
  note?: string;
}

const norm = (s: string) => s.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** The course that teaches a skill, by its exact name (any case or punctuation), never by a loose match. */
export function courseFor<T extends Pick<Course, "skills">>(courses: readonly T[], skill: string): T | undefined {
  const s = norm(skill);
  return s ? courses.find((c) => c.skills.some((x) => norm(x) === s)) : undefined;
}

export const lessonsOf = (c: Pick<Course, "modules">) => c.modules.flatMap((m) => m.lessons);
/** A course with nothing to play: every lesson is to read. */
export const isWritten = (c: Pick<Course, "modules">) => lessonsOf(c).every((l) => l.written);
/** What its lessons are: to read, to watch, or some of each. */
export const courseKind = (c: Pick<Course, "modules">): "read" | "watch" | "both" => (isWritten(c) ? "read" : lessonsOf(c).some((l) => l.written) ? "both" : "watch");
/** Something in it opens only from the video storage: a course that can all be read doesn't wait for it. */
export const needsVideos = (c: Pick<Course, "modules">) => lessonsOf(c).some((l) => !l.written && !l.reading);
/** "9 lessons to read", "12 video lessons", or just "9 lessons" when it has both. */
export const lessonsLabel = (c: Pick<Course, "modules">) => `${lessonsOf(c).length} ${{ read: "lessons to read", watch: "video lessons", both: "lessons" }[courseKind(c)]}`;
export const courseMinutes = (c: Pick<Course, "modules">) => Math.max(1, Math.round(lessonsOf(c).reduce((n, l) => n + l.seconds, 0) / 60));
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

/**
 * Courses with thumbnails: one for the course at `public/courses/<slug>.webp` and one for each lesson at
 * `public/courses/lessons/<slug>--<1-1>.webp` (16:9). Each family of courses has its own colour and all share the title
 * bar, so a series reads as one. A course without them gets a drawn cover.
 */
export const THUMBNAILS: readonly string[] = ["quantum-computing-basics", "quantum-programming", "quantum-gates-and-entanglement", "iam-season-1", "iam-season-2", "iam-season-3", "identity-for-ai-agents", "ai-automation-season-1", "ai-governance-foundations", "ai-for-marketing", "ai-for-hr", "ai-for-finance", "ai-for-sales", "ai-app-security", "cloud-security-foundations", "security-operations-basics", "dpdp-for-it-teams", "application-security-basics", "ai-automation-season-2", "ai-automation-season-3", "sql-for-data-analysis-season-1", "prompt-writing-for-work", "ai-app-security-season-2", "sql-for-data-analysis-season-2", "ai-for-customer-support", "ai-app-security-season-3", "data-storytelling", "ai-for-operations", "identity-for-ai-agents-season-2", "spreadsheet-skills", "ai-for-small-business", "ai-safety-for-every-employee", "ai-for-job-seekers", "python-for-data-analysis-season-1", "ai-for-software-developers", "statistics-for-work", "sql-for-data-analysis-season-3", "dashboards-and-kpis", "ai-for-project-managers", "ai-for-teachers", "ai-governance-season-2", "cloud-security-season-2", "security-operations-season-2", "application-security-season-2", "machine-learning-basics", "ai-for-leaders", "advanced-prompt-writing", "ai-for-content-creators", "python-for-data-analysis-season-2", "spreadsheet-skills-season-2", "network-security-basics", "risk-and-iso-27001-basics", "dpdp-for-it-teams-season-2", "ai-for-legal-and-compliance-teams", "cloud-security-season-3", "security-operations-season-3", "application-security-season-3", "ai-governance-season-3", "data-engineering-basics", "platform-engineering", "git-and-version-control", "cloud-fundamentals", "containers-and-kubernetes-basics", "build-and-release-pipelines", "infrastructure-as-code", "site-reliability-and-monitoring", "linux-command-line-basics", "agile-and-scrum-basics", "first-time-manager", "stakeholder-management", "product-management-basics", "project-risk-and-budget", "business-writing", "presentation-skills", "interview-skills", "project-management-basics", "english-for-work", "meetings-and-difficult-conversations", "negotiation-basics", "sap-finance-basics", "sap-materials-management-basics", "sap-sales-and-distribution-basics", "moving-to-sap-s-4hana", "sap-basics", "sap-security-and-authorizations-basics", "investing-basics", "personal-finance-basics", "financial-modelling-basics", "accounting-and-financial-statements", "digital-marketing-basics", "seo-basics", "company-analysis-and-valuation", "stock-markets-and-trading-basics", "leadership-skills", "online-advertising-basics", "social-media-and-content-marketing", "strategy-for-leaders", "leading-change", "executive-communication", "leading-managers", "decision-making-for-leaders", "email-marketing-and-automation", "marketing-analytics", "html-and-css-basics", "ux-design-basics", "ux-research-and-usability-testing", "ui-design-basics", "wireframes-and-prototypes", "accessible-design", "product-design-in-practice", "javascript-basics", "react-basics", "web-apis-with-node-js", "data-structures-and-algorithms", "system-design-basics", "business-analysis-basics", "project-scheduling-and-control", "program-and-portfolio-management", "product-owner-skills", "product-strategy-and-discovery", "process-improvement-with-lean-six-sigma", "cybersecurity-basics", "ethical-hacking-basics", "cryptography-basics", "digital-forensics-basics", "python-for-security-teams", "zero-trust-in-practice", "power-bi-basics", "statistics-for-data-science", "machine-learning-with-python", "deep-learning-basics", "big-data-with-apache-spark", "mlops-basics", "generative-ai-basics", "ai-agents-with-python", "aws-basics", "microsoft-azure-basics", "google-cloud-basics", "kubernetes-in-practice", "server-automation-with-ansible", "observability-in-practice", "building-ai-apps-with-python", "rag-for-your-own-documents", "testing-and-running-ai-apps", "open-models-and-fine-tuning"];
export const thumbnailOf = (slug: string, lesson?: string) => (!THUMBNAILS.includes(slug) ? null : lesson ? `/courses/lessons/${slug}--${lesson.replace(".", "-")}.webp` : `/courses/${slug}.webp`);

/** How a watched lesson is remembered in the member's Skill Up progress. */
export const lessonKey = (course: Pick<Course, "slug">, lesson: Pick<CourseLesson, "id">) => `${course.slug}/${lesson.id}`;

export interface CourseProgress {
  watched: number;
  total: number;
  /** The first lesson not watched yet; undefined once all are. */
  next: CourseLesson | undefined;
}
export function courseProgress(c: Pick<Course, "slug" | "modules">, watched: readonly string[]): CourseProgress {
  const lessons = lessonsOf(c);
  const seen = new Set(watched);
  const left = lessons.filter((l) => !seen.has(lessonKey(c, l)));
  return { watched: lessons.length - left.length, total: lessons.length, next: left[0] };
}
