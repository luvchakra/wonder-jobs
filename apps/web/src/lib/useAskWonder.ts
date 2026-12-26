"use client";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, CalendarClock, ClipboardCheck, MessageCircleQuestion, Play, Search, Sparkles, Star, Timer } from "lucide-react";
import { handedOffAt } from "@/domain/applications/types";
import { profileSearchQuery } from "@/services/jobs/normalize";
import { useWorkflowStore } from "@/store/workflow";
import { resolveWonderQuery } from "@/domain/wonder/resolve";
import { readAsk } from "@/domain/wonder/read";
import type { ReplyContext } from "@/domain/wonder/reply";
import { useNow } from "@/lib/motion";
import { useJobsStore } from "@/store/jobs";
import { useApplicationsStore } from "@/store/applications";
import { useCareerStore } from "@/store/career";
import { RESOURCES_NAV } from "@/wonderworks/chrome/nav";
import { PRIMARY_NAV, SECTION_TABS } from "@/modules/jobs/nav";
import { FIND_MODES_IN_ORDER, askHref, jobsModeOf, jobsSearchHref } from "@/domain/wonder/question";
import { track } from "@/lib/analytics";

export interface Command {
  id: string;
  label: string;
  hint?: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "Actions" | "Go to";
}

/** The member's own data, as Ask Wonder's answers read it. */
export function useWonderContext(): ReplyContext {
  const dna = useCareerStore((s) => s.dna);
  const learning = useCareerStore((s) => Object.keys(s.courseLastLessons ?? {}).length > 0);
  const jobsOrder = useJobsStore((s) => s.order);
  const jobs = useJobsStore((s) => s.jobs);
  const matches = useJobsStore((s) => s.matches);
  const rejected = useJobsStore((s) => s.rejected);
  const saved = useJobsStore((s) => s.saved);
  const filters = useJobsStore((s) => s.filters);
  const applications = useApplicationsStore((s) => s.applications);
  const scheduled = useWorkflowStore((s) => Object.keys(s.schedules).length > 0);
  const now = useNow();
  return useMemo(() => ({ dna, learning, jobsOrder, jobs, matches, rejected, saved, filters, applications, scheduled, now }), [dna, learning, jobsOrder, jobs, matches, rejected, saved, filters, applications, scheduled, now]);
}

/**
 * Ask Wonder's choices for a typed line: a question is one choice, answered on the Ask Wonder page (`readAsk`); only
 * words that read as a search offer searches; and any page by its name. Before anything is typed: what needs them now.
 * Shared by the ⌘K dialog and the Ask Wonder page, so both read a line the same way. `asking`: in a conversation, where
 * plain words are more likely a follow-up than a search.
 */
export function useAskWonder(q: string, { onGo, asking = false }: { onGo?: () => void; asking?: boolean } = {}) {
  const router = useRouter();
  const ctx = useWonderContext();
  const { dna, jobsOrder, jobs, matches, rejected, saved, applications, scheduled, now } = ctx;
  // Every page, for typing ("calendar", "learning"…).
  const pages = useMemo<Command[]>(
    () => [...PRIMARY_NAV, ...SECTION_TABS.flatMap((s) => s.items), ...RESOURCES_NAV].filter((n, i, all) => all.findIndex((x) => x.href === n.href) === i).map((n) => ({ id: n.href, label: n.label, href: n.href, icon: n.icon, group: "Go to" as const })),
    [],
  );
  // Before anything is typed: what needs the candidate now, read from their own data — each shown only when it's real.
  const suggested = useMemo<Command[]>(() => {
    const out: Command[] = [];
    const apps = Object.values(applications);
    const opened = apps.filter((a) => (a.status === "preparing" || a.status === "ready_for_review") && handedOffAt(a)).length;
    if (opened) out.push({ id: "opened", label: `${opened} application${opened === 1 ? "" : "s"} opened with Wonder`, hint: "Did you submit? Mark it in Pipeline", href: "/app/applications", icon: ClipboardCheck, group: "Actions" });
    const soon = now + 86_400_000;
    const due = apps.flatMap((a) => a.followUps).filter((f) => !f.done && Date.parse(f.dueAt) <= soon).length;
    if (due) out.push({ id: "due", label: `${due} follow-up${due === 1 ? "" : "s"} due`, hint: "Interviews and follow-ups in your calendar", href: "/app/calendar", icon: CalendarClock, group: "Actions" });
    const strong = jobsOrder.filter((id) => matches[id]?.fit === "strong" && !rejected[id] && !saved[id]).length;
    if (strong) out.push({ id: "strong", label: `Review ${strong} strong match${strong === 1 ? "" : "es"}`, hint: "Ranked by fit with your Career Profile", href: "/app/jobs?fit=strong", icon: Star, group: "Actions" });
    const started = new Set(apps.map((a) => a.jobId));
    // Only the saved jobs the Saved page can show (their details are known), not yet applied to — the same list.
    const toApply = Object.keys(saved).filter((id) => jobs[id] && !started.has(id)).length;
    if (toApply) out.push({ id: "saved", label: `${toApply} saved job${toApply === 1 ? "" : "s"} to apply to`, href: "/app/saved", icon: Bookmark, group: "Actions" });
    const query = profileSearchQuery(dna);
    out.push({ id: "run", label: "Search again", hint: query ? `Every source, for “${query}”` : "Every source, for your Career Profile's role", href: "/app/jobs?refresh=1&mode=full_time", icon: Play, group: "Actions" });
    if (!scheduled) out.push({ id: "schedule", label: "Keep Wonder looking", hint: "A search that runs on its own and tells you what's worth it", href: "/app/automation/settings#scheduled", icon: Timer, group: "Actions" });
    return [...out, ...PRIMARY_NAV.map((n) => ({ id: n.href, label: n.label, href: n.href, icon: n.icon, group: "Go to" as const }))];
  }, [applications, jobsOrder, jobs, matches, rejected, saved, dna, scheduled, now]);
  const commands = useMemo<Command[]>(() => [...suggested.filter((c) => c.group === "Actions"), ...pages], [suggested, pages]);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return suggested;
    const text = q.trim();
    const named = pages.filter((c) => c.label.toLowerCase() === t);
    const hits = commands.filter((c) => !named.includes(c) && (c.label.toLowerCase().includes(t) || c.hint?.toLowerCase().includes(t)));
    const ask: Command = { id: "ask", label: `Ask “${text}”`, hint: "Answered on Ask Wonder", href: askHref(text), icon: MessageCircleQuestion, group: "Actions" };
    const reading = readAsk(text);
    if (reading.as === "own" || reading.as === "find") {
      // The gist, from their own data; pressed, the whole answer. Asking for listings goes to them.
      const a = resolveWonderQuery(text, ctx, reading.intent);
      return [...(a ? [{ id: a.id, label: a.label, hint: a.hint, href: reading.as === "find" ? a.href : askHref(text), icon: Sparkles, group: "Actions" as const }] : [ask]), ...hits];
    }
    if (reading.as === "question") return [ask, ...hits];
    // Each kind of jobs is its own choice, the one the words name first: the kind opened last is never applied unasked.
    const mode = jobsModeOf(text);
    const searches: Command[] = [mode, FIND_MODES_IN_ORDER.find((m) => m !== mode)!].map((m) => ({ id: `search-${m}`, label: `Search ${m === "part_time" ? "Part Time" : "Full Time"} Jobs for “${text}”`, hint: "Titles, companies, skills", href: jobsSearchHref(text, m), icon: Search, group: "Actions" }));
    return [...named, ...(asking ? [ask, ...searches] : [...searches, ask]), ...hits];
  }, [q, commands, pages, suggested, ctx, asking]);
  const go = (c: Command) => {
    // Only the action id is recorded — never the typed text (analytics carries no free text).
    if (c.id.startsWith("wonder-")) track("wonder_intent_submitted", { intent: c.id });
    onGo?.();
    router.push(c.href);
    if (c.id.startsWith("wonder-")) track("wonder_action_completed", { intent: c.id, action: "navigate" });
  };
  return { results: filtered, go };
}
