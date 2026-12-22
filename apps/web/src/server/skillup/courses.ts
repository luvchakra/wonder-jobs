import type { Course } from "@/domain/skills/courses";

/**
 * WonderWorks' own courses. Server-only: a draft's lessons and video ids never reach a member's browser.
 *
 * Going live: set each video to Unlisted on YouTube first (a Private one won't play for members), check every lesson has
 * its video, then change `status` to "live". `courses.test.ts` refuses a live course with a missing video.
 */
export const COURSES: readonly Course[] = [
  {
    slug: "iam-foundations",
    title: "IAM Foundations",
    summary: "A beginner course on identity and access management: who people are, what they can open, and when access should end.",
    skills: ["IAM", "Identity and Access Management", "Identity & Access Management", "Identity Management", "Access Management", "Identity Governance", "Identity Governance and Administration", "IGA", "Access Governance", "RBAC", "Role-Based Access Control", "MFA", "Multi-Factor Authentication"],
    status: "draft",
    modules: [
      {
        title: "The basics",
        lessons: [
          { id: "1.1", title: "What identity and access management is", goal: "Explain IAM in plain words and name its three questions.", seconds: 150, youtubeId: "UTFVdy4A-QU" },
          { id: "1.2", title: "Identities and accounts", goal: "Tell an identity from an account, and spot orphaned and shared accounts.", seconds: 144, youtubeId: "jaR9mX1m4vg" },
          { id: "1.3", title: "Authentication and MFA", goal: "Explain what makes sign-in strong, and compare common methods.", seconds: 148, youtubeId: "r7EibScuuOo" },
          { id: "1.4", title: "Authorization", goal: "Read a permission clearly, and compare roles, attributes and direct access.", seconds: 153, youtubeId: "yUG-nFuOlG8" },
        ],
      },
      {
        title: "The access lifecycle",
        lessons: [
          { id: "2.1", title: "Joiners", goal: "Plan first-day access that is ready on time and no wider than needed.", seconds: 148, youtubeId: "0nf5DWZf5gk" },
          { id: "2.2", title: "Movers", goal: "Handle a job change without leaving old access behind.", seconds: 142, youtubeId: "VkmEiljMIPE" },
          { id: "2.3", title: "Leavers", goal: "Remove all access on time, including the kinds that are easy to miss.", seconds: 144, youtubeId: "1SUz-ZRkEF0" },
          { id: "2.4", title: "Access requests and approvals", goal: "Design a request that an approver can judge properly.", seconds: 146, youtubeId: "Ksb8wMkY8fw" },
        ],
      },
      {
        title: "Governance",
        lessons: [
          { id: "3.1", title: "Least privilege and roles", goal: "Give people enough access to work, and build roles that stay useful.", seconds: 145, youtubeId: "qsUF_AgZHSA" },
          { id: "3.2", title: "Access reviews", goal: "Run a review that removes access people no longer need.", seconds: 146, youtubeId: "IYy2FqPcqrk" },
          { id: "3.3", title: "Segregation of duties", goal: "Find access combinations that let one person do harm alone.", seconds: 150, youtubeId: null },
          { id: "3.4", title: "Non-human identities and AI agents", goal: "Apply the same lifecycle to service accounts, keys and AI agents.", seconds: 165, youtubeId: null },
        ],
      },
    ],
  },
];

/** What this viewer may see: live courses, and drafts too for a platform admin checking one. */
export function coursesFor(admin: boolean, all: readonly Course[] = COURSES): Course[] {
  return all.filter((c) => c.status === "live" || admin);
}
