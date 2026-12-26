import { z } from "zod";
import { PRIVACY_NOTICE_VERSION } from "@/content/privacy";

/**
 * What accepting the privacy notice sends: the version in force and the person's age band. "adult" is 18 or older;
 * "guardian" is 16 or 17 with a parent or guardian's agreement. An older page's `adult: true` still reads as "adult".
 */
const Current = z.object({ noticeVersion: z.literal(PRIVACY_NOTICE_VERSION), accept: z.literal(true), age: z.enum(["adult", "guardian"]) }).strict();
const Older = z.object({ noticeVersion: z.literal(PRIVACY_NOTICE_VERSION), accept: z.literal(true), adult: z.literal(true) }).strict();

const Seen = z.object({ noticeVersion: z.literal(PRIVACY_NOTICE_VERSION), seen: z.literal(true) }).strict();

/** Closing the card that says what the notice changed: they were told, nothing is agreed. */
export const isSeenBody = (raw: unknown) => Seen.safeParse(raw).success;

export type AgeBand = "adult" | "guardian";

export function parseConsentBody(raw: unknown): AgeBand | null {
  const now = Current.safeParse(raw);
  if (now.success) return now.data.age;
  return Older.safeParse(raw).success ? "adult" : null;
}
