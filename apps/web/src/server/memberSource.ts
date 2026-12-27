/**
 * Where each new member came from (WORKS-99): one row per account, written once, only for an account made in the last
 * 24 hours (migration 0074 checks both in the database). The WonderApps portal reads totals of it, never a row
 * (`wonderapps_dashboard.new_members_by_source`). A failure is recorded and swallowed: it never reaches a sign-up.
 */
import { readSource } from "@/domain/growth/source";
import { COURSES } from "./skillup/courses";
import { table } from "./db/table";
import { routeFailed } from "./platform/crash";
import { getSupabaseAdmin } from "./supabase";

type Row = { tenant_id: string; source: string; medium: string; campaign: string; landing: string; created_at: string };
const rows = () => table<Row>("member_sources");

const noted = new Set<string>();
/** Our own team isn't counted as new members: an admin's account is noted the first time each server sees it at work. */
export async function noteStaff(tenantId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb || noted.has(tenantId)) return;
  noted.add(tenantId);
  try {
    const { error } = await sb.from("staff_accounts").upsert({ tenant_id: tenantId }, { onConflict: "tenant_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  } catch (e) {
    routeFailed("staff account not noted", e);
  }
}

/** `who`: the signed-in account, or the address a sign-up email just went to (the account exists, unconfirmed). */
export async function saveMemberSource(who: { id: string } | { email: string }, raw: unknown): Promise<void> {
  try {
    const from = readSource(raw, (slug) => COURSES.some((c) => c.slug === slug));
    const sb = getSupabaseAdmin();
    if (!from || !sb) return;
    const { error } = await sb.rpc("save_member_source", {
      p_id: "id" in who ? who.id : null,
      p_email: "email" in who ? who.email.trim().toLowerCase() : null,
      p_source: from.source,
      p_medium: from.medium,
      p_campaign: from.campaign,
      p_landing: from.landing,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    routeFailed("member source not saved", e);
  }
}

export async function exportMemberSource(tenantId: string): Promise<unknown> {
  const row = await rows().one({ tenant_id: tenantId });
  return row ? { source: row.source, medium: row.medium, campaign: row.campaign, landing: row.landing, savedAt: row.created_at } : null;
}
export async function eraseMemberSource(tenantId: string): Promise<void> {
  await rows().remove({ tenant_id: tenantId });
}
