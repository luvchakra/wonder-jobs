import { describe, expect, it, vi } from "vitest";
import { gatewayFeed, loadStateOf, sourceIdForGateway, waitingText } from "./loading";
import { gatewayFed } from "./core";
import { THERAPISTS_SOURCES } from "@/server/therapists/sources";
import { SERVICES_SOURCES } from "@/server/services/sources";
import { COFOUNDERS_SOURCES } from "@/server/cofounders/sources";
import { categoryLabel } from "@/domain/jobslake/protocol";
import type { GatewaySourceRow } from "@/server/gateway/admin";
import type { SetupJob } from "@/server/gateway/setupJob";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));

const NAME = "Overture Maps Foundation (CDLA Permissive 2.0)";
const row = (o: Partial<GatewaySourceRow>) => ({ id: "src_1", name: NAME, modules: ["therapists"], enabled: false, lastSuccessAt: null, lastError: null, lastTest: null, ...o }) as GatewaySourceRow;
const feed = gatewayFeed({ id: "thp_overture", builtin: true })!;
const state = (rows: Partial<GatewaySourceRow>[], job: SetupJob | null = null) => loadStateOf(feed, { sources: rows.map(row), catalogue: [{ file: "o.json", name: NAME, modules: ["therapists"] }] as never }, job);
const job = (status: string, finishedAt?: string) => ({ items: [{ id: "catalogue:o.json", run: { kind: "add", file: "o.json" }, status }], ...(finishedAt ? { finishedAt } : {}) }) as unknown as SetupJob;

describe("where a gateway-fed source is with its listings", () => {
  it("every built-in source that reads the gateway is recognised, and no other", () => {
    for (const s of [...THERAPISTS_SOURCES, ...SERVICES_SOURCES, ...COFOUNDERS_SOURCES]) expect(!!gatewayFeed(s), s.id).toBe(gatewayFed(s));
    expect(gatewayFeed({ id: "thp_overture", builtin: false })).toBeUndefined();
  });

  it("asks to wait while listings are on their way", () => {
    expect(state([], job("pending"))).toEqual({ state: "loading" });
    expect(state([{ enabled: true }])).toEqual({ state: "loading" });
    expect(state([{ awaitsDelivery: true }])).toEqual({ state: "loading", scheduled: true });
    expect(waitingText(state([{ awaitsDelivery: true }]))).toMatch(/^Please wait/);
  });

  it("says what to press when nothing brings them in", () => {
    for (const s of [state([]), state([], job("pending", "2026-12-25T00:00:00Z"))]) {
      expect(s).toEqual({ state: "not_started" });
      expect(waitingText(s)).toMatch(/Press Import now/);
    }
    // Another module's source of the same name is not this one's.
    expect(state([{ modules: ["services"], enabled: true, lastSuccessAt: "2026-12-25T00:00:00Z" }])).toEqual({ state: "not_started" });
  });

  it("a real fault is never a wait", () => {
    const failed = state([{ enabled: true, lastError: "Source responded 403" }]);
    expect(failed).toEqual({ state: "failed", reason: "Source responded 403" });
    const loaded = state([{ enabled: true, lastSuccessAt: "2026-12-25T00:00:00Z" }]);
    expect(loaded).toEqual({ state: "loaded" });
    for (const s of [failed, loaded, null]) expect(waitingText(s)).toBeNull();
  });

  it("finds the source that shows what a gateway source collects", () => {
    expect(sourceIdForGateway(NAME, ["therapists"])).toBe("thp_overture");
    expect(sourceIdForGateway("Hotfrog India · Plumbers (hotfrog.in)", ["services"])).toBe("svc_hotfrog_in");
    expect(sourceIdForGateway("Something else", ["therapists"])).toBeUndefined();
  });
});

it("only Jobs' sources are called job portals or job aggregators", () => {
  expect(categoryLabel("aggregator")).toBe("Job aggregator");
  for (const c of ["portal", "ats", "aggregator", "specialist", "government"] as const) expect(categoryLabel(c, "therapists")).not.toMatch(/job|employer/i);
});
