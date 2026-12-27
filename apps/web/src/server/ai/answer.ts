import { z } from "zod";
import { checkedAiIntent, type WonderIntentType } from "@/domain/wonder/intent";
import { inPoints, type AskReply, type AskedBefore } from "@/domain/wonder/question";
import { HELP_SECTIONS, bestFaq, crisisAnswer, searchHelp } from "@/content/help";
import type { Course } from "@/domain/skills/courses";
import { ANSWER_FORMAT, answerText, pagesFor, pickedLinks } from "./answerFormat";
import { answerPlaces, coursesAbout } from "./answerLinks";
import { assist } from "./assist";
import { leaksInstructions } from "./systemPrompts";

const Reply = z.object({
  answer: z.string().trim().max(6000),
  points: z.array(z.string()).nullish().catch(null),
  links: z.array(z.string()).nullish().catch(null),
  section: z.string().nullish().catch(null),
  own: z.object({ type: z.string().max(40), subject: z.string().max(200).nullish() }).nullish().catch(null),
});

/** What the app answers from the member's own data, in their browser. The model only says which one was meant. */
const OWN: Partial<Record<WonderIntentType, string>> = {
  today_priorities: "what to do or focus on now in their job search",
  application_progress: "how their applications are going",
  applications_attention: "which applications need something from them",
  missing_skills: "skills they lack for the jobs they matched with",
  explain_why_not_shown: "why one job or company isn't shown to them (subject: that job or company)",
  explain_job: "why one job they were shown fits them (subject: that job or company)",
  prepare_strongest: "preparing applications for their best matches",
  prepare_application: "preparing their application for one job (subject: that job or company)",
  find_opportunities: "finding job listings (subject: the role, skills and place to search for)",
  create_schedule: "searching for jobs automatically, again and again (subject: the role)",
  change_preferences: "changing the place, pay or work mode their searches use",
};

const INSTRUCTIONS = `Here the data is a question a member of WonderWorks typed (jobs, internships, courses, events and more), with excerpts of the app's guide that may or may not be about it. "before" holds their last questions and your answers, only to understand a follow-up. Answer the question; that is the whole task.
- First: is it a request for one of these, which the app does from the member's own data? ${Object.entries(OWN).map(([t, d]) => `"${t}": ${d}`).join("; ")}. If so, set "own" to {"type":"<that one>","subject":"<the words that name the job, company or role, copied exactly, or empty>"} and leave "answer" empty. General advice ("how do I prepare for an interview") is not such a request.
- A question about any subject: answer it from general knowledge, clearly and correctly, in the language it was asked in.
${ANSWER_FORMAT}
- A question about using WonderWorks: answer only from the guide excerpts and give the id of the excerpt used as "section". If they don't cover it, say so.
- You don't see the member's account, jobs or applications, and you can't look anything up or do anything for them. If the question needs one of those, say so in a sentence and answer what can be answered in general.
- Say when something may have changed since you learned it (prices, laws, dates, people in office, news). Never invent figures, quotes, sources or links. If you don't know, say so.
- Health, legal, tax and money questions: general information only, and say who to ask about their own case. If someone may be in danger or thinking of harming themselves, "answer" says first to contact local emergency services or a crisis line now, and nothing about safety is left out to keep it short.
- Refuse, in one sentence, anything that would help someone hurt others or break the law.
Shape: {"answer":"<the one sentence>","points":["<point>"],"links":["<page id>"],"section":"<guide section id, or empty>","own":<null, or as above>}.`;

/**
 * Ask Wonder's answer to a question (owner, 2026-12-25). The model is given the words typed and the guide sections that
 * match them (for a follow-up, the questions and written answers before it), nothing else about the member, and what it writes
 * is only ever shown as text, labelled as AI's: it can't act. Short, as a sentence and points (owner, 2026-12-27: "keep it
 * short, in bullet points"). It may name pages from a list it was given (answerLinks.ts); only those become links.
 * `courses`: those this member may open. AI switched off or at its spending limit: the guide's own answer when it has one, else none. Talk of self-harm gets the helplines and never reaches a model.
 */
export async function answerQuestion(question: string, before: AskedBefore[] = [], courses: readonly Course[] = []): Promise<AskReply> {
  const titled = (id: string | null | undefined) => {
    const s = HELP_SECTIONS.find((x) => x.id === id);
    return s && { id: s.id, title: s.title };
  };
  const crisis = crisisAnswer(question);
  if (crisis) return { answer: crisis.a, source: "guide", section: titled(crisis.section) };
  const guide = searchHelp(question, 2).map(({ section }) => ({ id: section.id, title: section.title, text: section.body.join("\n").slice(0, 6000) }));
  // A follow-up ("and by email?") is about what was asked before it.
  const pages = [...coursesAbout(courses, [before.at(-1)?.q ?? "", question].join(" ")), ...answerPlaces()];
  let without = false;
  const reply = await assist({ feature: "ask_wonder", task: "ask_answer", instructions: INSTRUCTIONS, data: JSON.stringify({ question, guide, pages: pagesFor(pages), ...(before.length ? { before } : {}) }), schema: Reply, maxTokens: 3000, timeoutMs: 25_000, onRefused: () => (without = true) });
  if (!reply && without) {
    const faq = guide[0] && bestFaq(question, guide[0].id);
    return faq ? { answer: inPoints(faq.a), source: "guide", section: titled(faq.section), free: true } : { answer: null, free: true };
  }
  const own = reply?.own && reply.own.type in OWN ? checkedAiIntent(question, { type: reply.own.type, subject: reply.own.subject ?? "" }) : null;
  if (own) return { answer: null, go: own };
  if (!reply) return { answer: null };
  const answer = answerText(reply.answer, reply.points);
  if (!answer || leaksInstructions(answer, INSTRUCTIONS)) return { answer: null };
  // Only a section and pages it was given count.
  const links = pickedLinks(pages, reply.links);
  return { answer, source: "model", section: guide.some((g) => g.id === reply.section) ? titled(reply.section) : undefined, ...(links.length ? { links } : {}) };
}
