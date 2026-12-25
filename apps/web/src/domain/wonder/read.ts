import { parseWonderIntent, type WonderIntent, type WonderIntentType } from "./intent";
import { looksLikeQuestion } from "./question";

/**
 * What a line typed in Ask Wonder wants (owner, 2026-12-25: "entering this just takes to jobs page, fix it"):
 * - `own`: about the member's own search, applications or profile. Answered from their data, in place.
 * - `find`: asks for listings in so many words ("find me IAM jobs"). Searches.
 * - `question`: anything else asked. Answered in place.
 * - `search`: only words, as typed in a search box ("java developer pune"). Searches are offered.
 */
export type AskReading = { as: "own" | "find"; intent: WonderIntent } | { as: "question" | "search" };

/** These are only about the member when the question says so: "what is a daily standup" isn't a request for a schedule. */
const NEEDS_ME: ReadonlySet<WonderIntentType> = new Set(["today_priorities", "create_schedule", "change_preferences", "career_headline", "prepare_strongest", "prepare_application"]);
const ME = /\b(?:i|i['’]?m|i['’]ve|me|my|mine|you|your)\b/i;
/** "How do I write a better headline" wants advice, not the page where it is edited. */
const ADVICE: ReadonlySet<WonderIntentType> = new Set(["career_headline", "prepare_strongest", "prepare_application", "application_progress"]);
const HOW = /^(?:how (?:do|does|can|should|would|to|long|many|much|often)|what (?:is|are|does|do|should|makes)|why|should|is|are|when)\b/i;
/** Skills for a job they name, not for the jobs they were matched with. */
const NAMED_ROLE = /\bskills?\b.*\b(?:for|to (?:be|become|get)|as)\s+(?:an?|the)\s/i;
/** Said to someone, though not worded as a question. */
const SAID = /^(?:help|suggest|recommend|summari[sz]e|write|give)\s+\S+\s+\S|^(?:hi|hello|hey|thanks|thank you)\b/i;

export function readAsk(raw: string): AskReading {
  const q = raw.trim();
  const intent = parseWonderIntent(q);
  const question = looksLikeQuestion(q);
  if (intent.type === "find_opportunities") return { as: "find", intent };
  if (intent.type !== "search_jobs") {
    const elsewhere = (question && NEEDS_ME.has(intent.type) && !ME.test(q)) || (ADVICE.has(intent.type) && HOW.test(q) && !/\bapplications?\b.*\b(?:going|progress)\b/i.test(q)) || (intent.type === "missing_skills" && NAMED_ROLE.test(q));
    return elsewhere ? { as: "question" } : { as: "own", intent };
  }
  return { as: question || SAID.test(q) || ME.test(q.replace(/\b(?:near|for) me\b/gi, "")) ? "question" : "search" };
}
