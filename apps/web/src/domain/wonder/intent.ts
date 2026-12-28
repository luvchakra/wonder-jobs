/**
 * Ask Wonder: a deterministic natural-language-to-action router (spec Phase 3.1/3.3).
 *
 * A typed phrase is matched against a fixed, small set of real actions by pattern. `read.ts` decides whether it is
 * answered from the member's own data, answered by a model, or searched for; a model asked for an answer may instead name
 * one of these actions (`checkedAiIntent`, via /api/ask). Either way the action is resolved against the candidate's own
 * real data before anything is shown (`resolve.ts`, `reply.ts`): this module only decides *which* action a
 * phrase means and what's left of the phrase once the intent words are stripped out.
 */

export type WonderIntentType =
  | "today_priorities"
  | "application_progress"
  | "missing_skills"
  | "applications_attention"
  | "career_headline"
  | "create_schedule"
  | "change_preferences"
  | "find_opportunities"
  | "explain_why_not_shown"
  | "explain_job"
  | "prepare_strongest"
  | "prepare_application"
  | "search_jobs";

/** Every action Ask Wonder can take — the only answers a model may give when it reads a request. */
export const WONDER_INTENT_TYPES: readonly WonderIntentType[] = [
  "today_priorities",
  "application_progress",
  "missing_skills",
  "applications_attention",
  "career_headline",
  "create_schedule",
  "change_preferences",
  "find_opportunities",
  "explain_why_not_shown",
  "explain_job",
  "prepare_strongest",
  "prepare_application",
  "search_jobs",
];

/**
 * A model's reading of a request, kept only if it names one of Ask Wonder's own actions and its subject is
 * words the candidate actually typed (never invented). Otherwise null, and the rules' reading stands.
 */
export function checkedAiIntent(raw: string, proposal: { type: string; subject: string } | null | undefined): WonderIntent | null {
  if (!proposal || !(WONDER_INTENT_TYPES as readonly string[]).includes(proposal.type)) return null;
  const subject = proposal.subject.trim();
  if (subject && !raw.toLowerCase().includes(subject.toLowerCase())) return null;
  return { type: proposal.type as WonderIntentType, subject };
}

export interface WonderIntent {
  type: WonderIntentType;
  /** What's left of the phrase after the intent's own keywords are stripped — a subject to look up or a search query. Never fabricated: it's a substring of what the candidate typed. */
  subject: string;
}

interface Rule {
  type: WonderIntentType;
  test: RegExp;
  /** Non-global pattern(s) to strip from the phrase to get the subject. Applied in order. */
  strip?: RegExp[];
}

const RULES: Rule[] = [
  {
    type: "today_priorities",
    // Only what to do now: "should I focus on Python or Java" and "what should I do about a bad boss" are questions to answer,
    // and so is one that comes after what it is about: "I feel stressed at work, what can I do?".
    test: /^(?:(?:hi|hello|hey|ok|okay|so|and|please|now|wonder|tell me)\b[\s,!.]*)*(?:what|which|where)\b[^?]{0,20}\b(?:should|do|can|must) i (?:be )?(?:focus(?:ing)?|do|work(?:ing)?|start|prioriti[sz]e|tackle)(?: (?:on|with|first|next|now|today|tomorrow|this (?:week|morning|evening)|right now))*\s*[?.!]*$|\bfocus on (?:first|next|now|today|this week)\b|\b(?:my|today'?s|this week'?s)\b.*\bpriorit(?:y|ies)\b|\bpriorit(?:y|ies)\b.*\b(?:today|this week)\b|\bprioriti[sz]e my\b/i,
  },
  {
    type: "application_progress",
    test: /\bapplications?\b.*\b(progress|status|going|stand)\b|\b(progress|status)\b.*\bapplications?\b|^show (?:me )?my applications?\b/i,
  },
  {
    type: "career_headline",
    test: /\b(linkedin|headline)\b.*\b(improve|update|fix|rewrite|write|better)\b|\b(improve|update|fix|rewrite|write|better)\b.*\b(linkedin|headline)\b/i,
  },
  {
    type: "missing_skills",
    test: /\bskills?\b.*\b(missing|lack|need|gap|don'?t have)\b|\bwhat\b.*\bskills?\b.*\b(should i|do i need)\b/i,
  },
  {
    type: "applications_attention",
    test: /\bapplications?\b.*\b(need|needs|require|requires)\b.*\battention\b|\bneeds?\s+(my\s+)?attention\b|\bwhat\b.*\b(follow.?up|act on)\b/i,
  },
  {
    type: "create_schedule",
    test: /\b(every day|daily|every week|weekly|every month|monthly|schedule|automatically|recurring|keep searching|keep looking)\b/i,
    strip: [
      /\b(every day|daily|every week|weekly|every month|monthly|schedule(?:\s+a)?|set up a schedule for|automatically|recurring|keep (?:searching|looking) for)\b/gi,
      /^(?:search|look)\s+for\s+|^find\s+/i,
    ],
  },
  {
    type: "change_preferences",
    test: /\b(change|update|edit|adjust)\b.*\b(preferences?|locations?|salary|pay|work mode|industr(?:y|ies)|seniority)\b/i,
  },
  {
    type: "find_opportunities",
    test: /^(?:search again|run (?:the |my )?search again|new search|find me|find (?:new |more )?(?:jobs|roles|opportunities)|look for|search for)\b/i,
    strip: [/^(?:search again|run (?:the |my )?search again|new search|find me(?: (?:new|more))?|find (?:new |more )?(?:jobs|roles|opportunities)|look for|search for)\b\s*(?:with|for|in|as|:)?\s*/i],
  },
  {
    type: "explain_why_not_shown",
    test: /\bwhy\b.*\b(isn'?t|is not|can'?t|cannot|wasn'?t|didn'?t|did not|don'?t|not)\b.*\b(show(?:ing|n)?|see|find|filtered|hidden)\b/i,
    strip: [/^why\s+(?:isn'?t|is not|can'?t|cannot|wasn'?t|didn'?t|did not|don'?t|not)\s+(?:i\s+|you\s+|wonder\s+)?(?:see|find|show(?:ing)?)?\s*(?:me\s+)?/i, /(?:\s+(?:show(?:ing)?|shown|filtered|hidden))?(?:\s+(?:to\s+)?me)?\s*\??$/i],
  },
  {
    type: "explain_job",
    test: /^explain\b|\bwhy\b.*\b(good|strong|great|recommended|surfaced|suggested)\b|\bwhy (?:does|did|is|was)\b.*\b(match|fit)\b/i,
    strip: [/^(?:explain|why (?:is|was|does|did))\s+/i, /\s+(?:(?:a|such a)\s+)?(?:good|strong|great)?\s*(?:match|fit|recommended|surfaced|suggested)(?:\s+for me)?\??$/i, /\?$/],
  },
  {
    type: "prepare_strongest",
    test: /\b(prepare|draft|start)\b.*\b(strongest|top|best)\b/i,
  },
  {
    type: "prepare_application",
    test: /\b(prepare|start|draft|begin)\b.*\b(application|resume|cover letter)\b/i,
    strip: [/\b(?:prepare|start|draft|begin)\b.*?\b(?:an?\s+)?(?:application|resume|cover letter)\b\s*(?:for|at)?\s*/i],
  },
];

export function parseWonderIntent(raw: string): WonderIntent {
  const q = raw.trim();
  if (!q) return { type: "search_jobs", subject: "" };
  for (const rule of RULES) {
    if (!rule.test.test(q)) continue;
    let subject = q;
    for (const strip of rule.strip ?? []) subject = subject.replace(strip, "");
    return { type: rule.type, subject: subject.trim() };
  }
  return { type: "search_jobs", subject: q };
}
