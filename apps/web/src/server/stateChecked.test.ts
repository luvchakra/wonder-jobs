import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { tenant_id: string; store: string; state: unknown; version: number; updated_at: string };
let rows: Row[] | null = null;
/** Just enough of the Supabase client for app_state: filters pick rows, an insert of a row already there is refused. */
function from() {
  let patch: Partial<Row> | null = null;
  const filters: [keyof Row, unknown][] = [];
  const hit = () => rows!.filter((r) => filters.every(([k, v]) => r[k] === v));
  const q = {
    select: () => q,
    update: (p: Partial<Row>) => ((patch = p), q),
    eq: (k: keyof Row, v: unknown) => (filters.push([k, v]), q),
    maybeSingle: async () => ({ data: hit()[0] ?? null, error: null }),
    insert: async (r: Row) => (rows!.some((x) => x.tenant_id === r.tenant_id && x.store === r.store) ? { error: { code: "23505", message: "duplicate" } } : (rows!.push(r), { error: null })),
    then: (done: (r: unknown) => unknown) => {
      const found = hit();
      if (patch) found.forEach((r) => Object.assign(r, patch));
      return Promise.resolve(done({ data: found.map((r) => ({ version: r.version })), error: null }));
    },
  };
  return q;
}
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => (rows ? { from } : null), touchTenant: async () => undefined }));
vi.mock("@/server/auth", () => ({ requireSession: async () => ({ tenantId: "me" }) }));
vi.mock("@/server/privacy/records", () => ({ isErased: async () => false }));

const wrap = (state: object) => ({ state, version: 1 });

describe.each(["memory", "supabase"])("saving over a document only when it hasn't changed (%s)", (kind) => {
  beforeEach(() => {
    vi.resetModules();
    delete (globalThis as { __wjStateStore?: unknown }).__wjStateStore;
    rows = kind === "supabase" ? [{ tenant_id: "other", store: "wj.ui", state: wrap({ theirs: true }), version: 1, updated_at: "" }] : null;
  });
  const load = async () => {
    const { stateStore } = await import("./state");
    if (kind === "memory") await stateStore.put("other", "wj.ui", wrap({ theirs: true }));
    return stateStore;
  };

  it("creates, saves from the version in force, and hands back a newer one untouched", async () => {
    const s = await load();
    expect((await s.putChecked("me", { "wj.ui": wrap({ a: 1 }) }, { "wj.ui": 0 })).saved["wj.ui"]?.version).toBe(1);
    expect((await s.putChecked("me", { "wj.ui": wrap({ a: 2 }) }, { "wj.ui": 1 })).saved["wj.ui"]?.version).toBe(2);
    const late = await s.putChecked("me", { "wj.ui": wrap({ b: 1 }) }, { "wj.ui": 1 });
    expect(late.saved).toEqual({});
    expect(late.conflicts["wj.ui"]).toMatchObject({ state: wrap({ a: 2 }), version: 2 });
    expect((await s.putChecked("me", { "wj.ui": wrap({ b: 1 }) }, { "wj.ui": -1 })).conflicts["wj.ui"]?.version).toBe(2);
    expect((await s.get("me", "wj.ui"))?.state).toEqual(wrap({ a: 2 }));
    // Another account's document of the same name and version is never touched.
    expect(await s.get("other", "wj.ui")).toMatchObject({ state: wrap({ theirs: true }), version: 1 });
  });

  it("the route merges nothing itself: it says what clashed; without versions it saves as before", async () => {
    const s = await load();
    await s.putChecked("me", { "wj.ui": wrap({ a: 1 }) }, {});
    const { PUT } = await import("@/app/api/state/route");
    const put = async (body: object) => (await PUT(new Request("http://x/api/state", { method: "PUT", body: JSON.stringify(body) }))).json();
    expect(await put({ docs: { "wj.ui": wrap({ b: 1 }) }, versions: { "wj.ui": 9 } })).toMatchObject({ saved: {}, conflicts: { "wj.ui": { version: 1 } } });
    expect(await put({ docs: { "wj.ui": wrap({ b: 1 }) }, versions: { "wj.ui": "1" } })).toMatchObject({ conflicts: { "wj.ui": { version: 1 } } });
    expect(await put({ docs: { "wj.ui": wrap({ b: 1 }) }, versions: { "wj.ui": 1 } })).toMatchObject({ saved: { "wj.ui": { version: 2 } } });
  });

  it("the server's own write keeps what the person changed since it read the document", async () => {
    const s = await load();
    const { writeClientState } = await import("./clientState");
    const read = { dna: { name: "Sam" }, reminded: ["1"] };
    await s.putChecked("me", { "wj.career": wrap({ dna: { name: "Sam Rao" }, reminded: ["1", "2"] }) }, {});
    await writeClientState<Record<string, unknown>>("me", "wj.career", 1, { reminded: ["1", "3"] }, { merge: true, base: read });
    expect((await s.get("me", "wj.career"))?.state).toEqual(wrap({ dna: { name: "Sam Rao" }, reminded: ["1", "3", "2"] }));
  });
});
