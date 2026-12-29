import { describe, expect, it, vi } from "vitest";

/** A page past the last listing is empty; it never fails the source, whose earlier pages have listings (WJ-1766). */
const answer = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => ({}) }));
vi.mock("@/server/dataDb", () => {
  const query: unknown = new Proxy({}, { get: (_t, prop) => (prop === "then" ? (done: (v: unknown) => void) => done(answer.now) : () => query) });
  return { WRITE_FRESH_MS: 0, loadDataDb: async () => {}, dataWritable: () => true, dataFrom: () => query, dataEvery: () => [] };
});

const { GatewayListingsTable } = await import("./store");
const page = { module: "cofounders", query: "", locations: [], limit: 100, offset: 200, sourceIds: ["src_a"] };

describe("a page of gateway listings", () => {
  it("past the last listing is empty", async () => {
    answer.now = { data: null, count: 130, error: { code: "PGRST103", message: "Requested range not satisfiable" } };
    expect(await new GatewayListingsTable().search(page)).toEqual({ rows: [], matched: 130 });
  });
  it("that really failed still says so", async () => {
    answer.now = { data: null, count: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
    await expect(new GatewayListingsTable().search(page)).rejects.toThrow("statement timeout");
  });
});
