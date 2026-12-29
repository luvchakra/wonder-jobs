import { addPlainShare, addShare, mySharing, readShareLog, type MySharing } from "@/domain/skills/sharing";
import { stateStore } from "../state";
import { parts } from "./across";

const STORE = "wj.courseshares" as const;
const read = async (tenantId: string) => readShareLog((await stateStore.get(tenantId, STORE))?.state);

/** Notes, in this member's own log, a link they made ("sent") or one from someone else that they opened ("got"); `code` only when the link has one. Nothing is written about anyone else. */
export async function recordShare(tenantId: string, way: "sent" | "got", code: string | undefined, item: string, now = new Date()): Promise<void> {
  const log = await read(tenantId);
  const entry = { item, at: now.toISOString() };
  const next = code ? addShare(log, way, { code, ...entry }) : addPlainShare(log, way, entry);
  if (next !== log) await stateStore.put(tenantId, STORE, next);
}

const KEEP_MS = 60_000;
let kept: { at: number; openers: Map<string, string[]> } | null = null;
export const forgetOpenersForTests = () => {
  kept = null;
};
/** Who opened each link, by its code. Stays in this file: `mySharing` turns it into counts. */
async function openersByCode(): Promise<Map<string, string[]>> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.openers;
  const openers = new Map<string, string[]>();
  for (const [tenant, doc] of await parts(STORE, { got: ["got"] })) for (const g of readShareLog(doc).got) openers.set(g.code, [...(openers.get(g.code) ?? []), tenant]);
  kept = { at: Date.now(), openers };
  return openers;
}

/** What others sent this member, and what they sent with how many people opened it: counts, never who. */
export async function sharingFor(tenantId: string): Promise<MySharing> {
  const log = await read(tenantId);
  return mySharing(log, log.sent.length ? await openersByCode() : new Map());
}
