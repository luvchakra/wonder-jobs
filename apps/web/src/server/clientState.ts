import { mergeState } from "@/domain/state/merge";
import { stateStore, type StateStoreName } from "./state";

/**
 * Every client Zustand store persists as `{ state: <actual store data>, version: <schema version> }`
 * (the `zustand/middleware` `persist` wrapper) inside the JSON document `stateStore` holds per tenant.
 * Server code that needs to read or write the same data (calendar feed, push notifications, resume
 * import, the scheduled-run cron) goes through these two helpers instead of re-deriving the shape.
 */

export async function readClientState<T>(tenantId: string, store: StateStoreName): Promise<T | undefined> {
  const doc = await stateStore.get(tenantId, store);
  if (!doc) return undefined;
  const wrapped = doc.state as { state?: T } | undefined;
  return wrapped?.state;
}

/** A store's data with the persist schema version it was written at (0 when it has none). */
export async function readClientStateVersioned<T>(tenantId: string, store: StateStoreName): Promise<{ state: T; version: number } | undefined> {
  const doc = await stateStore.get(tenantId, store);
  const wrapped = doc?.state as { state?: T; version?: number } | undefined;
  return wrapped?.state ? { state: wrapped.state, version: wrapped.version ?? 0 } : undefined;
}

/** How often a write meets a newer copy, folds it in and tries again before it's given up. */
const WRITE_ROUNDS = 5;

/**
 * Writes a store's data with the given persist schema version (the same constant the client's
 * `persist(..., { version })` call for that store uses — check the store file, it's not derivable).
 * Also usable server-side with a *partial* merge: pass `merge: true` to apply `patch` to the current state
 * instead of replacing it (the cron and resume-import routes use this so they never clobber fields another part
 * of the app owns). `base` is the state the patch was made from: whatever the person's own devices saved since
 * is kept, inside the same field too (domain/state/merge.ts). Left out, it's what's stored now.
 */
export async function writeClientState<T extends object>(tenantId: string, store: StateStoreName, persistVersion: number, patch: Partial<T>, opts: { merge?: boolean; base?: Partial<T> } = {}): Promise<T> {
  if (!opts.merge) {
    await stateStore.put(tenantId, store, { state: patch, version: persistVersion });
    return patch as T;
  }
  let base: Partial<T> | undefined = opts.base;
  for (let round = 0; round < WRITE_ROUNDS; round++) {
    const doc = await stateStore.get(tenantId, store);
    const now = (doc?.state as { state?: Partial<T> } | undefined)?.state;
    base ??= now ?? {};
    const mine = { ...base, ...patch };
    const next = (now ? mergeState(store, base, mine, now) : mine) as T;
    const { conflicts } = await stateStore.putChecked(tenantId, { [store]: { state: next, version: persistVersion } }, { [store]: doc?.version ?? 0 });
    if (!conflicts[store]) return next;
  }
  throw new Error(`Could not save ${store}: it kept changing`);
}
