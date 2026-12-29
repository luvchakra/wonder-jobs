"use client";
import { create, type StoreApi, type UseBoundStore } from "zustand";
import { persist } from "zustand/middleware";
import type { ModuleId } from "@/wonderworks/manifest";
import { createRemoteStorage, onRemoteChange } from "@/store/remoteStorage";
import { getClientMode, storageKeyFor } from "@/lib/mode";
import { lastEntries, memoOnInputs, recentEntries, remembered, shortened } from "./catalog";
import type { FindRun } from "./find/ModuleFind";

/** Caps, like store/jobs.ts: what a reload needs, never an uncapped list. */
export const MODULE_SAVED_CAP = 300;
export const MODULE_RESPONSES_CAP = 300;
export const MODULE_RECENT_CAP = 10;
/** How many of the last search's results a reload keeps (the rest come back with the next search). */
export const MODULE_CATALOG_CAP = 200;
/** A posting found closed stays out of the results this long, as on Jobs. */
export const CLOSED_DAYS = 7;
const CLOSED_CAP = 500;
/** How much of a listing's description storage keeps, as on Jobs. */
export const STORED_DESCRIPTION = 1500;

/** One response the person made in a module (an application, a booking request, an RSVP…), by listing id. */
export interface ModuleResponseRef {
  stage: string;
  at: string;
  /** Where it stands within the stage, as the module names it ("applied", "withdrawn"). */
  status?: string;
  /** What the person did toward it, oldest first ("resume", "apply_opened"), as Jobs' Preparing cards show. */
  marks?: string[];
  /** When it happens, as the person entered it for an outside listing ("YYYY-MM-DD" or "YYYY-MM-DDTHH:mm"): listing/progress.ts. */
  when?: string;
  /** The person's own note on it (at most 300 characters). */
  note?: string;
}

export interface ModuleRefine {
  values: Record<string, string>;
  places: string[];
  sort?: string;
}

/** Pure: Refine as it's kept: set values only, capped, so a stray or huge value never grows the document. Exported for tests. */
export function compactRefine(r: Partial<ModuleRefine> | null | undefined): ModuleRefine | null {
  if (!r) return null;
  const values = Object.fromEntries(
    Object.entries(r.values ?? {})
      .filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "" && e[0].length <= 40)
      .slice(0, 20)
      .map(([k, v]) => [k, v.slice(0, 200)]),
  );
  const places = (r.places ?? []).filter((p) => typeof p === "string" && p.trim()).slice(0, 10).map((p) => p.slice(0, 80));
  const sort = typeof r.sort === "string" && r.sort ? r.sort.slice(0, 40) : undefined;
  if (!Object.keys(values).length && !places.length && !sort) return null;
  return { values, places, ...(sort ? { sort } : {}) };
}

/** The last search as Find showed it: what was searched, where, each source's count, and the results in order. */
export type StoredRun = FindRun<{ id: string }> & { at: string };

export interface ModuleState {
  /** listingId → savedAt. */
  saved: Record<string, string>;
  /** listingId → where it stands in the module's Pipeline. */
  responses: Record<string, ModuleResponseRef>;
  /** What the person searched for, newest first. */
  recentSearches: string[];
  /** What they looked for among their saves (Saved's own box), newest first. */
  recentSavedSearches: string[];
  /** listingId → what Saved and Pipeline show of it (the module's own card fields), kept only while it's saved or responded to. */
  items: Record<string, unknown>;
  /** The person's profile for this module (its manifest's `persona`), as they confirmed it. Null until they do. */
  persona: Record<string, unknown> | null;
  /** The last search, so opening Find shows it again instead of searching. */
  lastRun: StoredRun | null;
  /** Listings found closed on their own site (id → when and why): out of the results for a week; a saved one stays. */
  closed: Record<string, { at: string; reason: string }>;
  /** When each listing's own link was last found open (id → ISO time), so it isn't re-checked every visit. */
  linkOpenAt: Record<string, string>;
  /**
   * Find's Refine as last saved: its choices, places and sort (owner, 2026-11-07: "once i refresh the page, the selection
   * disappears. ensure all saved refine items are persisted in all modules"). Null until Refine is first saved.
   */
  refine: ModuleRefine | null;
  setRefine: (patch: Partial<ModuleRefine>) => void;
  /** Save or unsave; `item` is the listing as the card showed it. */
  toggleSaved: (listingId: string, item?: unknown) => void;
  /**
   * Set where a response stands; `item` keeps the listing with it (for Pipeline after a reload), `mark` adds what the
   * person did toward it, and marks already there are kept.
   */
  setResponse: (listingId: string, stage: string, extra?: { status?: string; mark?: string; item?: unknown; /** Kept when left out; null clears it. */ when?: string | null; note?: string | null }) => void;
  /** Take a response out of the module's Pipeline. */
  clearResponse: (listingId: string) => void;
  /** Into Find's history, or Saved's. */
  rememberSearch: (q: string, where?: "find" | "saved") => void;
  forgetSearch: (q: string, where?: "find" | "saved") => void;
  setPersona: (p: Record<string, unknown>) => void;
  /** Keep a finished search (closed listings left out). */
  setLastRun: (run: FindRun<{ id: string }>) => void;
  markClosed: (listingId: string, reason: string) => void;
  markLinkOpen: (listingIds: string[]) => void;
}

/** A listing the person has seen: kept with a save or response, else from the last search. */
export const findListing = (s: Pick<ModuleState, "items" | "lastRun">, id: string): unknown => s.items[id] ?? s.lastRun?.results.find((r) => r.id === id) ?? opened.get(id);

/**
 * Listings opened from a post or a shared link (owner, 2026-11-23: "take user to the details page of this entry
 * directly"): kept in memory for this visit only, never stored or synced, so a module's own page shows one that isn't in
 * the person's saves or last search. Saving it there keeps it as any save does.
 */
const opened = new Map<string, unknown>();
export function rememberOpened(listing: { id: string }): void {
  opened.set(listing.id, listing);
  if (opened.size > 50) opened.delete(opened.keys().next().value!);
}

/**
 * Modules whose searches are never stored: the last search, its results and the recent searches then live in memory for
 * the session only and are never written to the account. Saves and the person's own settings still persist. None today:
 * Therapists was on it, and the owner took it off (2026-10-31) so a reload keeps the last search and its results, as in
 * every module. They stay in the person's own account (tenant-scoped, never shared); the server still keeps no search.
 */
export const PRIVATE_SEARCH_MODULES: ReadonlySet<ModuleId> = new Set<ModuleId>();

/** What a module may set when its store is first made. */
export interface ModuleStoreOptions {
  /** A listing as storage keeps it. By default a `description` longer than STORED_DESCRIPTION is shortened, as on Jobs. */
  trimItem?: (item: unknown) => unknown;
}

/** A listing kept short in storage: its description cut to STORED_DESCRIPTION, ending "…". Exported for tests. */
export function storedListing(item: unknown): unknown {
  const d = (item as { description?: unknown } | null)?.description;
  return typeof d === "string" && d.length > STORED_DESCRIPTION ? { ...(item as object), description: shortened(d, STORED_DESCRIPTION) } : item;
}

const newestFirst = <T>(rec: Record<string, T>, at: (v: T) => string, cap: number) => Object.fromEntries(Object.entries(rec).sort(([, a], [, b]) => at(b).localeCompare(at(a))).slice(0, cap));

const openOnly = (run: FindRun<{ id: string }>, closed: ModuleState["closed"], saved: ModuleState["saved"]) => {
  const recent = recentEntries(closed, (c) => c.at, CLOSED_DAYS, CLOSED_CAP);
  return run.results.filter((r) => !recent[r.id] || saved[r.id]);
};

/** The last run as storage keeps it: its first MODULE_CATALOG_CAP results, each trimmed. */
function storedRun(run: StoredRun | null | undefined, trim: (item: unknown) => unknown): StoredRun | null {
  if (!run) return null;
  return { ...run, results: run.results.slice(0, MODULE_CATALOG_CAP).map((r) => trim(r) as { id: string }) };
}

/** What persists: trimmed to the caps, and listing snapshots only for what's still saved or responded to. Exported for tests. */
export function compactModuleState(
  s: Pick<ModuleState, "saved" | "responses" | "recentSearches"> & Partial<Pick<ModuleState, "items" | "persona" | "recentSavedSearches" | "lastRun" | "closed" | "linkOpenAt" | "refine">>,
  trim: (item: unknown) => unknown = storedListing,
) {
  const saved = newestFirst(s.saved, (v) => v, MODULE_SAVED_CAP);
  const responses = newestFirst(s.responses, (v) => v.at, MODULE_RESPONSES_CAP);
  const items = Object.fromEntries(Object.entries(s.items ?? {}).filter(([id]) => id in saved || id in responses));
  const lastRun = storedRun(s.lastRun, trim);
  const shown = new Set(lastRun?.results.map((r) => r.id));
  return {
    saved,
    responses,
    recentSearches: s.recentSearches.slice(0, MODULE_RECENT_CAP),
    recentSavedSearches: (s.recentSavedSearches ?? []).slice(0, MODULE_RECENT_CAP),
    items,
    persona: s.persona ?? null,
    lastRun,
    closed: recentEntries(s.closed, (c) => c.at, CLOSED_DAYS, CLOSED_CAP),
    linkOpenAt: lastEntries(s.linkOpenAt, CLOSED_CAP, (id) => shown.has(id) || id in saved),
    refine: compactRefine(s.refine),
  };
}

type Persisted = ReturnType<typeof compactModuleState>;

function make(id: ModuleId, opts: ModuleStoreOptions) {
  const name = moduleStoreName(id);
  const trim = opts.trimItem ?? storedListing;
  const privateSearch = PRIVATE_SEARCH_MODULES.has(id);
  // Persisting runs on every change; the run (up to MODULE_CATALOG_CAP listings) is copied only when it changed.
  const persisted = memoOnInputs(
    (saved: ModuleState["saved"], responses: ModuleState["responses"], recentSearches: string[], recentSavedSearches: string[], items: ModuleState["items"], persona: ModuleState["persona"], lastRun: ModuleState["lastRun"], closed: ModuleState["closed"], linkOpenAt: ModuleState["linkOpenAt"], refine: ModuleState["refine"]) =>
      // A private-search module keeps no searches, and so no Refine either (what someone narrows to can say as much).
      compactModuleState(privateSearch ? { saved, responses, recentSearches: [], recentSavedSearches: [], items, persona, lastRun: null, closed, linkOpenAt, refine: null } : { saved, responses, recentSearches, recentSavedSearches, items, persona, lastRun, closed, linkOpenAt, refine }, trim),
  );
  const store = create<ModuleState>()(
    persist<ModuleState, [], [], Persisted>(
      (set) => ({
        saved: {},
        responses: {},
        recentSearches: [],
        recentSavedSearches: [],
        items: {},
        persona: null,
        lastRun: null,
        closed: {},
        linkOpenAt: {},
        refine: null,
        setRefine: (patch) => set((s) => ({ refine: compactRefine({ values: {}, places: [], ...s.refine, ...patch }) })),
        toggleSaved: (listingId, item) =>
          set((s) => {
            const saved = { ...s.saved };
            const items = { ...s.items };
            if (saved[listingId]) delete saved[listingId];
            else {
              saved[listingId] = new Date().toISOString();
              if (item !== undefined) items[listingId] = item;
            }
            return { saved, items };
          }),
        setResponse: (listingId, stage, extra = {}) =>
          set((s) => {
            const prev = s.responses[listingId];
            const marks = [...new Set([...(prev?.marks ?? []), ...(extra.mark ? [extra.mark] : [])])];
            const when = extra.when === undefined ? prev?.when : (extra.when ?? undefined);
            const note = extra.note === undefined ? prev?.note : (extra.note?.slice(0, 300) ?? undefined);
            const ref: ModuleResponseRef = { stage, at: new Date().toISOString(), ...(extra.status ? { status: extra.status } : {}), ...(marks.length ? { marks } : {}), ...(when ? { when } : {}), ...(note ? { note } : {}) };
            return { responses: { ...s.responses, [listingId]: ref }, ...(extra.item !== undefined ? { items: { ...s.items, [listingId]: extra.item } } : {}) };
          }),
        clearResponse: (listingId) => set((s) => ({ responses: Object.fromEntries(Object.entries(s.responses).filter(([k]) => k !== listingId)) })),
        setPersona: (persona) => set({ persona }),
        rememberSearch: (q, where = "find") => {
          const key = where === "saved" ? "recentSavedSearches" : "recentSearches";
          set((s) => {
            const next = remembered(s[key], q, MODULE_RECENT_CAP);
            return next === s[key] ? {} : { [key]: next };
          });
        },
        forgetSearch: (q, where = "find") => {
          const key = where === "saved" ? "recentSavedSearches" : "recentSearches";
          set((s) => ({ [key]: s[key].filter((x) => x !== q) }));
        },
        setLastRun: (run) => set((s) => ({ lastRun: { ...run, results: openOnly(run, s.closed, s.saved), at: new Date().toISOString() } })),
        markClosed: (listingId, reason) =>
          set((s) => {
            const closed = { ...s.closed, [listingId]: { at: new Date().toISOString(), reason } };
            // A saved listing stays, so nothing the person kept disappears.
            if (s.saved[listingId] || !s.lastRun) return { closed };
            return { closed, lastRun: { ...s.lastRun, results: s.lastRun.results.filter((r) => r.id !== listingId) } };
          }),
        markLinkOpen: (ids) => set((s) => ({ linkOpenAt: { ...s.linkOpenAt, ...Object.fromEntries(ids.map((x) => [x, new Date().toISOString()])) } })),
      }),
      // One document per module and tenant, so no module ever reads another's saves or responses; synced to the
      // account like Jobs' stores (remoteStorage.ts: local-first, throttled, batched). Jobs keeps its own stores.
      {
        name,
        version: 1,
        storage: createRemoteStorage<Persisted>(),
        skipHydration: true,
        partialize: (s) => persisted(s.saved, s.responses, s.recentSearches, s.recentSavedSearches, s.items, s.persona, s.lastRun, s.closed, s.linkOpenAt, s.refine),
        merge: (p, current) => ({ ...current, ...(p as Partial<Persisted>) }),
      },
    ),
  );
  if (typeof window !== "undefined") {
    claimDeviceCopy(name);
    void store.persist.rehydrate();
    // Stale-while-revalidate: a newer server copy (another device) is read in place.
    onRemoteChange((changed) => {
      if (changed === name) void store.persist.rehydrate();
    });
  }
  return store;
}

/**
 * Before module stores synced, each kept one device copy under its bare name. A signed-in browser's copy now lives
 * under the account's key; the old one moves there once (only if the account has none here yet) and is removed.
 */
function claimDeviceCopy(name: string) {
  try {
    const key = storageKeyFor(name, getClientMode());
    if (key === name) return;
    const old = localStorage.getItem(name);
    if (old === null) return;
    if (localStorage.getItem(key) === null) localStorage.setItem(key, old);
    localStorage.removeItem(name);
  } catch {
    /* storage blocked */
  }
}

const stores = new Map<ModuleId, UseBoundStore<StoreApi<ModuleState>>>();

/** The module-scoped store for a module (one per module, made on first use with that call's options). Jobs uses store/jobs.ts instead; only its public Find (/find), which keeps nothing past the tab, has one here. */
export function moduleStore(id: ModuleId, opts: ModuleStoreOptions = {}) {
  let s = stores.get(id);
  if (!s) stores.set(id, (s = make(id, opts)));
  return s;
}

/** The persisted document name for a module's store (listed in server/state.ts STATE_STORES). */
export const moduleStoreName = (id: ModuleId) => `wj.m.${id}` as const;
