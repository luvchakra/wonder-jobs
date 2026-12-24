"use client";
import type { PersistStorage, StorageValue } from "zustand/middleware";
import { getClientMode, storageKeyFor, syncsToServer } from "@/lib/mode";
import { noticeRequired } from "@/lib/privacyNotice";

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
 *   Unsynced stores are remembered so they survive reloads and win over the
 *   server copy on the next revalidation.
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
/** Server copies fetched this page load (already applied locally). */
const serverDocs = new Map<string, string>();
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
      /* quota / blocked */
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
  // Unsynced local edits (e.g. written while offline) win and go up first.
  for (const name of dirty) if (readLocal(localKey(name)) !== null) toPush.add(name);
  for (const [name, doc] of Object.entries(docs)) {
    // Local edits win; they go up below. That includes edits made on this page while the GET was in flight,
    // whose dirty mark may already be cleared by their own push — the GET's copy predates them.
    if (dirty.has(name) || touched.has(name) || pendingSerialize.has(name)) continue;
    const value = JSON.stringify(doc.state);
    serverDocs.set(name, value);
    if (readLocal(localKey(name)) !== value) {
      writeLocal(localKey(name), value);
      serialized.set(name, value);
      latest.delete(name);
      remoteChangeListeners.forEach((l) => l(name));
    }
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

async function pushNow(keepalive: boolean) {
  pushDueBy = null;
  const names = [...pendingPush];
  pendingPush = new Set();
  if (!names.length || typeof fetch === "undefined" || !syncsToServer()) return;
  const docs: Record<string, unknown> = {};
  // What this request carries, per store: only that much is on the server once it lands.
  const sent = new Map<string, string>();
  for (const n of names) {
    const s = serialized.get(n) ?? readLocal(localKey(n));
    const v = parse(s);
    if (v && s) {
      docs[n] = v;
      sent.set(n, s);
    }
  }
  if (!Object.keys(docs).length) return;
  setSync("syncing");
  // A page that's going away can only send a small body (browsers refuse keepalive requests over 64 KB):
  // the small stores go with keepalive, the rest as a plain request that may not finish. Whatever doesn't
  // land keeps its dirty mark, so the next page load pushes it and it wins over the server's older copy.
  const batches = keepalive ? keepaliveBatches(docs, sent) : [{ docs, keepalive: false }];
  const results = await Promise.all(batches.map((b) => putDocs(b.docs, b.keepalive, sent)));
  setSync(results.every(Boolean) ? "synced" : "local");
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

async function putDocs(docs: Record<string, unknown>, keepalive: boolean, sent: Map<string, string>): Promise<boolean> {
  try {
    const res = await fetch("/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ docs }), keepalive });
    if (noticeRequired(res) || !res.ok) return false;
    // A store that changed again while this request was in flight is still unsynced: its newer copy hasn't
    // been sent, so it keeps its dirty mark (and still wins over the server's copy after a reload).
    clearDirty(Object.keys(docs).filter((n) => (serialized.get(n) ?? readLocal(localKey(n))) === sent.get(n) && !pendingSerialize.has(n)));
    return true;
  } catch {
    return false;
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

/** Storage adapter for one persisted store (object-level; serialization is deferred). */
export function createRemoteStorage<S>(): PersistStorage<S> {
  return {
    getItem(name) {
      bindFlushListeners();
      known.add(name);
      const fromServer = serverDocs.get(name);
      if (fromServer !== undefined) return parse(fromServer) as StorageValue<S> | null;
      const localValue = readLocal(localKey(name));
      if (localValue !== null) {
        serialized.set(name, localValue);
        void revalidate();
        return parse(localValue) as StorageValue<S> | null;
      }
      if (!syncsToServer()) return null;
      // Nothing local yet: this device has never seen the tenant. One batched request.
      return loadAll().then((docs) => {
        revalidated = true;
        const doc = docs?.[name];
        if (!doc) return null;
        const value = JSON.stringify(doc.state);
        serverDocs.set(name, value);
        writeLocal(localKey(name), value);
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
      serverDocs.delete(name);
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
  serverDocs.clear();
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
