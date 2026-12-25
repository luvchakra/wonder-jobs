/**
 * What WonderWorks' own AI key is used for outside Ask Wonder (which has its own limit and count, domain/ask/budget.ts):
 * calls, tokens and cost by feature and month, for all members together. Pure rules; the document lives with the platform
 * (`server/ai/platformUsage.ts`) and holds counts only, never a prompt or whose call it was.
 */
import { askMonth, costMicros, priceOf } from "@/domain/ask/budget";
import type { PromptId } from "./prompts";

const MONTHS_KEPT = 12;

/** Every call on the platform's key names one: a draft's prompt, or an assist's task. */
export type AiUse = PromptId | "help_answer" | (string & {});

const FEATURES: Record<string, string> = {
  resume: "Résumés",
  resume_generation: "Résumés",
  ats_review: "Résumé check",
  career_history: "Reading a career history",
  cover_letter: "Cover letters",
  screening: "Application answers",
  form_answer: "Application answers",
  form_questions: "Application answers",
  follow_up: "Follow-up emails",
  interview_quiz: "Interview prep",
  interview_flashcards: "Interview prep",
  mock_interview: "Interview prep",
  mock_review: "Interview prep",
  insight: "Career insights",
  translate_job: "Job translation",
  match_jobs: "Job matching",
  rank_jobs: "Job matching",
  widen_search: "Search help",
  search_variants: "Search help",
  find_suggestions: "Course suggestions",
  ask_wonder: "Search help",
  share_summary: "Share summaries",
  activity_digest: "Activity emails",
  help_answer: "Help answers",
  jobslake_insights: "Admin insights",
};
/** An unlisted use still shows, under its own name. */
export const featureOf = (use: AiUse): string => FEATURES[use] ?? use.replace(/_/g, " ");

export interface UsageTally {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Millionths of a US dollar, for the calls whose cost is known. */
  micros: number;
  /** Calls whose cost isn't known: no listed price for the model, or no token count from the provider. */
  uncosted: number;
}

export interface PlatformUsageDoc {
  /** When counting began: nothing before it is in here. */
  since?: string;
  months: Record<string, Record<string, UsageTally>>;
}

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const tally = (t?: Partial<UsageTally> | null): UsageTally => ({ calls: count(t?.calls), inputTokens: count(t?.inputTokens), outputTokens: count(t?.outputTokens), micros: count(t?.micros), uncosted: count(t?.uncosted) });

export function cleanUsage(raw: unknown): PlatformUsageDoc {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<PlatformUsageDoc>;
  const months = Object.entries(d.months ?? {}).map(([m, uses]) => [m, Object.fromEntries(Object.entries(uses ?? {}).map(([u, t]) => [u, tally(t)]))]);
  return { ...(typeof d.since === "string" ? { since: d.since } : {}), months: Object.fromEntries(months) };
}

export function addCall(doc: PlatformUsageDoc, use: AiUse, reply: { model: string; inputTokens: number; outputTokens: number }, now: Date): PlatformUsageDoc {
  const month = askMonth(now);
  const price = priceOf(reply.model);
  const costed = !!price && reply.inputTokens > 0 && reply.outputTokens > 0;
  const t = tally(doc.months[month]?.[use]);
  const next: UsageTally = {
    calls: t.calls + 1,
    inputTokens: t.inputTokens + count(reply.inputTokens),
    outputTokens: t.outputTokens + count(reply.outputTokens),
    micros: t.micros + (costed ? costMicros(price, reply.inputTokens, reply.outputTokens) : 0),
    uncosted: t.uncosted + (costed ? 0 : 1),
  };
  const months = { ...doc.months, [month]: { ...doc.months[month], [use]: next } };
  return { since: doc.since ?? now.toISOString(), months: Object.fromEntries(Object.entries(months).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, MONTHS_KEPT)) };
}

/** What Admin → Ask Wonder AI shows for everything else: newest month first, dearest feature first. */
export interface PlatformUsageReport {
  since?: string;
  months: { key: string; total: UsageTally; features: (UsageTally & { name: string })[] }[];
}

const plus = (a: UsageTally, b: UsageTally): UsageTally => ({ calls: a.calls + b.calls, inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, micros: a.micros + b.micros, uncosted: a.uncosted + b.uncosted });

export function usageReport(doc: PlatformUsageDoc): PlatformUsageReport {
  return {
    ...(doc.since ? { since: doc.since } : {}),
    months: Object.entries(doc.months)
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([key, uses]) => {
        const by = new Map<string, UsageTally>();
        for (const [use, t] of Object.entries(uses)) by.set(featureOf(use), plus(by.get(featureOf(use)) ?? tally(), t));
        return {
          key,
          total: [...by.values()].reduce(plus, tally()),
          features: [...by].map(([name, t]) => ({ name, ...t })).sort((a, b) => b.micros - a.micros || b.calls - a.calls || a.name.localeCompare(b.name)),
        };
      }),
  };
}
