import { z } from "zod";
import type { AskReply } from "@/domain/wonder/question";
import { HELP_SECTIONS, bestFaq, crisisAnswer, searchHelp } from "@/content/help";
import { askMeter, countFreeQuestion } from "./askBudget";
import { assist, assistAvailable } from "./assist";
import { leaksInstructions } from "./systemPrompts";

const Reply = z.object({ answer: z.string().trim().min(1).max(6000), section: z.string().nullish().catch(null) });

const INSTRUCTIONS = `Here the data is a question a member of WonderWorks typed (jobs, internships, courses, events and more), with excerpts of the app's guide that may or may not be about it. Answer the question; that is the whole task.
- A question about any subject: answer it from general knowledge, clearly and correctly, in 2 to 5 short paragraphs, in the language it was asked in. Plain text only: no markdown, no headings, no links.
- A question about using WonderWorks: answer only from the guide excerpts and give the id of the excerpt used as "section". If they don't cover it, say so.
- You don't see the member's account, jobs or applications, and you can't look anything up or do anything for them. If the question needs one of those, say so in a sentence and answer what can be answered in general.
- Say when something may have changed since you learned it (prices, laws, dates, people in office, news). Never invent figures, quotes, sources or links. If you don't know, say so.
- Health, legal, tax and money questions: general information only, and say who to ask about their own case. If someone may be in danger or thinking of harming themselves, say first to contact local emergency services or a crisis line now.
- Refuse, in one sentence, anything that would help someone hurt others or break the law.
Shape: {"answer":"<the answer, paragraphs separated by \\n\\n>","section":"<guide section id, or empty>"}.`;

/**
 * Ask Wonder's answer to a question (owner, 2026-12-25). The model is given the words typed and the guide sections that
 * match them, nothing about the member, and what it writes is only ever shown as text, labelled as AI's: it can't act or
 * link anywhere. AI switched off or at its spending limit: the guide's own answer when it has one, else none. Talk of self-harm gets the helplines and never reaches a model.
 */
export async function answerQuestion(question: string): Promise<AskReply> {
  const titled = (id: string | null | undefined) => {
    const s = HELP_SECTIONS.find((x) => x.id === id);
    return s && { id: s.id, title: s.title };
  };
  const crisis = crisisAnswer(question);
  if (crisis) return { answer: crisis.a, source: "guide", section: titled(crisis.section) };
  const guide = searchHelp(question, 2).map(({ section }) => ({ id: section.id, title: section.title, text: section.body.join("\n").slice(0, 6000) }));
  const meter = askMeter("answer");
  const reply = await assist({ task: "ask_answer", instructions: INSTRUCTIONS, data: JSON.stringify({ question, guide }), schema: Reply, maxTokens: 3000, timeoutMs: 25_000, meter });
  // No key set is the same to the member as AI turned off.
  const without = meter.refused ?? (assistAvailable() ? undefined : "unavailable");
  if (!reply && without) {
    await countFreeQuestion(without);
    const faq = guide[0] && bestFaq(question, guide[0].id);
    return faq ? { answer: faq.a, source: "guide", section: titled(faq.section), free: true } : { answer: null, free: true };
  }
  if (!reply || leaksInstructions(reply.answer, INSTRUCTIONS)) return { answer: null };
  // Only a section it was given counts.
  return { answer: reply.answer, source: "model", section: guide.some((g) => g.id === reply.section) ? titled(reply.section) : undefined };
}
