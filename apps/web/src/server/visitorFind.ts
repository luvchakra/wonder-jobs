/**
 * Find without an account, on the server (owner, 2026-12-29; open until 31 March 2027). Answers only a module's search,
 * and only as a visitor: whoever is signed in gets nothing more through here than anyone else. It reads no account.
 * What keeps it affordable: a limit per address (hashed, in memory, never stored), a limit for all visitors a day, the
 * same answer given again for a few minutes, and no source that costs money or quota (core.ts, `visitor`).
 */
import { createHash, randomBytes } from "node:crypto";
import { NextResponse, after } from "next/server";
import type { z } from "zod";
import { VISITOR_COUNTED, VISITOR_HEADER, VISITOR_OURS, VISITOR_SEARCH_DAYS, findOpenToVisitors, indiaDay, reachFor, trackedSearch, type VisitorReach } from "@/domain/growth/visitorFind";
import { clientAddress } from "./activityWatch";
import { table } from "./db/table";
import { routeFailed } from "./platform/crash";
import { rateLimit } from "./rateLimit";
import { getSupabaseAdmin } from "./supabase";

type Row = { day: string; module: string; words: string; places: string; searches: number; found_nothing: number };
type Totals = Pick<Row, "day" | "module" | "searches" | "found_nothing">;
const rows = () => table<Row>("visitor_searches");

type Answer = { results: unknown[]; closest?: unknown };
/** Whether a search was answered: the closest listings, shown when nothing did, are not an answer. */
const answered = (a: Answer) => a.results.length > 0 && !a.closest;

export interface VisitorSearch<T> {
  module: string;
  run: (body: T & { visitor: VisitorReach }) => Promise<Answer>;
}

const said = (req: Request) => req.headers.get(VISITOR_HEADER);
export const asksAsVisitor = (req: Request) => said(req) === VISITOR_COUNTED || said(req) === VISITOR_OURS;

const NO_STORE = { "cache-control": "no-store" };
const refuse = (status: number, error: string, extra: Record<string, string> = {}) => NextResponse.json({ error }, { status, headers: { ...NO_STORE, ...extra } });

/** New each time a server starts, so the hash of an address means nothing anywhere else. */
const SALT = randomBytes(16);
/** Names a visitor's address for a limit, for as long as this server runs; the address itself is never kept. */
export const addressKey = (req: Request, what = "visitor") => `${what}:${createHash("sha256").update(SALT).update(clientAddress(req.headers)).digest("hex").slice(0, 12)}`;

/** Today's total, as the last count or a read each few minutes says. */
let today: { day: string; total: number; readAt: number } | null = null;
const READ_AGAIN_MS = 5 * 60_000;

async function searchesToday(now = new Date()): Promise<number> {
  const day = indiaDay(now);
  if (today?.day === day && now.getTime() - today.readAt < READ_AGAIN_MS) return today.total;
  const total = (await rows().find({ day })).reduce((n, r) => n + r.searches, 0);
  today = { day, total, readAt: now.getTime() };
  return total;
}

/** One of our own searches (the browser says so): a bare daily total no report shows, so it still uses up the day's limit. */
const OURS = { module: "ours", words: "", places: "" };

/** Counts one search. A failure is recorded and swallowed: the visitor has their answer. */
export async function countVisitorSearch(module: string, query: string, places: readonly string[], found: boolean, now = new Date(), ours = false): Promise<void> {
  const day = indiaDay(now);
  const t = ours ? OURS : trackedSearch(module, query, places);
  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb.rpc("count_visitor_search", { p_day: day, p_module: t.module, p_words: t.words, p_places: t.places, p_found: found || ours });
      if (error) throw new Error(error.message);
      today = { day, total: Number(data), readAt: now.getTime() };
      return;
    }
    const had = await rows().one({ day, ...t });
    await rows().upsert({ day, ...t, searches: (had?.searches ?? 0) + 1, found_nothing: (had?.found_nothing ?? 0) + (found || ours ? 0 : 1) }, ["day", "module", "words", "places"]);
    today = null;
  } catch (e) {
    routeFailed("visitor search not counted", e);
  }
}

/** The same search gets the same answer for a few minutes: every visitor may see exactly the same, so it can be shared. */
const answers = new Map<string, { at: number; value: Answer }>();
const ANSWER_MS = 5 * 60_000;
const ANSWERS_MAX = 40;

export async function visitorSearch<T>(req: Request, schema: z.ZodType<T>, search: VisitorSearch<T>): Promise<NextResponse> {
  if (!findOpenToVisitors()) return refuse(401, "Sign in to search.");
  const limit = rateLimit(addressKey(req), { capacity: 12, refillPerSec: 1 / 20 });
  if (!limit.ok) return refuse(429, "That's a lot of searches at once. Wait a minute, or create a free account to keep going.", { "retry-after": String(limit.retryAfterSec) });
  const parsed = schema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return refuse(400, parsed.error.issues[0]?.message ?? "Check the details and try again.");
  const body = parsed.data as T & { query?: string; places?: string[]; refresh?: boolean };
  const query = body.query ?? "";
  const places = body.places ?? [];
  const count = (found: boolean) => countVisitorSearch(search.module, query, places, found, new Date(), said(req) === VISITOR_OURS);
  const later = (work: () => Promise<void>) => {
    try {
      after(work);
    } catch {
      void work(); // Outside a request (tests).
    }
  };
  // Asking again on purpose costs the sources a call each time, so it's for members.
  const asked = { ...body, refresh: undefined };
  const key = JSON.stringify([search.module, asked]);
  const kept = answers.get(key);
  if (kept && Date.now() - kept.at < ANSWER_MS) {
    later(() => count(answered(kept.value)));
    return NextResponse.json(kept.value, { headers: NO_STORE });
  }
  try {
    const reach = reachFor(await searchesToday());
    if (!reach) return refuse(429, "Visitors have searched a lot today. Create a free account to keep searching, or come back tomorrow.");
    const value = await search.run({ ...asked, visitor: reach });
    answers.delete(key);
    answers.set(key, { at: Date.now(), value });
    if (answers.size > ANSWERS_MAX) answers.delete(answers.keys().next().value!);
    later(() => count(answered(value)));
    return NextResponse.json(value, { headers: NO_STORE });
  } catch (e) {
    routeFailed(`visitor search (${search.module})`, e);
    return refuse(500, "Something went wrong. Try again.");
  }
}

/** Admin → Visitor searches: the last `days` days, by module, and the words searched most. Never who. */
export async function visitorReport(days = 30, now = new Date()) {
  const since = Array.from({ length: days }, (_, i) => indiaDay(new Date(now.getTime() - i * 86_400_000)));
  // The totals come from the database's own sums (at most a row per module a day); the words from the most searched rows.
  const [read, summed] = await Promise.all([rows().findIn("day", since, {}, { order: "searches", desc: true, limit: 1_000 }), getSupabaseAdmin() ? table<Totals>("visitor_search_days").findIn("day", since) : null]);
  const list = read.filter((r) => r.module !== OURS.module);
  const totals: Totals[] = summed ?? list;
  const add = <R extends Totals>(from: R[], key: (r: R) => string) => {
    const m = new Map<string, { searches: number; nothing: number }>();
    for (const r of from) {
      const t = m.get(key(r)) ?? { searches: 0, nothing: 0 };
      m.set(key(r), { searches: t.searches + r.searches, nothing: t.nothing + r.found_nothing });
    }
    return [...m].map(([k, t]) => ({ key: k, ...t })).sort((a, b) => b.searches - a.searches);
  };
  const day = indiaDay(now);
  return {
    days,
    total: totals.reduce((n, r) => n + r.searches, 0),
    today: totals.filter((r) => r.day === day).reduce((n, r) => n + r.searches, 0),
    modules: add(totals, (r) => r.module),
    words: add(list, (r) => JSON.stringify([r.module, r.words, r.places]))
      .slice(0, 100)
      .map(({ key, ...t }) => {
        const [module, words, places] = JSON.parse(key) as [string, string, string];
        return { module, words, places, ...t };
      }),
  };
}

/** The daily job's part: days older than the notice says are deleted. */
export async function purgeVisitorSearches(now = new Date()): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from("visitor_searches").delete().lt("day", indiaDay(new Date(now.getTime() - VISITOR_SEARCH_DAYS * 86_400_000)));
  if (error) throw new Error(error.message);
}

/** Tests. */
export function resetVisitorFind() {
  today = null;
  answers.clear();
}
