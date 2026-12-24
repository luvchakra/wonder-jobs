import { NOTICE_REQUIRED_STATUS } from "@/domain/privacy/notice";

/**
 * The server refused a request because this account hasn't accepted the privacy notice in force. Whoever sees that
 * answer says so here, and PrivacyNoticeGate asks. Remembered, so a gate that mounts later still hears it.
 */
let required = false;
const listeners = new Set<() => void>();

/** True (and the notice is asked for) when `res` is that refusal. */
export function noticeRequired(res: { status: number }): boolean {
  if (res.status !== NOTICE_REQUIRED_STATUS) return false;
  required = true;
  listeners.forEach((l) => l());
  return true;
}

export function onNoticeRequired(l: () => void): () => void {
  listeners.add(l);
  if (required) l();
  return () => {
    listeners.delete(l);
  };
}
