import { POINT } from "@/domain/wonder/question";
import type { ReplyLink } from "@/domain/wonder/reply";

/** The one format of Wonder's written answers, asked of every model that answers a member (owner, 2026-12-27). */
export const ANSWER_FORMAT = `- Keep it short. "answer" is one plain sentence of at most 25 words that answers the question directly. "points" holds the 3 to 5 most useful points, each one sentence or phrase of at most 18 words, saying something the sentence doesn't; steps in their order. When the sentence is the whole answer, leave "points" empty. Plain text only: no markdown, no bullet characters, no headings, no web addresses.
- "links": the ids, from "pages", of at most 3 pages a person asking this would really want to open next, the most useful first: a course only when it teaches what was asked. Usually 1 or 2; an empty list when none truly fits. Don't mention pages or links in the text.`;

const LINKS_MAX = 3;

/** The pages as a model is given them: an id to name, never an address. */
export const pagesFor = (pages: readonly ReplyLink[]) => pages.map((p) => ({ id: p.id, about: `${p.label}: ${p.hint}` }));

/** The pages it named, only from those it was given. */
export const pickedLinks = (pages: readonly ReplyLink[], ids: readonly string[] | null | undefined): ReplyLink[] => [...new Set(ids ?? [])].flatMap((id) => pages.find((p) => p.id === id) ?? []).slice(0, LINKS_MAX);

const plain = (t: string) => t.replace(/\*\*|__/g, "");

/** A model's sentence and points as one text: a line each, so a point can't pass for two. */
export function answerText(answer: string, points: readonly string[] | null | undefined): string {
  const lines = (points ?? []).map((p) => plain(p).replace(/\s+/g, " ").trim().replace(/^(?:[-•*–]|\d{1,2}[.)])\s+/, "")).filter(Boolean);
  return [plain(answer).trim(), ...lines.map((p) => `${POINT}${p}`)].filter(Boolean).join("\n");
}
