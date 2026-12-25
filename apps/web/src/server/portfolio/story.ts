import { nothingToTell, ruleStory, storyFacts, StoryReply, takeStory, type StoryPatch } from "@/domain/portfolio/story";
import { TEMPLATES } from "@/domain/portfolio/templates";
import { assist, assistAvailable } from "../ai/assist";
import { leaksInstructions } from "../ai/systemPrompts";
import type { Session } from "../auth";
import { HiringError } from "../hiring";
import { capabilityDecision } from "../modules/responses";
import { audit, now } from "../network/network";
import { draftOf, portfolios, ready, sourcesFor, type PortfolioRow } from "./portfolio";

/** How often one member can have it written in a day (India time): each costs money, from one allowance for everybody. */
export const WRITES_A_DAY = 5;

const INSTRUCTIONS = `Here the data is what one person chose to show on their portfolio website: their summary, jobs, projects, achievements, skills, courses, posts and more. Write the words of that website; that is the whole task. A portfolio site speaks to a visitor and leads with the work; it doesn't read like a CV.
- Facts only from the data. Never add an employer, client, title, tool, result, number or date that isn't there, and never estimate or total anything up. Copy figures exactly as written. If there is little to say, write less.
- First person ("I"), plain and specific, in the language most of the data is in. Name real things they did instead of praising them. No buzzwords, no "passionate", "driven", "proven track record" or "results-oriented", no exclamation marks, no markdown, no links, no blanks to fill in. Don't give their name; you don't know it.
- "tagline": one sentence of at most 14 words, the first thing a visitor reads: what they make or do and for whom, not their job title.
- "about": 2 or 3 short paragraphs separated by \\n\\n, at most 130 words: what they work on now, how they got there, what they care about in the work. Draw threads between the jobs, projects, courses and posts where the data shows them.
- "offers": the 3 things they do best, each with a title of 2 to 4 words and one or two sentences that point at evidence in the data.
- "notes": for every entry in the sections "work" and "experience", its "key" exactly as given and one or two sentences telling what it was, what they did and what came of it.
- "closing": one short sentence of at most 10 words inviting the visitor to get in touch, that fits their "statuses" if there are any.
- "template": the id of the look that suits them best, from: ${TEMPLATES.map((t) => `${t.id} (${t.category}: ${t.hint.toLowerCase()})`).join("; ")}.
Shape: {"tagline":"","about":"","offers":[{"title":"","text":""}],"notes":[{"key":"","text":""}],"closing":"","template":""}.`;

const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Counts one more writing today; false once the day's are used. */
async function mayWrite(tenant: string, row: PortfolioRow): Promise<boolean> {
  const day = today();
  const had = row.written_on === day ? (row.written_count ?? 0) : 0;
  if (had >= WRITES_A_DAY) return false;
  await portfolios().update({ tenant_id: tenant }, { written_on: day, written_count: had + 1 });
  return true;
}

export interface Written {
  patch: StoryPatch;
  /** Why no AI wrote it, when it didn't: turned off by the member; not available now (off, at its limit, or it failed); or the day's are used. */
  without?: "off" | "unavailable" | "today";
}

/**
 * Writes a portfolio's first version (owner, 2026-12-25), on the member's own press. The model is given only what the
 * page may show everyone who opens it, never their name, email, phone or links; what it proposes is checked against that
 * (`takeStory`) and handed back as a draft the member reads, changes and publishes. With AI off, at its limit or
 * failing, their own sentences are used instead.
 */
export async function writePortfolio(s: Session): Promise<Written> {
  const [row, sources] = await ready(() => Promise.all([portfolios().one({ tenant_id: s.tenantId }), sourcesFor(s.tenantId)]));
  if (!row) throw new HiringError("Save your portfolio first.", 409);
  const draft = await draftOf(s.tenantId, row, sources);
  const facts = storyFacts(draft, sources);
  if (nothingToTell(facts)) throw new HiringError("There's nothing to write from yet. Add your résumé, or something under Content.", 409);
  const plain = (without: Written["without"]): Written => ({ patch: ruleStory(facts, draft, now()), without });

  if ((await capabilityDecision(s.tenantId, "network.portfolio_draft")) === "skip") return plain("off");
  if (!assistAvailable()) return plain("unavailable");
  if (!(await ready(() => mayWrite(s.tenantId, row)))) return plain("today");
  // Counted under Portfolio writing's own monthly limit (Admin, AI usage); past it nothing is asked and the page is made without AI.
  const reply = await assist({ feature: "portfolio", task: "portfolio_story", instructions: INSTRUCTIONS, data: JSON.stringify(facts.data), schema: StoryReply, maxTokens: 6000, timeoutMs: 50_000 });
  const patch = reply && !leaksInstructions(JSON.stringify(reply), INSTRUCTIONS) ? takeStory(reply, facts, draft, now()) : null;
  if (!patch) return plain("unavailable");
  await audit(s.tenantId, "network.portfolio_draft", `${row.id}:${patch.story.at}`, "AI_GENERATED");
  return { patch };
}
