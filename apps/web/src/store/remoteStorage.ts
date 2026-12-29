"use client";
import type { PersistStorage, StorageValue } from "zustand/middleware";
import { getClientMode, onVisitorPage, storageKeyFor, syncsToServer } from "@/lib/mode";
import { noticeRequired } from "@/lib/privacyNotice";
import { mergeDocs, sameJson } from "@/domain/state/merge";

/**
 * Zustand storage that persists each store as a per-tenant document on the
 * server (Supabase when configured) with localStorage as cache and fallback.
 *
 * Built for instant page loads (spec §40):
 * - Local-first reads. When a local copy exists, `getItem` returns it
 *   synchronously so every store hydrates in the same tick — no network on
 *   the critical path. The server is then consulted once, in the background,
 *   in a single batched request; stores whose server copy is newer are
 *   re-hydrated in place (stale-while-revalidate).
 * - First visit on a device (no local copy): one batched GET for all stores.
 * - Writes: serialization is debounced off the interaction, no-op writes are
 *   dropped, and all dirty stores go to the server in one batched PUT.
 *   Unsynced stores are remembered so they survive reloads.
 * - Two devices (WJ-1340): every save says which server version it started
 *   from. The server refuses one whose document has changed since and answers
 *   with what it holds; both sets of changes are merged (domain/state/merge.ts),
 *   shown here and saved again. Nothing is ever saved over unseen changes.
 */
const SERIALIZE_MS = 120;
const PUSH_MS = 900;
/** A store this big (the jobs catalog, the run history) costs real main-thread time to serialize, and
 *  its saves are batched: changes made in quick succession — a search's progress, a link check — go as one. */
const LARGE_DOC = 100_000;
const SERIALIZE_LARGE_MS = 1500;
const PUSH_LARGE_MS = 3000;
const isLarge = (name: string) => (serialized.get(name)?.length ?? 0) > LARGE_DOC;
/** However often a store changes, its changes reach the server within this long. */
const PUSH_MAX_WAIT_MS = 10_000;
let pushDueBy: number | null = null;
const DIRTY_KEY = "wj.sync.dirty";

type Doc = { state: unknown; version: number; updatedAt: string };

const memoryFallback = new Map<string, string>();
/** Latest in-memory value per store (object form), pending serialization. */
const latest = new Map<string, StorageValue<unknown>>();
/** Last serialized value per store — used to drop no-op writes. */
const serialized = new Map<string, string>();
/**
 * The account's copy each store's local one started from: what a merge compares both sides with. `version` is -1 when it
 * isn't known (the server then answers with its copy); `value` is null when there's nothing to compare with; `defaults`
 * marks a store that started empty because the account couldn't be read.
 */
type Base = { version: number; value: string | null; defaults?: true };
const bases = new Map<string, Base>();
/**
 * Saves sent from this page that got no answer. One may have landed all the same: when the account's newer copy turns out
 * to be one of these, it's this page's own, so it's what later changes started from and not another device's.
 */
const unanswered = new Map<string, string[]>();
const UNANSWERED_MAX = 3;
/** Keys a merge took out of a store's state: handed over as undefined, since rehydrating keeps what isn't mentioned. */
const removedKeys = new Map<string, string[]>();
/** The save under way: the next waits for it, so it starts from the version that one makes. */
let pushing: Promise<void> | null = null;
let serializeTimer: ReturnType<typeof setTimeout> | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSerialize = new Set<string>();
let pendingPush = new Set<string>();
let listenersBound = false;
let loadAllPromise: Promise<Record<string, Doc> | null> | null = null;
let revalidated = false;
/** Store names that hydrated through this adapter this page load. */
const known = new Set<string>();
/** Stores changed on this page. The revalidation GET was issued at page start, so its copy of these is older. */
const touched = new Set<string>();
/**
 * The server won't hand over the account's documents until its privacy notice is accepted. Until then a store with no
 * local copy stays unread, and nothing is written for it: an empty copy saved now would later replace the account's own.
 * Accepting reloads the page.
 */
let awaitingNotice = false;

function local() {
  try {
    // A visitor's searches last as long as the tab: the next person at a shared computer finds nothing, and joining takes nothing along.
    if (onVisitorPage()) return sessionStorage;
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* blocked */
  }
  return null;
}
function readLocal(name: string) {
  // Kept in memory only when the browser refused the write, so it's newer than anything stored.
  const inMemory = memoryFallback.get(name);
  if (inMemory !== undefined) return inMemory;
  const ls = local();
  if (ls) {
    try {
      return ls.getItem(name);
    } catch {
      /* ignore */
    }
  }
  return null;
}
function writeLocal(name: string, value: string) {
  const ls = local();
  if (ls) {
    try {
      ls.setItem(name, value);
      memoryFallback.delete(name);
      return;
    } catch {
      // Room first: the copy kept only for merging goes before the store itself does.
      try {
        ls.removeItem(baseKey(name));
        ls.setItem(name, value);
        memoryFallback.delete(name);
        return;
      } catch {
        /* quota / blocked */
      }
      // The older copy still stored would come back on the next load, as this device's unsent change, and replace the
      // account's newer one (a finished search's jobs with the empty list before it). The server's copy is read instead.
      if (syncsToServer()) {
        try {
          ls.removeItem(name);
        } catch {
          /* blocked */
        }
      }
    }
  }
  memoryFallback.set(name, value);
}

/** Local keys are namespaced per signed-in user so a shared device never mixes accounts. */
function localKey(name: string) {
  return storageKeyFor(name, getClientMode());
}

/** Kept beside each store: "5" when the local copy is the account's version 5, or "5" and that version's text when it has unsent changes. */
const baseKey = (key: string) => `${key}:base`;
const DEFAULTS_MARK = "defaults";

function readBase(name: string, localValue: string, dirty: boolean): Base {
  let raw: string | null = null;
  try {
    raw = local()?.getItem(baseKey(localKey(name))) ?? null;
  } catch {
    /* blocked */
  }
  if (raw === DEFAULTS_MARK) return { version: -1, value: null, defaults: true };
  const cut = raw?.indexOf("\n") ?? -1;
  if (raw && cut > 0) return { version: Number(raw.slice(0, cut)), value: raw.slice(cut + 1) };
  // Unsent changes and nothing saying what they were made to.
  if (dirty) return { version: -1, value: null };
  return { version: raw ? Number(raw) : -1, value: localValue };
}

/** `clean`: the local copy is the account's, so its text needn't be kept twice. */
function writeBase(name: string, base: Base | undefined, clean: boolean) {
  const key = baseKey(localKey(name));
  const text = !base ? null : base.defaults ? DEFAULTS_MARK : clean ? String(base.version) : base.value === null ? null : `${base.version}\n${base.value}`;
  try {
    const ls = local();
    if (!ls || ls.getItem(key) === text) return;
    if (text === null) ls.removeItem(key);
    else ls.setItem(key, text);
  } catch {
    try {
      local()?.removeItem(key);
    } catch {
      /* blocked */
    }
  }
}

function readDirty(): Set<string> {
  try {
    const raw = readLocal(localKey(DIRTY_KEY));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}
function writeDirty(set: Set<string>) {
  writeLocal(localKey(DIRTY_KEY), JSON.stringify([...set]));
}
function markDirty(names: Iterable<string>) {
  const d = readDirty();
  for (const n of names) d.add(n);
  writeDirty(d);
}
function clearDirty(names: Iterable<string>) {
  const d = readDirty();
  for (const n of names) d.delete(n);
  writeDirty(d);
}

export type SyncState = "idle" | "syncing" | "synced" | "local";
const listeners = new Set<(s: SyncState) => void>();
let current: SyncState = "idle";
function setSync(s: SyncState) {
  if (s === current) return;
  current = s;
  listeners.forEach((l) => l(s));
}
export const syncStatus = {
  get: () => current,
  subscribe: (l: (s: SyncState) => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** Stores whose server copy changed after hydration; the hydrator re-reads them. */
const remoteChangeListeners = new Set<(name: string) => void>();
export function onRemoteChange(l: (name: string) => void) {
  remoteChangeListeners.add(l);
  return () => {
    remoteChangeListeners.delete(l);
  };
}

function parse(value: string | null): StorageValue<unknown> | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as StorageValue<unknown>;
  } catch {
    return null;
  }
}

/** One GET for every store document of this tenant. Shared by all callers of a page load. */
function loadAll(): Promise<Record<string, Doc> | null> {
  if (loadAllPromise) return loadAllPromise;
  loadAllPromise = (async () => {
    if (typeof fetch === "undefined" || !syncsToServer()) return null;
    try {
      // The app layout starts this request before any JS is parsed (see app/app/layout.tsx).
      const w = typeof window === "undefined" ? undefined : (window as unknown as { __wjState?: Promise<Response | undefined> });
      const early = w?.__wjState;
      if (w) w.__wjState = undefined;
      const res = (await early) ?? (await fetch("/api/state", { cache: "no-store" }));
      if (noticeRequired(res)) {
        awaitingNotice = true;
        setSync("local");
        return new Promise<null>(() => {});
      }
      if (!res.ok) {
        setSync("local");
        return null;
      }
      const body = (await res.json()) as { docs: Record<string, Doc> };
      setSync("synced");
      return body.docs ?? {};
    } catch {
      setSync("local");
      return null;
    }
  })();
  return loadAllPromise;
}

/**
 * Background reconciliation, once per page load: dirty stores are pushed,
 * stores with a newer server copy are re-hydrated, and local-only stores
 * are migrated up. Never blocks rendering.
 */
async function revalidate() {
  if (revalidated) return;
  revalidated = true;
  const docs = await loadAll();
  if (!docs) return;
  const dirty = readDirty();
  const toPush = new Set<string>();
  // Unsynced local edits (e.g. written while offline) go up.
  for (const name of dirty) if (readLocal(localKey(name)) !== null) toPush.add(name);
  for (const [name, doc] of Object.entries(docs)) {
    if (dirty.has(name) || touched.has(name) || pendingSerialize.has(name)) {
      // Edited here, on this page or before it. The GET may predate a save this page has since made: only a version
      // newer than the one the edits started from has something to merge in.
      const localValue = readLocal(localKey(name));
      const base = bases.get(name) ?? (localValue === null ? undefined : readBase(name, localValue, dirty.has(name)));
      if (base) bases.set(name, base);
      if (doc.version > (base?.version ?? -1) && !takeIn(name, doc)) toPush.delete(name);
      else if (readDirty().has(name)) toPush.add(name);
      continue;
    }
    const value = JSON.stringify(doc.state);
    bases.set(name, { version: doc.version, value });
    if (readLocal(localKey(name)) !== value) show(name, value);
    writeBase(name, bases.get(name), true);
  }
  // Local copies the server has never seen (first sync after an offline period / migration).
  for (const name of known) {
    if (!(name in docs) && !toPush.has(name) && readLocal(localKey(name)) !== null) toPush.add(name);
  }
  if (toPush.size) {
    for (const n of toPush) pendingPush.add(n);
    schedulePush();
  }
}

/**
 * Refresh (This week, Insights): reconcile with the server again now — newer server copies are re-read in place, as
 * on page load. Edits made on this page still win. Resolves once done; false when the server couldn't be read.
 */
/**
 * The account's server copy of one store document (its saved state), or `undefined` when the server can't be reached or
 * this browser doesn't sync. Shares the page load's one GET.
 */
export async function serverState(name: string): Promise<unknown | null | undefined> {
  const docs = await loadAll();
  if (!docs) return undefined;
  return docs[name]?.state ?? null;
}

export async function refreshFromServer(): Promise<boolean> {
  if (!syncsToServer()) return true;
  // Read the server afresh (not the copy fetched on page load), then reconcile as on load.
  loadAllPromise = null;
  revalidated = false;
  await revalidate();
  return (await loadAll()) !== null;
}

/** Puts a newer copy in place of the local one and has the store re-read it. */
function show(name: string, value: string) {
  const had = parse(serialized.get(name) ?? readLocal(localKey(name)));
  const has = parse(value);
  removedKeys.set(name, Object.keys((had?.state as object | null) ?? {}).filter((k) => !(k in ((has?.state as object | null) ?? {}))));
  writeLocal(localKey(name), value);
  serialized.set(name, value);
  latest.delete(name);
  remoteChangeListeners.forEach((l) => l(name));
}

/**
 * The account holds changes this device hadn't seen (another device's, or the server's own): merged with the ones made
 * here. True when the result still has to be saved.
 */
function takeIn(name: string, doc: Doc): boolean {
  serializePending(); // what was changed a moment ago is part of "here"
  const own = unanswered.get(name)?.find((s) => sameJson(parse(s), doc.state));
  unanswered.delete(name);
  const base = own ? { version: doc.version, value: own } : bases.get(name);
  const mineText = serialized.get(name) ?? readLocal(localKey(name));
  const mine = parse(mineText);
  const theirs = JSON.stringify(doc.state);
  bases.set(name, { version: doc.version, value: theirs });
  const merged = mine ? mergeDocs(name, parse(base?.value ?? null), mine, doc.state, base?.defaults ? "defaults" : "mine") : doc.state;
  const unsent = !sameJson(merged, doc.state);
  writeBase(name, bases.get(name), !unsent);
  if (!sameJson(merged, mine)) show(name, JSON.stringify(merged));
  if (unsent) markDirty([name]);
  else clearDirty([name]);
  return unsent;
}

function serializePending() {
  if (serializeTimer) clearTimeout(serializeTimer);
  serializeTimer = null;
  const names = pendingSerialize;
  pendingSerialize = new Set();
  const changed: string[] = [];
  for (const name of names) {
    const v = latest.get(name);
    if (!v) continue;
    const s = JSON.stringify(v);
    if (serialized.get(name) === s) continue; // no-op write
    serialized.set(name, s);
    if (syncsToServer()) writeBase(name, bases.get(name), false);
    writeLocal(localKey(name), s);
    touched.add(name);
    changed.push(name);
  }
  if (changed.length && !syncsToServer()) return; // signed out: device only
  if (changed.length) {
    markDirty(changed);
    for (const n of changed) pendingPush.add(n);
    schedulePush();
  }
}

function scheduleSerialize(name: string) {
  pendingSerialize.add(name);
  if (!serializeTimer) serializeTimer = setTimeout(serializePending, isLarge(name) ? SERIALIZE_LARGE_MS : SERIALIZE_MS);
}

function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  const now = Date.now();
  pushDueBy ??= now + PUSH_MAX_WAIT_MS;
  pushTimer = setTimeout(
    () => {
      pushTimer = null;
      void pushNow(false);
    },
    Math.max(0, Math.min([...pendingPush].some(isLarge) ? PUSH_LARGE_MS : PUSH_MS, pushDueBy - now)),
  );
}

/** Later saves wait for the one under way, so one that never answers is given up. */
const PUSH_TIMEOUT_MS = 30_000;
/** How many times a save meets newer changes, merges and tries again before leaving it for the next save. */
const MERGE_ROUNDS = 4;

async function pushNow(keepalive: boolean): Promise<void> {
  while (pushing) await pushing;
  const run = (async () => {
    for (let round = 0; round < MERGE_ROUNDS; round++) if (!(await pushOnce(keepalive))) return;
    setSync("local");
    schedulePush();
  })();
  pushing = run;
  try {
    await run;
  } finally {
    if (pushing === run) pushing = null;
  }
}

/** Sends what's pending. True when newer changes were merged in and the result needs sending. */
async function pushOnce(keepalive: boolean): Promise<boolean> {
  pushDueBy = null;
  const names = [...pendingPush];
  pendingPush = new Set();
  if (!names.length || typeof fetch === "undefined" || !syncsToServer()) return false;
  const docs: Record<string, unknown> = {};
  // What this request carries, per store: only that much is on the server once it lands.
  const sent = new Map<string, string>();
  for (const n of names) {
    const s = serialized.get(n) ?? readLocal(localKey(n));
    const base = bases.get(n);
    // Already there (a save that was under way when this was asked for).
    if (base && base.version > 0 && base.value === s) {
      clearDirty([n]);
      continue;
    }
    const v = parse(s);
    if (v && s) {
      docs[n] = v;
      sent.set(n, s);
    }
  }
  if (!Object.keys(docs).length) return false;
  setSync("syncing");
  // A page that's going away can only send a small body (browsers refuse keepalive requests over 64 KB):
  // the small stores go with keepalive, the rest as a plain request that may not finish. Whatever doesn't
  // land keeps its dirty mark, so the next page load pushes it and it wins over the server's older copy.
  const batches = keepalive ? keepaliveBatches(docs, sent) : [{ docs, keepalive: false }];
  const results = await Promise.all(batches.map((b) => putDocs(b.docs, b.keepalive, sent)));
  setSync(results.includes("failed") ? "local" : "synced");
  return results.includes("merged");
}

const KEEPALIVE_MAX_BYTES = 60_000;

function keepaliveBatches(docs: Record<string, unknown>, sent: Map<string, string>) {
  const small: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  let bytes = 0;
  for (const n of Object.keys(docs).sort((a, b) => sent.get(a)!.length - sent.get(b)!.length)) {
    const size = sent.get(n)!.length;
    if (bytes + size <= KEEPALIVE_MAX_BYTES) {
      small[n] = docs[n];
      bytes += size;
    } else rest[n] = docs[n];
  }
  return [
    { docs: small, keepalive: true },
    { docs: rest, keepalive: false },
  ].filter((b) => Object.keys(b.docs).length);
}

async function putDocs(docs: Record<string, unknown>, keepalive: boolean, sent: Map<string, string>): Promise<"saved" | "merged" | "failed"> {
  try {
    const versions = Object.fromEntries(Object.keys(docs).map((n) => [n, bases.get(n)?.version ?? -1]));
    const res = await fetch("/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ docs, versions }), keepalive, signal: AbortSignal.timeout(PUSH_TIMEOUT_MS) });
    if (noticeRequired(res) || !res.ok) return "failed";
    const { saved = {}, conflicts = {} } = (await res.json()) as { saved?: Record<string, { version: number }>; conflicts?: Record<string, Doc> };
    let merged = false;
    for (const n of Object.keys(docs)) {
      if (conflicts[n]) {
        if (!takeIn(n, conflicts[n])) continue;
        pendingPush.add(n);
        merged = true;
        continue;
      }
      if (!saved[n]) continue; // not said to be saved: still unsent
      const value = sent.get(n)!;
      unanswered.delete(n);
      bases.set(n, { version: saved[n].version, value });
      // A store that changed again while this request was in flight is still unsynced: its newer copy hasn't
      // been sent, so it keeps its dirty mark (and is merged, not replaced, after a reload).
      const unsent = (serialized.get(n) ?? readLocal(localKey(n))) !== value || pendingSerialize.has(n);
      const stored = readLocal(localKey(n));
      // Another tab of this browser may have written its own copy since: the note beside it is that tab's.
      if (unsent ? stored === serialized.get(n) : stored === value) writeBase(n, bases.get(n), stored === value);
      if (!unsent) clearDirty([n]);
    }
    return merged ? "merged" : "saved";
  } catch {
    for (const n of Object.keys(docs)) unanswered.set(n, [sent.get(n)!, ...(unanswered.get(n) ?? [])].slice(0, UNANSWERED_MAX));
    return "failed";
  }
}

/**
 * Flush everything pending to the server now. Returns the in-flight request so a caller that needs the
 * write to have actually landed before doing something else (e.g. signing out, which invalidates the
 * session a moment later) can `await` it — `pagehide`/`visibilitychange` fire it with `keepalive` and
 * don't wait, since the page is already going away.
 */
export function flushRemote(keepalive = true) {
  serializePending();
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  return pushNow(keepalive);
}

function bindFlushListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  window.addEventListener("pagehide", () => flushRemote(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushRemote(true);
  });
}

function withRemovedKeys(name: string, value: StorageValue<unknown> | null) {
  const gone = removedKeys.get(name);
  removedKeys.delete(name);
  if (!gone?.length || !value) return value;
  return { ...value, state: { ...Object.fromEntries(gone.map((k) => [k, undefined])), ...(value.state as object) } };
}

/** Storage adapter for one persisted store (object-level; serialization is deferred). */
export function createRemoteStorage<S>(): PersistStorage<S> {
  return {
    getItem(name) {
      bindFlushListeners();
      known.add(name);
      const localValue = readLocal(localKey(name));
      if (localValue !== null) {
        serialized.set(name, localValue);
        // Re-read after a merge, the page's own note of what it started from still holds.
        if (syncsToServer() && !bases.has(name)) bases.set(name, readBase(name, localValue, readDirty().has(name)));
        void revalidate();
        return withRemovedKeys(name, parse(localValue)) as StorageValue<S> | null;
      }
      if (!syncsToServer()) return null;
      // Nothing local yet: this device has never seen the tenant. One batched request.
      return loadAll().then((docs) => {
        revalidated = true;
        const doc = docs?.[name];
        if (!doc) {
          bases.set(name, docs ? { version: 0, value: null } : { version: -1, value: null, defaults: true });
          return null;
        }
        const value = JSON.stringify(doc.state);
        bases.set(name, { version: doc.version, value });
        writeLocal(localKey(name), value);
        writeBase(name, bases.get(name), true);
        serialized.set(name, value);
        return parse(value) as StorageValue<S> | null;
      });
    },
    setItem(name, value) {
      if (awaitingNotice && !serialized.has(name)) return;
      bindFlushListeners();
      latest.set(name, value as StorageValue<unknown>);
      scheduleSerialize(name);
    },
    removeItem(name) {
      const ls = local();
      try {
        ls?.removeItem(localKey(name));
      } catch {
        /* ignore */
      }
      memoryFallback.delete(name);
      latest.delete(name);
      serialized.delete(name);
      bases.delete(name);
      unanswered.delete(name);
      writeBase(name, undefined, true);
      clearDirty([name]);
      if (typeof fetch !== "undefined" && syncsToServer()) void fetch(`/api/state/${encodeURIComponent(name)}`, { method: "DELETE" }).catch(() => {});
    },
  };
}

/** Test hook: stores with unsent changes (serialized or not). */
export function pendingWrites() {
  return [...new Set([...pendingSerialize, ...pendingPush])];
}

/** Test hook: reset module state between tests. */
export function __resetRemoteStorage() {
  latest.clear();
  serialized.clear();
  bases.clear();
  unanswered.clear();
  removedKeys.clear();
  pushing = null;
  memoryFallback.clear();
  pendingSerialize = new Set();
  pendingPush = new Set();
  if (serializeTimer) clearTimeout(serializeTimer);
  if (pushTimer) clearTimeout(pushTimer);
  serializeTimer = null;
  pushTimer = null;
  pushDueBy = null;
  loadAllPromise = null;
  revalidated = false;
  awaitingNotice = false;
  known.clear();
  touched.clear();
  current = "idle";
}
