/**
 * Where the hosted gateway keeps its state: three small documents in `wonderjobs.gateway_state` (see migration 0044),
 * so a search never rewrites the big one. Every write names the version it read (compare-and-set); one that lost a race
 * reloads and runs again, so two requests never overwrite each other. With no Supabase (local, tests) it is held in
 * memory by `table()`. The gateway's own code (apps/data-gateway) sees only read / change / lazy / flush.
 */
import { table } from "@/server/db/table";
import { getSupabaseAdmin } from "@/server/supabase";
import { dataEvery, dataFrom, dataWritable, loadDataDb, WRITE_FRESH_MS } from "@/server/dataDb";
import { initial, listingText, matchesTokens, matchesWords, queryWords, type GatewayListing, type GatewayState } from "../../../../data-gateway/src/core.mjs";
import type { GatewayStore } from "../../../../data-gateway/src/handler.mjs";

type Part = "main" | "listings" | "usage";
const PARTS: Part[] = ["main", "listings", "usage"];
interface Row extends Record<string, unknown> {
  id: string;
  version: number;
  doc: unknown;
}
const rows = () => table<Row>("gateway_state");

/** A reader that is more than this old reloads, so a revoked key stops working within seconds on every instance. */
const FRESH_MS = 5000;
const TRIES = 6;

function split(s: GatewayState): Record<Part, string> {
  // Listings live in their own table (gateway_listings); the old 'listings' document is only read once, to move it.
  const { listings: _listings, usage, ...main } = s; // eslint-disable-line @typescript-eslint/no-unused-vars
  return { main: JSON.stringify(main), listings: "[]", usage: JSON.stringify(usage) };
}
function join(docs: Partial<Record<Part, unknown>>): GatewayState {
  const base = initial();
  const main = (docs.main ?? {}) as Partial<GatewayState>;
  return { ...base, ...main, version: 1, runs: Array.isArray(main.runs) ? main.runs : [], listings: [], usage: (docs.usage as GatewayState["usage"]) ?? [] };
}

export class SupabaseGatewayStore implements GatewayStore {
  readonly listings = new GatewayListingsTable();
  private snap: { state: GatewayState; versions: Partial<Record<Part, number>>; at: number } | null = null;
  private loading: Promise<void> | null = null;
  private pending: ((s: GatewayState) => void)[] = [];

  private async load() {
    const found = await rows().findIn("id", PARTS);
    const docs: Partial<Record<Part, unknown>> = {};
    const versions: Partial<Record<Part, number>> = {};
    for (const r of found) if ((PARTS as string[]).includes(r.id)) { docs[r.id as Part] = r.doc; versions[r.id as Part] = Number(r.version); }
    this.snap = { state: join(docs), versions, at: Date.now() };
    // Once: listings still in the old single document move to their table, then the document is emptied.
    const legacy = Array.isArray(docs.listings) ? (docs.listings as GatewayListing[]) : [];
    if (legacy.length && versions.listings !== undefined) {
      await this.listings.upsert(legacy);
      await rows().update({ id: "listings", version: versions.listings }, { version: versions.listings + 1, doc: [] });
      versions.listings += 1;
    }
  }
  private async fresh(force = false) {
    if (!force && this.snap && Date.now() - this.snap.at < FRESH_MS) return;
    this.loading ??= this.load().finally(() => { this.loading = null; });
    await this.loading;
  }

  async read<T>(fn: (state: GatewayState) => T): Promise<T> {
    await this.fresh();
    return fn(this.snap!.state);
  }

  async change<T>(fn: (state: GatewayState) => T): Promise<T> {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      await this.fresh(true);
      const { state, versions } = this.snap!;
      const before = split(state);
      const next = structuredClone(state);
      const result = fn(next);
      const after = split(next);
      const written = { ...versions };
      let conflict = false;
      for (const part of PARTS) {
        if (after[part] === before[part]) continue;
        const doc = JSON.parse(after[part]) as unknown;
        const v = versions[part];
        if (v === undefined) {
          try { await rows().insert({ id: part, version: 1, doc }); written[part] = 1; } catch { conflict = true; break; }
        } else if ((await rows().update({ id: part, version: v }, { version: v + 1, doc })) === 1) written[part] = v + 1;
        else { conflict = true; break; }
      }
      if (!conflict) { this.snap = { state: next, versions: written, at: Date.now() }; return result; }
    }
    throw new Error("The gateway's state was changing too fast to save; try again");
  }

  /** A change that can wait: applied to what this instance holds now, written by flush() (after the response). */
  lazy(fn: (state: GatewayState) => void) {
    if (this.snap) fn(this.snap.state);
    this.pending.push(fn);
  }
  async flush() {
    const fns = this.pending.splice(0);
    if (!fns.length) return;
    await this.change((s) => { for (const f of fns) f(s); });
  }
}

/** A listing as its table row. */
function toRow(l: GatewayListing) {
  return {
    id: l.id,
    source_id: l.sourceId,
    module: l.module,
    location: (l.location ?? "").toLowerCase(),
    // A prospect dataset's row is also found by its tokens (category and contact marks); a module's row has none.
    search_text: `${l.title} ${l.organization} ${l.description} ${l.attributes?.breadcrumb ?? ""}${l.tokens ? ` ${l.tokens}` : ""}`.toLowerCase().slice(0, 20000),
    sort_at: l.publishedAt || l.observedAt,
    observed_at: l.observedAt,
    expires_at: l.expiresAt,
    doc: l,
    updated_at: new Date().toISOString(),
  };
}
/** Words and places for an ILIKE pattern: wildcards, quotes and PostgREST's own separators taken out. */
const likeSafe = (s: string) => s.replace(/[%_\\,()"'*:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
const CHUNK = 500;

/** `anyOf` / `all`: a prospect search's tokens (one of each group / every one of); `noCount`: skip the exact count (WJ-815). */
type Plan = { module: string; query: string; locations: string[]; limit: number; offset: number; sourceIds: string[]; anyOf?: string[][]; all?: string[]; noCount?: boolean };
/** A token is letters and digits only, so it is safe inside an ILIKE pattern and PostgREST's or(). */
const tokenSafe = (t: string) => /^[a-z0-9]{1,60}$/.test(t);
const g2 = globalThis as unknown as { __wlListings?: Map<string, GatewayListing> };
const mem = () => (g2.__wlListings ??= new Map());

/**
 * The gateway's listings, one row each in `wonderjobs.gateway_listings` (migration 0045): a search is one SQL query
 * (module, allowed sources, unexpired, words, places, newest first, a page and the count), and a collection writes
 * only its own source's rows. Without Supabase (local, tests) they are kept in memory with the same rules.
 */
/**
 * The listings table for one module, in whichever database holds that module's data (dataDb: its own data database,
 * the shared one, or the main one): a function that starts a fresh query each call. Null without Supabase (local,
 * tests: memory).
 */
async function listingsTable(module: string): Promise<(() => NonNullable<ReturnType<typeof dataFrom>>) | null> {
  if (!getSupabaseAdmin()) return null;
  await loadDataDb();
  return () => dataFrom("gateway_listings", module)!;
}

/** The listings table in every database that may hold some listings now (for work not about one module). */
async function everyListingsTable(): Promise<ReturnType<typeof dataEvery> | null> {
  if (!getSupabaseAdmin()) return null;
  await loadDataDb();
  return dataEvery("gateway_listings");
}

export class GatewayListingsTable {
  async search(plan: Plan): Promise<{ rows: GatewayListing[]; matched: number }> {
    if (!plan.sourceIds.length) return { rows: [], matched: 0 };
    const now = new Date().toISOString();
    const words = queryWords(plan.query).map(likeSafe).filter(Boolean);
    const places = plan.locations.map(likeSafe).filter(Boolean);
    const sb = await listingsTable(plan.module);
    if (!sb) {
      const all = [...mem().values()]
        .filter((l) => l.module === plan.module && plan.sourceIds.includes(l.sourceId) && l.status === "active" && l.expiresAt > now && matchesWords(listingText(l), words.join(" ")) && matchesTokens(listingText(l), plan) && (!places.length || places.some((p) => l.location.toLowerCase().includes(p))))
        .sort((a, b) => (b.publishedAt || b.observedAt).localeCompare(a.publishedAt || a.observedAt) || a.id.localeCompare(b.id));
      return { rows: all.slice(plan.offset, plan.offset + plan.limit), matched: all.length };
    }
    let req = (plan.noCount ? sb().select("doc") : sb().select("doc", { count: "exact" })).eq("module", plan.module).in("source_id", plan.sourceIds).gt("expires_at", now);
    // Every word must appear somewhere (not the words as one phrase).
    for (const w of words) req = req.ilike("search_text", `%${w}%`);
    // A prospect search's tokens: every `all` one, and one of each `anyOf` group.
    for (const t of (plan.all ?? []).filter(tokenSafe)) req = req.ilike("search_text", `%${t}%`);
    for (const group of plan.anyOf ?? []) {
      const any = group.filter(tokenSafe);
      if (any.length) req = req.or(any.map((t) => `search_text.ilike.%${t}%`).join(","));
    }
    if (places.length) req = req.or(places.map((p) => `location.ilike.%${p}%`).join(","));
    const { data, error, count } = await req.order("sort_at", { ascending: false }).order("id").range(plan.offset, plan.offset + plan.limit - 1);
    // A page past the last listing is an empty page, not a failure (PostgREST answers it with an error, WJ-1766).
    if (error?.code === "PGRST103") return { rows: [], matched: count ?? 0 };
    if (error) throw new Error(`Could not search gateway listings: ${error.message}`);
    const found = (data ?? []).map((r) => (r as { doc: GatewayListing }).doc);
    return { rows: found, matched: plan.noCount ? found.length : (count ?? 0) };
  }

  /** One listing by id: its module isn't known here, so each database that may hold it is asked in turn. */
  async get(id: string): Promise<GatewayListing | undefined> {
    const every = await everyListingsTable();
    if (!every) return mem().get(id);
    for (const db of every) {
      const { data, error } = await db.from().select("doc").eq("id", id).limit(1);
      if (error) throw new Error(`Could not read a gateway listing: ${error.message}`);
      const doc = (data?.[0] as { doc: GatewayListing } | undefined)?.doc;
      if (doc) return doc;
    }
    return undefined;
  }

  /** Saves listings, each module's into the database that holds that module's data and no other. */
  async upsert(list: GatewayListing[]) {
    if (!getSupabaseAdmin()) { for (const l of list) mem().set(l.id, l); return; }
    await loadDataDb(false, WRITE_FRESH_MS);
    // Where the listings live isn't known yet (dataDb): fail the collection (it's retried) rather than write them to
    // the wrong database.
    if (!dataWritable()) throw new Error("The WorksLake DDB setting couldn't be read; collect again shortly.");
    const byModule = new Map<string, GatewayListing[]>();
    for (const l of list) byModule.set(l.module, [...(byModule.get(l.module) ?? []), l]);
    for (const [module, rows] of byModule) {
      const sb = (await listingsTable(module))!;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const { error } = await sb().upsert(rows.slice(i, i + CHUNK).map(toRow), { onConflict: "id" });
        if (error) throw new Error(`Could not save gateway listings: ${error.message}`);
      }
    }
  }

  /**
   * A collection's results for one source. A feed read whole replaces what the source had (rows it didn't see this run
   * are older than the run, so they go); a crawl or paged feed adds to it. Expired rows of the source go either way.
   * Returns how many the source now holds.
   */
  async replace(sourceId: string, results: GatewayListing[], merge: boolean): Promise<number> {
    const now = new Date().toISOString();
    const runAt = results.reduce((m, l) => (l.observedAt < m ? l.observedAt : m), now);
    // Listing retention (owner, 2026-12-12): a posting already older than the threshold isn't written again.
    const { postedTooLongAgo, writeCutoff } = await import("@/server/jobslake/safeguards");
    const cutoff = await writeCutoff();
    if (cutoff) results = results.filter((l) => !postedTooLongAgo({ module: l.module, postedAt: l.publishedAt, attributes: l.attributes }, cutoff));
    await this.upsert(results);
    const every = await everyListingsTable();
    if (!every) {
      for (const [id, l] of mem()) if (l.sourceId === sourceId && (l.expiresAt <= now || (!merge && l.observedAt < runAt))) mem().delete(id);
      return [...mem().values()].filter((l) => l.sourceId === sourceId).length;
    }
    // A source's listings may sit in more than one database (one source can feed several modules): each is cleaned.
    let total = 0;
    for (const db of every) {
      const gone = await db.from().delete().eq("source_id", sourceId).lte("expires_at", now);
      if (gone.error) throw new Error(`Could not remove expired gateway listings: ${gone.error.message}`);
      if (!merge) {
        const old = await db.from().delete().eq("source_id", sourceId).lt("observed_at", runAt);
        if (old.error) throw new Error(`Could not remove gateway listings a source no longer has: ${old.error.message}`);
      }
      const { count, error } = await db.from().select("id", { count: "exact", head: true }).eq("source_id", sourceId);
      if (error) throw new Error(`Could not count gateway listings: ${error.message}`);
      total += count ?? 0;
    }
    return total;
  }

  /** Live listings per source and per module, for the admin page. */
  async counts(pairs: { sourceId: string; modules: string[] }[]): Promise<{ bySource: Record<string, number>; byModule: Record<string, number> }> {
    const now = new Date().toISOString();
    const bySource: Record<string, number> = {}, byModule: Record<string, number> = {};
    for (const { sourceId, modules } of pairs)
      for (const mod of modules) {
        let n = 0;
        const sb = await listingsTable(mod);
        if (!sb) n = [...mem().values()].filter((l) => l.sourceId === sourceId && l.module === mod && l.expiresAt > now).length;
        else {
          const { count, error } = await sb().select("id", { count: "exact", head: true }).eq("source_id", sourceId).eq("module", mod).gt("expires_at", now);
          if (error) throw new Error(`Could not count gateway listings: ${error.message}`);
          n = count ?? 0;
        }
        if (!n) continue;
        bySource[sourceId] = (bySource[sourceId] ?? 0) + n;
        byModule[mod] = (byModule[mod] ?? 0) + n;
      }
    return { bySource, byModule };
  }
}

/** Tests. */
export function resetGatewayListingsForTests() {
  g2.__wlListings = new Map();
}
