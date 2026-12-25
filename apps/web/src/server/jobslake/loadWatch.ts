/**
 * Who is waiting to hear that a source's listings have loaded (owner, 2026-12-25: "ask user to wait, tell them alert will
 * be sent once done"). Kept small and apart from the sending (loadAlerts.ts), so a test and the set-up job can add to it.
 */
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { parseEmailList, smtpConfig } from "@/server/notify";
import { stateStore } from "@/server/state";
import { platformEnv } from "./platformKeys";

export interface LoadWatch {
  sourceId: string;
  name: string;
  /** The admin's email: the one who pressed Test, or started the import. */
  by: string;
  at: string;
  /** When they were told that loading failed; they still hear once it works. */
  failedAt?: string;
}

const KEY = "wj.loadalerts" as const;
const MAX_WATCHES = 100;
/** Added to what the admin reads, only when the alert can really be sent. */
export const ALERT_PROMISE = "We'll send an email alert once they're in Find, or if loading fails.";

export async function readWatches(): Promise<LoadWatch[]> {
  return ((await stateStore.get(PLATFORM_TENANT, KEY))?.state as { watches?: LoadWatch[] } | undefined)?.watches ?? [];
}

export const sameWatch = (a: Pick<LoadWatch, "sourceId" | "by">, b: Pick<LoadWatch, "sourceId" | "by">) => a.sourceId === b.sourceId && a.by === b.by;

export async function saveWatches(watches: LoadWatch[]): Promise<void> {
  await stateStore.put(PLATFORM_TENANT, KEY, { watches: watches.slice(-MAX_WATCHES) });
}

/** Remembers this admin; false when no alert could reach them (not an email, or no mailbox set up). */
export async function watchLoading(w: Omit<LoadWatch, "at" | "failedAt">, now = new Date()): Promise<boolean> {
  try {
    const [by] = parseEmailList(w.by);
    if (!by || !smtpConfig(await platformEnv())) return false;
    const next: LoadWatch = { sourceId: w.sourceId, name: w.name, by, at: now.toISOString() };
    await saveWatches([...(await readWatches()).filter((x) => !sameWatch(x, next)), next]);
    return true;
  } catch {
    return false;
  }
}
