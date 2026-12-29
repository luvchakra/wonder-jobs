"use client";
import { COUNT_PARAM, VISITOR_COUNTED, VISITOR_OURS } from "@/domain/growth/visitorFind";

/**
 * "Don't count this browser's searches at /find" (owner's rule, 2026-12-28: no number includes our own or test use).
 * A bare mark kept in the browser: it is set by /find?count=off, or when an account left out of the numbers uses the app
 * here. The server is told only "don't count this one" with a search, and keeps no list of browsers.
 */
const KEY = "wj-not-counted";

export function isNotCounted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setNotCounted(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* Storage is off: the browser stays counted. */
  }
}
/** Reads the link's choice, if it has one. */
export function takeCountChoice(search: string) {
  const choice = new URLSearchParams(search).get(COUNT_PARAM);
  if (choice === "off" || choice === "on") setNotCounted(choice === "off");
}
/** What Find's visitor header says. A browser run by a program (our automated checks) is never counted either. */
export const visitorMark = (): string => (isNotCounted() || (typeof navigator !== "undefined" && navigator.webdriver) ? VISITOR_OURS : VISITOR_COUNTED);
