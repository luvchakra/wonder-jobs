"use client";
import { authConfigured } from "./config";
import { readUserCookie } from "./browser";

/**
 * What a signed-in page does when it is shown: nothing while its account is the one signed in; go to sign-in when nobody
 * is; load again when another account is. The server guards every request for a page, but the browser's Back button (its
 * own copy of the page) and a tab left open ask nobody.
 */
export function pageOwnerCheck(shownFor: string | null, signedIn: string | null, configured = authConfigured()): "stay" | "sign-in" | "reload" {
  if (!configured) return "stay";
  if (!signedIn) return "sign-in";
  return shownFor && shownFor !== signedIn ? "reload" : "stay";
}

/** Runs the check on this page. True when the page is being left. `shownFor`: the account it was drawn for, when known. */
export function leaveIfSignedOut(shownFor: string | null): boolean {
  const next = pageOwnerCheck(shownFor, readUserCookie());
  if (next === "stay") return false;
  if (next === "reload") window.location.reload();
  else window.location.replace(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
  return true;
}
