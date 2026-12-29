import { getSupabaseAdmin } from "./supabase";

/**
 * Whether an account is one of ours, left out of every number (the rule is migration 0075). The list is the same for
 * everyone and rarely changes, so it is read at most once an hour. A failed read answers no and is tried again next time.
 */
let kept: { at: number; ids: Set<string> } | null = null;
const KEEP_MS = 60 * 60_000;

export async function isOwnAccount(tenantId: string, now = Date.now()): Promise<boolean> {
  if (!kept || now - kept.at > KEEP_MS) {
    const sb = getSupabaseAdmin();
    if (!sb) return false;
    const { data, error } = await sb.rpc("left_out_accounts");
    if (error) return false;
    kept = { at: now, ids: new Set((data ?? []) as string[]) };
  }
  return kept.ids.has(tenantId);
}
