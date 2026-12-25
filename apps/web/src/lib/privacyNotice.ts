import { NOTICE_REQUIRED_STATUS } from "@/domain/privacy/notice";
import { SUSPENDED_STATUS } from "@/domain/privacy/suspended";

/**
 * The server refused a request because this account hasn't accepted the privacy notice in force, or is suspended.
 * Whoever sees that answer says so here, and PrivacyNoticeGate finds out which and shows it. Remembered, so a gate that mounts later still hears it.
 */
export type Refusal = "notice" | "suspended";
let required: Refusal | null = null;
const listeners = new Set<(why: Refusal) => void>();

/** True (and the gate is told) when `res` is one of those refusals. */
export function noticeRequired(res: { status: number }): boolean {
  if (res.status !== NOTICE_REQUIRED_STATUS && res.status !== SUSPENDED_STATUS) return false;
  const why: Refusal = res.status === SUSPENDED_STATUS ? "suspended" : "notice";
  required = why;
  listeners.forEach((l) => l(why));
  return true;
}

export function onNoticeRequired(l: (why: Refusal) => void): () => void {
  listeners.add(l);
  if (required) l(required);
  return () => {
    listeners.delete(l);
  };
}
