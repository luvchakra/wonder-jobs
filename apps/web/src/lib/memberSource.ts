import { sourceOf, type MemberSource } from "@/domain/growth/source";
import { USER_COOKIE } from "@/lib/auth/config";

/**
 * Where this visit began, held in this browser tab only until the person joins (no cookie, no localStorage). It leaves
 * the tab with a sign-up by email (`lib/auth/browser.ts`) or right after a new member agrees to the privacy notice.
 * Nothing here may ever stop a page or a sign-up: every failure is silent, and the member then counts as unknown.
 */
const KEY = "wj-came-from";

export function rememberFirstPage() {
  try {
    // A member's own visits aren't noted, nor is an emailed link's landing: that sign-up already sent its own.
    if (document.cookie.includes(`${USER_COOKIE}=`) || location.pathname.startsWith("/auth/") || sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, JSON.stringify(sourceOf(location.href, document.referrer)));
  } catch {
    /* storage is off */
  }
}

export function firstPage(): MemberSource | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as MemberSource | null;
  } catch {
    return null;
  }
}

/** Once, after the first sign-in. The server keeps it only for a new account that has none yet. */
export function sendFirstPage() {
  try {
    const from = firstPage();
    if (!from) return;
    sessionStorage.removeItem(KEY);
    void fetch("/api/member-source", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(from), keepalive: true }).catch(() => {});
  } catch {
    /* storage is off */
  }
}
