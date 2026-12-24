import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));

import { CATALOGUE } from "./catalogue";
import { syncCatalogueDefinitions } from "./catalogueSync";
import { hostedGateway } from "./index";
import { adminCall } from "./admin";
import { resetTablesForTests } from "@/server/db/table";

const district = CATALOGUE["district-events.json"]!;
const off = (district.switchedOff as { at: string }).at;
const before = "2026-12-07T23:22:00.039Z";
const after = new Date(Date.parse(off) + 86_400_000).toISOString();

async function add(extra: Record<string, unknown>) {
  const r = await adminCall("/v1/admin/sources", district);
  expect(r.status).toBe(201);
  const id = String(r.body.id);
  await hostedGateway()!.store.change((s) => { Object.assign((s.sources as { id: string }[]).find((x) => x.id === id)!, { enabled: true }, extra); });
  return id;
}
const enabled = (id: string) => hostedGateway()!.store.read((s) => (s.sources as { id: string; enabled: boolean }[]).find((x) => x.id === id)!.enabled);

beforeEach(() => {
  resetTablesForTests();
  delete (globalThis as { __wlGateway?: unknown }).__wlGateway;
  vi.stubEnv("GATEWAY_ADMIN_TOKEN", "a".repeat(40));
  vi.stubEnv("GATEWAY_CURSOR_SECRET", "c".repeat(40));
});
afterEach(() => vi.unstubAllEnvs());

describe("a source its catalogue file switches off", () => {
  it("is paused once, and only once", async () => {
    const id = await add({ lastSuccessAt: before });
    expect(await syncCatalogueDefinitions()).toEqual([{ sourceId: id, fields: ["enabled"] }]);
    expect(await enabled(id)).toBe(false);
    expect(await syncCatalogueDefinitions()).toEqual([]);
  });

  it("stays on when an admin tested and activated it later", async () => {
    const id = await add({ lastSuccessAt: before, lastTest: { at: after, ok: true } });
    expect(await syncCatalogueDefinitions()).toEqual([]);
    expect(await enabled(id)).toBe(true);
  });

  it("is paused when its later test failed", async () => {
    const id = await add({ lastSuccessAt: before, lastTest: { at: after, ok: false } });
    await syncCatalogueDefinitions();
    expect(await enabled(id)).toBe(false);
  });
});
