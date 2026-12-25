/**
 * Crash alerts (owner, 2026-12-24): what is kept about a crash on the live site, and when it emails the team.
 *
 * A report says what broke and where, never who it happened to: no account, address or IP, no query string, and
 * nothing a person typed (`cleanMessage`, `cleanPath`). The same crash again is counted, not emailed again: one email
 * the first time, then at most one a day while it goes on, inside a daily limit so a bad release can't flood a mailbox.
 */
export type CrashSide = "server" | "browser";

export interface Crash {
  side: CrashSide;
  /** The route or page it happened on, without anyone's ids. */
  where: string;
  message: string;
  /** e.g. "Chrome on Android"; browser crashes only. */
  device?: string;
}

export interface CrashGroup extends Crash {
  id: string;
  count: number;
  first: string;
  last: string;
  /** When an email about it last went out. Missing: none has. */
  mailedAt?: string;
}

export interface CrashLog {
  groups: CrashGroup[];
  /** The emails sent in the last day, for the daily limit. */
  mails: { at: string; side: CrashSide }[];
}

const DAY = 86_400_000;
export const KEEP_GROUPS = 50;
export const KEEP_MS = 30 * DAY;
/** Emails a day. Browser reports come from outside, so they can never use up the server's. */
export const MAILS_A_DAY: Record<CrashSide, number> = { server: 10, browser: 5 };
const MAX_MESSAGE = 300;

/** An error's words without anything personal: emails, ids, long numbers, database values and quoted text go; names of tables and fields stay. */
export function cleanMessage(raw: unknown): string {
  const s = String(raw ?? "")
    .slice(0, 2000)
    .replace(/(https?:\/\/[^\s"'?#]+)[?#][^\s"']*/g, "$1")
    .replace(/[^\s"'<>()=]+@[^\s"'<>()=]+\.[a-z]{2,}/gi, "[email]")
    .replace(/=\([^)]*\)/g, "=(…)")
    // Quoted text stays only when it reads like a name in the code ("wonderjobs.portfolios"), never a sentence.
    .replace(/"([^"]*)"/g, (all, q: string) => (/^[\w.:-]{1,80}$/.test(q) ? all : '"…"'))
    .replace(/(?<!\w)'([^']*)'(?!\w)/g, (all, q: string) => (/^[\w.:-]{1,80}$/.test(q) ? all : "'…'"))
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, "[id]")
    .replace(/\b(?=[\w-]*\d)[\w-]{20,}\b/g, "[id]")
    .replace(/\d{5,}/g, "[n]")
    .replace(/\s+/g, " ")
    .trim();
  return s.slice(0, MAX_MESSAGE) || "Unknown error";
}

/** Addresses whose next part names a person, a company or a private link. */
const NAMED = new Set(["p", "s", "c", "j", "certificate", "careers"]);

/** A page's address without its query and without any id, name or token in it. */
export function cleanPath(raw: unknown): string {
  const path = String(raw ?? "").split(/[?#]/)[0].slice(0, 500);
  if (!path.startsWith("/")) return "unknown page";
  const parts = path.split("/").filter(Boolean).slice(0, 8);
  return "/" + parts.map((p, i) => (/^[a-z][a-z-]{0,30}$/.test(p) && !(i > 0 && NAMED.has(parts[i - 1])) ? p : "…")).join("/");
}

/** The browser and system, never the full string that could single a device out. */
export function deviceOf(ua: string | null | undefined): string | undefined {
  if (!ua) return undefined;
  const browser = /Edg/.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "A browser";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** A tab left open across a release asks for files that are gone. Reloading fixes it; nothing is broken. */
export const isStaleBuild = (message: string) => /ChunkLoadError|Loading (CSS )?chunk|Failed to load chunk|dynamically imported module|Importing a module script failed/i.test(message);

/** Not a crash of ours: the connection dropped, the person left the page, or a browser's own noise. */
export const isNoise = (message: string) => isStaleBuild(message) || /AbortError|\baborted\b|Failed to fetch|Load failed|NetworkError|network error|ResizeObserver|^(Uncaught )?Script error/i.test(message);

export const crashId = (c: Crash) => `${c.side}|${c.where}|${c.message}`;

/** The stored log, or an empty one for anything missing or unusable. */
export function cleanLog(raw: unknown): CrashLog {
  const r = (raw ?? {}) as Partial<CrashLog>;
  return { groups: Array.isArray(r.groups) ? r.groups : [], mails: Array.isArray(r.mails) ? r.mails : [] };
}

/** Counts `times` more of a crash, newest first, and says whether it is time to email about it. */
export function addCrash(log: CrashLog, crash: Crash, times: number, now: Date): { log: CrashLog; group: CrashGroup; mail: boolean } {
  const id = crashId(crash);
  const at = now.toISOString();
  const age = (iso: string) => now.getTime() - Date.parse(iso);
  const had = log.groups.find((g) => g.id === id);
  const group: CrashGroup = had ? { ...had, ...crash, count: had.count + times, last: at } : { ...crash, id, count: times, first: at, last: at };
  const mails = log.mails.filter((m) => age(m.at) < DAY);
  const due = !group.mailedAt || age(group.mailedAt) >= DAY;
  const mail = due && mails.filter((m) => m.side === crash.side).length < MAILS_A_DAY[crash.side];
  const groups = [group, ...log.groups.filter((g) => g.id !== id && age(g.last) < KEEP_MS)].slice(0, KEEP_GROUPS);
  return { log: { groups, mails }, group, mail };
}

/** The log once the email about a crash has gone. */
export function markMailed(log: CrashLog, group: CrashGroup, now: Date): CrashLog {
  const at = now.toISOString();
  return { groups: log.groups.map((g) => (g.id === group.id ? { ...g, mailedAt: at } : g)), mails: [...log.mails, { at, side: group.side }] };
}
