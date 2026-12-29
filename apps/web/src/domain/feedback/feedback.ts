/**
 * Feedback a member sends about WonderWorks itself (owner, 2026-12-23: "create option for users to provide feedback on
 * the features, functionalities, idea, issues, comments of the application"). It is kept with the contact form's
 * messages (`contact_messages`), told apart by its topic, `feedback:<kind>`. Complaints come the same way, so members
 * and admins see it as "Feedback / complaints" (owner, 2026-12-29: "make it feedback/complaints").
 */
export const FEEDBACK_NAME = "Feedback / complaints";

export const FEEDBACK_KINDS = [
  { id: "feature", label: "Feature", ask: "Which feature, and what do you think of it?" },
  { id: "functionality", label: "Functionality", ask: "What works well, or could work better?" },
  { id: "idea", label: "Idea", ask: "What would you like WonderWorks to do?" },
  { id: "issue", label: "Issue", ask: "What went wrong, and what did you expect?" },
  { id: "complaint", label: "Complaint", ask: "What are you unhappy with, and what would put it right?" },
  { id: "comment", label: "Comment", ask: "What would you like to tell us?" },
] as const;

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]["id"];
export const FEEDBACK_KIND_IDS = FEEDBACK_KINDS.map((k) => k.id) as [FeedbackKind, ...FeedbackKind[]];
export const FEEDBACK_MIN = 10;
export const FEEDBACK_MAX = 4000;
/** How many a member can send in an hour. */
export const FEEDBACK_PER_HOUR = 5;

const PREFIX = "feedback:";
export const feedbackTopic = (kind: FeedbackKind) => `${PREFIX}${kind}`;

/** The kind a stored topic names; undefined for a contact-form message. */
export function feedbackKind(topic: string): FeedbackKind | undefined {
  return FEEDBACK_KINDS.find((k) => feedbackTopic(k.id) === topic)?.id;
}

export const kindLabel = (kind: FeedbackKind) => FEEDBACK_KINDS.find((k) => k.id === kind)!.label;

/** The page feedback was sent from: a path inside the app, without its query or hash. Anything else is dropped. */
export function feedbackPage(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const path = raw.split(/[?#]/)[0].slice(0, 300);
  return /^\/(app|help|platform|extension)(\/|$)/.test(path) ? path : undefined;
}

/** A piece of feedback as the member who sent it sees it. */
export interface MyFeedback {
  id: string;
  kind: FeedbackKind;
  message: string;
  at: string;
  /** The team marked it handled. */
  handled: boolean;
}

/** A message as a platform admin sees it: feedback, or one from the contact form (`kind` empty, its `topic` said). */
export interface InboxMessage {
  id: string;
  kind?: FeedbackKind;
  topic: string;
  message: string;
  name: string;
  email: string;
  page?: string;
  device?: string;
  at: string;
  handledAt?: string;
  /** Its customer ticket in the WonderApps portal, in words. */
  ticket?: string;
}
