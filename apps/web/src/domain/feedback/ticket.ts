/**
 * Every message sent from Feedback / complaints also becomes a customer ticket in the WonderApps portal (owner,
 * 2026-12-29: "whether it's feedback or complaint or whatever, create a ticket in the system"). What the portal takes
 * is fixed by its spec: these fields and no other, and never who wrote it.
 */
import { FEEDBACK_MAX, type FeedbackKind } from "./feedback";

/**
 * On since the privacy notice that says messages are shared with WonderApps went live (owner, 2026-12-29: "Yes, add it
 * and turn on tickets"). Messages sent before that were never handed over. Off again: false here, and what already
 * became a ticket is still forgotten there when its account goes.
 */
export const TICKETS_ON: boolean = true;

/** The portal's own kinds. */
export type TicketKind = "feedback" | "complaint" | "problem" | "idea" | "question" | "other";
const KINDS: Record<FeedbackKind, TicketKind> = { feature: "feedback", functionality: "feedback", idea: "idea", issue: "problem", complaint: "complaint", comment: "feedback" };

export interface TicketBody {
  /** Our own id of the message: the same one every time, so a message is one ticket however often it is sent. */
  ref: string;
  kind: TicketKind;
  text: string;
  at: string;
  /** Where our admins read the message, behind sign-in. */
  link: string;
}

export function ticketBody(m: { id: string; kind: FeedbackKind; message: string; at: string }, origin: string): TicketBody {
  const text = m.message.length > FEEDBACK_MAX ? `${m.message.slice(0, FEEDBACK_MAX - 1)}…` : m.message;
  return { ref: m.id, kind: KINDS[m.kind], text, at: new Date(m.at).toISOString(), link: `${origin}/platform/jobs-lake/feedback?message=${m.id}` };
}

/** Where a message stands: not handed over yet, a ticket, refused by the portal, given up after a week, or to be forgotten there. */
export type TicketState = "waiting" | "sent" | "refused" | "stopped" | "forget";

/** What Admin → Feedback / complaints says about it. */
export function ticketWords(t: { state: TicketState; ticket?: string }): string {
  if (t.state === "sent") return t.ticket ? `Ticket ${t.ticket}` : "Ticket created";
  return t.state === "waiting" ? "Ticket not created yet" : "Ticket couldn't be created";
}
