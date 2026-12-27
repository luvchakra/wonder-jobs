/**
 * Ask Wonder's answer to a question about the member's own search: words and links made from their data, by rules. No
 * model writes or sees any of it. Null when there is nothing of theirs behind the question, so it is answered as any other.
 */
import { computeApplicationAttention, computeProgressSummary } from "@/domain/career/attention";
import { APPLICATION_STATUS_META, handedOffAt, type Application } from "@/domain/applications/types";
import type { CareerDNA } from "@/domain/career/types";
import { formatDate } from "@/lib/format";
import { computeMissingSkills } from "./insights";
import type { WonderIntent } from "./intent";
import { jobsModeOf, jobsSearchHref, POINT, sentences } from "./question";
import { openStrongMatches, resolveWonderQuery, type WonderContext } from "./resolve";

export interface ReplyLink {
  id: string;
  label: string;
  hint?: string;
  href: string;
}
export interface OwnReply {
  text: string;
  /** What the text is about, each a link to it. */
  items: ReplyLink[];
  /** The one thing to press, when there is one. */
  button?: { label: string; href: string };
}

export interface ReplyContext extends WonderContext {
  dna: Pick<CareerDNA, "skills" | "careerGoal" | "headline">;
  /** A search runs on its own already. */
  scheduled: boolean;
  /** A course has been started. */
  learning: boolean;
}

const MAX = 6;
const WEEK = 7 * 86_400_000;
const s = (n: number) => (n === 1 ? "" : "s");
const list = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

function jobName(ctx: WonderContext, a: Application): string {
  const job = ctx.jobs[a.jobId] ?? a.job;
  return job ? `${job.title} · ${job.company}` : "One of your applications";
}

/** What in their applications needs them, the soonest first. */
function attentionLinks(ctx: WonderContext): ReplyLink[] {
  return computeApplicationAttention(ctx.applications, ctx.now).map((i) => ({
    id: `${i.applicationId}-${i.reason}`,
    label: jobName(ctx, ctx.applications[i.applicationId]),
    hint: i.dueAt ? `${i.label}, ${formatDate(i.dueAt)}` : i.label,
    href: i.action.href,
  }));
}

function today(ctx: ReplyContext): OwnReply {
  const attention = attentionLinks(ctx);
  const apps = Object.values(ctx.applications);
  const waiting = new Set(attention.map((i) => i.href));
  const opened = apps.filter((a) => a.status === "preparing" && handedOffAt(a)).map((a) => ({ id: `opened-${a.id}`, label: jobName(ctx, a), hint: "Did you submit it? Mark it so follow-ups can start", href: `/app/applications/${a.id}` }));
  const strong = openStrongMatches(ctx).filter((j) => ctx.now - Date.parse(j.postedAt) <= WEEK);
  const started = new Set(apps.map((a) => a.jobId));
  const toApply = Object.keys(ctx.saved).filter((id) => ctx.jobs[id] && !started.has(id)).length;
  const items: ReplyLink[] = [
    ...[...attention, ...opened.filter((o) => !waiting.has(o.href))].slice(0, MAX - 2),
    ...(strong.length ? [{ id: "strong", label: `Review ${strong.length} new strong match${strong.length === 1 ? "" : "es"}`, hint: `Best: ${strong[0].title} · ${strong[0].company}`, href: "/app/jobs?fit=strong" }] : []),
    ...(toApply ? [{ id: "saved", label: `Apply to ${toApply} saved job${s(toApply)}`, hint: "Saved, not started yet", href: "/app/saved" }] : []),
  ];
  if (items.length) return { text: items.length === 1 ? "One thing today:" : attention.length ? "Start at the top. The most urgent comes first." : "Nothing is overdue. These would move your search forward:", items };
  // Nothing waiting: say what was looked at, then what would help, each only when it's true of them.
  const ideas: ReplyLink[] = [
    ...(!ctx.dna.careerGoal.trim() && !ctx.dna.headline.trim() ? [{ id: "goal", label: "Say what role you want", hint: "Your matches start from it", href: "/app/career-dna" }] : []),
    ...(!ctx.dna.skills.length ? [{ id: "skills", label: "Add your skills", hint: "Every match is scored against them", href: "/app/career-dna" }] : []),
    { id: "run", label: "Look for new jobs", hint: "Searches every source again", href: "/app/jobs?refresh=1&mode=full_time" },
    ...(!ctx.scheduled ? [{ id: "schedule", label: "Have Wonder look on its own", hint: "Pick how often; it tells you what's worth it", href: "/app/automation/settings#scheduled" }] : []),
    ...(ctx.learning ? [{ id: "learn", label: "Continue your course", href: "/app/skill-up" }] : []),
  ];
  return { text: ["Nothing is waiting for you today. Good uses of it are below.", apps.length ? "No follow-ups or interviews are due, and no application needs you." : "You have no applications yet.", "There are no new strong matches this week."].join(`\n${POINT}`), items: ideas.slice(0, 3) };
}

function progress(ctx: ReplyContext): OwnReply {
  const p = computeProgressSummary(ctx.applications, ctx.now);
  const live = Object.values(ctx.applications)
    .filter((a) => !["saved", "rejected", "withdrawn"].includes(a.status))
    .sort((a, b) => (b.events.at(-1)?.at ?? b.createdAt).localeCompare(a.events.at(-1)?.at ?? a.createdAt));
  if (!live.length) return { text: "You have no applications under way yet.", items: [], button: { label: "Find jobs", href: "/app/jobs" } };
  const sent = p.active ? `${p.active} application${s(p.active)} active with employers` : "";
  const more = [
    ...(p.interviewsThisWeek ? [`${p.interviewsThisWeek} interview${s(p.interviewsThisWeek)} this week`] : []),
    ...(p.followUpsDue ? [`${p.followUpsDue} follow-up${s(p.followUpsDue)} due`] : []),
    ...(p.employerReplies ? [`${p.employerReplies} employer repl${p.employerReplies === 1 ? "y" : "ies"} in the last week`] : []),
  ];
  const parts = [...(sent ? [sent] : []), ...more];
  return {
    text: parts.length ? `You have ${list(parts)}.` : `You have ${live.length} application${s(live.length)} started, none sent yet.`,
    items: live.slice(0, MAX).map((a) => ({ id: a.id, label: jobName(ctx, a), hint: APPLICATION_STATUS_META[a.status].label, href: `/app/applications/${a.id}` })),
    ...(live.length > MAX ? { button: { label: `See all ${live.length}`, href: "/app/applications" } } : {}),
  };
}

/** Not a job by name ("why can't I find a job"): advice is wanted, not a filter. */
const ANY_JOB = /^(?:an?|any|the right|good|more|enough|jobs?|work|roles?)\b(?!.*\b(?:at|from)\b)/i;

export function ownReply(raw: string, ctx: ReplyContext, intent: WonderIntent): OwnReply | null {
  const known = () => {
    const a = resolveWonderQuery(raw, ctx, intent);
    const points = a?.points ?? (a?.hint ? sentences(a.hint) : []);
    return a && { text: [a.label, ...points].join(`\n${POINT}`), href: a.href };
  };
  const withButton = (label: string): OwnReply | null => {
    const k = known();
    return k && { text: k.text, items: [], button: { label, href: k.href } };
  };
  switch (intent.type) {
    case "today_priorities":
      return today(ctx);
    case "application_progress":
      return progress(ctx);
    case "applications_attention": {
      const items = attentionLinks(ctx);
      if (!items.length) return { text: "No application needs you right now: no follow-ups or interviews are due, and no replies are waiting.", items: [], button: { label: "Open Pipeline", href: "/app/applications" } };
      return { text: `${items.length} thing${s(items.length)} need${items.length === 1 ? "s" : ""} you, the soonest first.`, items: items.slice(0, MAX), ...(items.length > MAX ? { button: { label: `See all ${items.length}`, href: "/app/applications" } } : {}) };
    }
    case "missing_skills": {
      const read = Object.keys(ctx.matches).filter((id) => ctx.jobs[id] && ["strong", "worth_considering"].includes(ctx.matches[id].fit)).length;
      if (!read) return { text: "I can't tell yet: this comes from the jobs that match you, and there are none so far. Search first, then ask again.", items: [], button: { label: "Find jobs", href: "/app/jobs" } };
      const skills = computeMissingSkills(ctx.dna, Object.values(ctx.jobs), ctx.matches);
      if (!skills.length) return { text: `None that show. Every skill named in the ${read} job${s(read)} that match${read === 1 ? "es" : ""} you is already in your Career Profile.`, items: [] };
      return {
        text: [`Your matching jobs (${read}) ask for the skills below, and they aren't in your Career Profile.`, "If you have one, add it there.", "If you don't, a course can help."].join(`\n${POINT}`),
        items: skills.map((k) => ({ id: k.name, label: k.name, hint: `Asked for by ${k.count} job${s(k.count)}`, href: `/app/skill-up?q=${encodeURIComponent(k.name)}` })),
        button: { label: "Add to Career Profile", href: "/app/career-dna" },
      };
    }
    case "find_opportunities":
      return intent.subject ? { text: `I can search every source for “${intent.subject}”.`, items: [], button: { label: "Search jobs", href: jobsSearchHref(intent.subject, jobsModeOf(raw)) } } : { text: "I can search every source again for your Career Profile's role.", items: [], button: { label: "Search again", href: "/app/jobs?refresh=1&mode=full_time" } };
    case "explain_why_not_shown":
      if (!intent.subject || ANY_JOB.test(intent.subject)) return null;
      return withButton(resolveWonderQuery(raw, ctx, intent)?.href.startsWith("/app/jobs?") ? "Search for it" : "Open the job");
    case "explain_job":
      return withButton("See the full match");
    case "prepare_strongest":
      return withButton(openStrongMatches(ctx).length ? "Open your strong matches" : "Open Pipeline");
    case "prepare_application":
      return withButton("Open the job");
    case "create_schedule":
      return withButton("Set it up");
    case "change_preferences":
      return withButton("Open Career Profile");
    case "career_headline":
      return withButton("Edit your headline");
    default:
      return null;
  }
}
