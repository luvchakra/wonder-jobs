"use client";
import { Building2, Database, GraduationCap, History, IdCard, MessagesSquare } from "lucide-react";
import { useJobsStore } from "@/store/jobs";
import { useWorkflowStore } from "@/store/workflow";
import { arrangeMenu } from "@/domain/navigation/menus";
import { useMenu } from "@/lib/menus";
import { ASK_TAB } from "@/wonderworks/chrome/nav";
import { YouOverview } from "@/wonderworks/you/YouOverview";
import { useResumeRow } from "@/wonderworks/you/useResumeRow";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** WonderJobs' You: WonderWorks' You with Jobs' rows — what Wonder works with, in the order a search uses it. */
export function JobsYou() {
  const resumeRow = useResumeRow();
  const sources = useJobsStore((s) => s.sources);
  const runCount = useWorkflowStore((s) => Object.keys(s.runs).length);
  const integrated = sources.filter((s) => s.integrated);
  const on = integrated.filter((s) => s.enabled && s.available !== false).length;
  // The order and rows a platform admin set for everyone (Admin → Settings → App menus).
  const menu = useMenu("you");

  const rows = arrangeMenu([
    { id: "ask_wonder", href: ASK_TAB.href, label: ASK_TAB.label, value: "Ask, search or jump anywhere", icon: ASK_TAB.icon },
    { id: "skill_up", href: "/app/skill-up/skills", label: "Skills to build", value: "What your jobs ask for", icon: GraduationCap },
    { id: "recruiters", href: "/app/recruiters", label: "Recruiters", value: "Let companies find you", icon: MessagesSquare },
    { id: "resumes", ...resumeRow },
    { id: "portfolio", href: "/app/network/portfolio", label: "My portfolio", value: "A page to share", icon: IdCard },
    { id: "job_sources", href: "/app/settings", label: "Job sources", value: `${on} of ${integrated.length} searched`, icon: Database },
    // Employers and recruiters: the company's hiring workspace (anyone can set one up or join by invitation).
    { id: "hiring", href: "/app/hiring", label: "Hiring", value: "Post jobs, review applicants", icon: Building2 },
    { id: "search_history", href: "/app/runs", label: "Search history", value: runCount ? plural(runCount, "search", "searches") : "None yet", icon: History },
  ], menu);

  return <YouOverview rows={rows} />;
}
