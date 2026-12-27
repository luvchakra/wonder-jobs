import type { FindMode } from "@/domain/jobs/findMode";
import type { WonderIntent } from "./intent";
import type { ReplyLink } from "./reply";

/**
 * A question to answer, told apart from words to search listings for (owner, 2026-12-25: a question typed anywhere gets an
 * answer, not a search in the module opened last). Rules only, and strict: a job title or a company never reads as one
 * ("WHO consultant", "IS manager"), so ordinary searches on Find are left alone.
 */
const AUX = "(?:is|are|was|were|do|does|did|can|could|should|would|will|has|have|am)";
const STARTS = new RegExp(
  [
    "tell me (?:about|how|why|what|more)\\b",
    "(?:explain|define|describe|compare)\\s+\\S",
    "teach me\\b",
    "help me understand\\b",
    "(?:give me|i need|i want) (?:an? )?(?:overview|introduction|summary|explanation)\\b",
    "i (?:want|would like) to (?:know|understand|learn about)\\b",
    "what(?:'s|’s|s)? \\S",
    "how (?:to|much|many|long|often|come|" + AUX.slice(3) + "\\b",
    "(?:who|when|where|why|which)(?:'s|’s| " + AUX + ")\\b",
    "why\\b.*\\S",
    "(?:difference|differences) between\\b",
    "(?:can|could|should|would|do|does|did|is|are|will|am) (?:i|you|we|it|there|they|this|that)\\b",
  ]
    .map((s) => `^(?:${s})`)
    .join("|"),
  "i",
);
/** What people put before the question itself. */
const OPENERS = /^(?:(?:hi|hello|hey|ok|okay|please|so|and)\b[\s,]*|(?:can|could|would|will) you (?:please )?(?=tell|explain|describe|define|compare|teach|help))+/i;

export function looksLikeQuestion(raw: string): boolean {
  const q = raw.trim().replace(OPENERS, "");
  const words = q.split(/\s+/).filter(Boolean).length;
  if (words < 2) return false;
  return STARTS.test(q) || (words > 2 && /\?\s*$/.test(q));
}

/** The words left when the asking is taken off ("tell me about quantum computing": "quantum computing"), to match courses with. */
export function questionTopic(raw: string): string {
  return raw
    .trim()
    .replace(OPENERS, "")
    .replace(/^(?:tell me (?:more )?(?:about|how|why|what)|explain|define|describe|compare|teach me(?: about)?|help me understand|i (?:want|would like) to (?:know|understand|learn)(?: about)?|what(?:'s|’s|s| is| are| does| do)?|how (?:to|does|do|can i|do i|is|are)|why (?:is|are|do|does)|who (?:is|are)|(?:the )?differences? between)\s+/i, "")
    .replace(/^(?:an?|the)\s+/i, "")
    .replace(/[?.!\s]+$/, "");
}

/** An earlier question and its written answer, sent with a follow-up so "why?" makes sense. Never one answered from the member's own data. */
export interface AskedBefore {
  q: string;
  a: string;
}
export const BEFORE_MAX = 3;
export const BEFORE_CHARS = 1200;

/** Ask Wonder with a question in it, answered there. `from`: the module whose Find it was typed in. */
export function askHref(q: string, o: { from?: string } = {}): string {
  return `/app/ask?q=${encodeURIComponent(q.trim())}${o.from ? `&from=${encodeURIComponent(o.from)}` : ""}`;
}

/** The kind of jobs a request's own words name ("part time", "freelance"), else Full Time: never the one opened last. */
export const jobsModeOf = (words: string): FindMode => (/\b(?:part[\s-]?time|freelance|gigs?|temporary|short[\s-]?term)\b/i.test(words) ? "part_time" : "full_time");

export const FIND_MODES_IN_ORDER: readonly FindMode[] = ["full_time", "part_time"];

/** A jobs search in the kind named on the button pressed. */
export const jobsSearchHref = (words: string, mode: FindMode) => `/app/jobs?search=${encodeURIComponent(words.trim())}&mode=${mode}`;

/** Starts each point of an answer, on a line of its own. */
export const POINT = "- ";
/** An answer's lines as the page draws them: sentences, and the points that follow each other as one list. */
export function answerParts(answer: string): (string | string[])[] {
  const parts: (string | string[])[] = [];
  for (const l of answer.split(/\n+/).filter((x) => x.trim())) {
    const last = parts.at(-1);
    if (!l.startsWith(POINT)) parts.push(l);
    else if (Array.isArray(last)) last.push(l.slice(POINT.length));
    else parts.push([l.slice(POINT.length)]);
  }
  return parts;
}

/** Text of ours (a Help answer) in the same format: its first sentence, then the others as points. Two or fewer stay as they are. Never for the crisis helplines, which are shown as written. */
export function inPoints(text: string, max = Infinity): string {
  const all = sentences(text);
  return all.length < 3 ? text : [all[0], ...all.slice(1, 1 + max).map((x) => `${POINT}${x}`)].join("\n");
}
/** A full stop ends a sentence only before a capital, a digit or a quote, and not in "e.g." or "i.e.". */
export const sentences = (text: string): string[] => text.trim().split(/(?<=[.!?]["”’')]?)(?<!\b(?:e\.g|i\.e|vs)\.)\s+(?=["“‘'(]?[\p{Lu}\d⌘])/u);

/** What `/api/ask` returns: a model's answer, or the crisis helplines, or null when none could be written. */
export interface AskReply {
  answer: string | null;
  /** The question was about the member's own search or applications: answer it from their data, in their browser. */
  go?: WonderIntent;
  source?: "model" | "guide";
  /** The Help section the answer rests on, when the question was about using WonderWorks. */
  section?: { id: string; title: string };
  /** Pages in WonderWorks that go with the answer: picked by the model from a list of ours, so each one exists. */
  links?: ReplyLink[];
  /** AI is off or at its spending limit (Admin → AI usage): what was found without it, never a model's words. */
  free?: true;
}
