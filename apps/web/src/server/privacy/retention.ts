import { CONTACT_MESSAGE_RETENTION_DAYS } from "@/content/privacy";
import { getSupabaseAdmin } from "../supabase";
import { purgeFormerSuspensions } from "../suspensions";
import { purgeVisitorSearches } from "../visitorFind";

/**
 * Storage limitation (GDPR Art. 5(1)(e), DPDP s.8(7)): deletes what has outlived the retention period
 * published in `content/privacy.ts`. Run daily by the cron. Billing records are deliberately not here —
 * they are kept for the statutory period, and the ledger refuses deletes anyway.
 */
export async function purgeExpired(now = new Date()): Promise<{ contactMessages: number }> {
  await purgeFormerSuspensions();
  await purgeVisitorSearches(now);
  const sb = getSupabaseAdmin();
  if (!sb) return { contactMessages: 0 };
  const cutoff = new Date(now.getTime() - CONTACT_MESSAGE_RETENTION_DAYS * 86_400_000).toISOString();
  const { data, error } = await sb.from("contact_messages").delete().lt("created_at", cutoff).select("id");
  if (error) throw new Error(error.message);
  // The portal drops a ticket's words itself after 12 months, so only our own note of it is left to go.
  const tickets = await sb.from("customer_tickets").delete().lt("created_at", cutoff).neq("state", "forget");
  if (tickets.error) throw new Error(tickets.error.message);
  return { contactMessages: data?.length ?? 0 };
}
