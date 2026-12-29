/**
 * Find without an account (owner, 2026-12-29: "till 31st March 2027, allow users to use the find feature without login
 * also. Keep track of such searches"). The one date rule the pages and the server share, and what is kept of a search:
 * how often some words were searched on a day, never who searched. Pure.
 */

/** The last moment it is open: the end of 31 March 2027, India time. After it, /find leads to sign-in and the server refuses. */
export const FIND_OPEN_UNTIL = "2027-03-31T23:59:59.999+05:30";
export const findOpenToVisitors = (now: Date | number = Date.now()): boolean => new Date(now).getTime() <= Date.parse(FIND_OPEN_UNTIL);

/** The header Find sends from the public pages, so an expired sign-in inside the app is never quietly served as a visitor. */
export const VISITOR_HEADER = "x-wj-visitor";
/** The header's value: counted, or one of our own searches, which no number may include (owner, 2026-12-28). */
export const VISITOR_COUNTED = "1";
export const VISITOR_OURS = "ours";
/** /find?count=off marks the browser it is opened in as ours; ?count=on takes the mark away. */
export const COUNT_PARAM = "count";
export const VISITOR_HOME = "/find";
export const isVisitorPath = (path: string): boolean => path === VISITOR_HOME || path.startsWith(`${VISITOR_HOME}/`);
/** A module's public Find: Jobs is /find itself. */
export const visitorFindHref = (module: string): string => (module === "jobs" ? VISITOR_HOME : `${VISITOR_HOME}/${module}`);

/**
 * How many visitor searches a day the server answers: up to LIVE it also asks the free outside sources, up to TOTAL it
 * answers from what is already stored, and past that it asks the visitor to come back or join. The free hosting plan
 * pauses the whole site past its monthly use (CLAUDE.md, Keep the server asleep).
 */
export const VISITOR_LIVE_PER_DAY = 100;
export const VISITOR_TOTAL_PER_DAY = 400;
/** What a visitor's search may do: ask free sources, or only read what is stored. */
export type VisitorReach = "live" | "stored";
export const reachFor = (searchesToday: number): VisitorReach | null => (searchesToday >= VISITOR_TOTAL_PER_DAY ? null : searchesToday >= VISITOR_LIVE_PER_DAY ? "stored" : "live");

/** How long a day's words are kept (content/privacy.ts says the same). */
export const VISITOR_SEARCH_DAYS = 180;
/** Stands for words we don't keep: a health search, or text that looks like someone's details. */
export const NOT_KEPT = "(not kept)";

const clean = (s: string, max: number) => s.normalize("NFKC").toLowerCase().replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
/** An email, a web address, a handle, or a run of six or more digits (a phone, an id), however spaced. */
const PERSONAL = /@|https?:|www\.|(?:\d[\s().+-]*){6,}/i;

export interface TrackedSearch {
  module: string;
  words: string;
  places: string;
}

/**
 * What is kept of one search. Therapists' words and places are never kept: they can say something about someone's health.
 * Empty words mean "the latest listings".
 */
export function trackedSearch(module: string, query: string, places: readonly string[]): TrackedSearch {
  if (module === "therapists") return { module, words: NOT_KEPT, places: "" };
  const keep = (s: string, max: number) => (PERSONAL.test(s) ? NOT_KEPT : clean(s, max));
  return { module, words: keep(query, 80), places: keep([...places].sort().join(", "), 120) };
}

/** The day in India a search counts for. */
export const indiaDay = (now: Date = new Date()): string => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
