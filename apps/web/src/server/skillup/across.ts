import { stateStore, type AnyStoreName } from "../state";
import { getSupabaseAdmin } from "../supabase";

const PAGE = 1000;
export type Doc = Record<string, unknown>;

/** For each member with this document, only the parts named (a path inside it, by the name it gets here). Reads across members: callers let only counts out. */
export async function parts(store: AnyStoreName, want: Record<string, string[]>): Promise<Map<string, Doc>> {
  const out = new Map<string, Doc>();
  const sb = getSupabaseAdmin();
  if (!sb) {
    for (const t of await stateStore.listTenants(store, Number.MAX_SAFE_INTEGER)) {
      const state = (await stateStore.get(t, store))?.state;
      out.set(t, Object.fromEntries(Object.entries(want).map(([k, path]) => [k, path.reduce<unknown>((v, p) => (v as Doc | undefined)?.[p], state)])));
    }
    return out;
  }
  const columns = ["tenant_id", ...Object.entries(want).map(([k, path]) => `${k}:state->${path.join("->")}`)].join(", ");
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from("app_state").select(columns).eq("store", store).order("tenant_id").range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not read ${store}: ${error.message}`);
    const rows = (data ?? []) as unknown as ({ tenant_id: string } & Doc)[];
    for (const { tenant_id, ...rest } of rows) out.set(tenant_id, rest);
    if (rows.length < PAGE) return out;
  }
}
