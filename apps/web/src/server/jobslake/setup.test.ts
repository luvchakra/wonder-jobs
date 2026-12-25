import { describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const gw = vi.hoisted(() => ({ sources: [] as Record<string, unknown>[] }));
vi.mock("@/server/gateway/admin", () => ({ gatewayOverview: async () => ({ configured: true, catalogue: [], sources: gw.sources }) }));
vi.mock("./views", () => ({ listAllSourceViews: async () => [] }));

import { setupTodo, sourceNeed } from "./setup";
import type { SourceView } from "./views";

const base = { id: "evt_ticketmaster", name: "Ticketmaster", status: "active", available: false, credential: null, statusReason: undefined } as unknown as SourceView;

describe("Sources → Import — what each source still needs", () => {
  it("sends a missing platform key to Keys, and a source's own credential to its source page (Configuration)", () => {
    expect(sourceNeed({ ...base, credential: { ref: "env:TICKETMASTER_API_KEY", masked: "Not set (TICKETMASTER_API_KEY)", managedBy: "environment", present: false } } as SourceView)).toMatchObject({ need: "key", detail: "Needs TICKETMASTER_API_KEY", action: { href: "/platform/jobs-lake/keys" } });
    expect(sourceNeed({ ...base, credential: { ref: "env:THEIRSTACK", masked: "Not set (THEIRSTACK_API_KEYS or THEIRSTACK_API_KEY)", managedBy: "environment", present: false } } as SourceView)?.action.href).toBe(`/platform/jobs-lake/sources/${encodeURIComponent(base.id)}`);
  });
  it("lists paused sources with terms pending, and leaves ready, disabled and do-not-use sources out", () => {
    expect(sourceNeed({ ...base, status: "paused", statusReason: "Terms pending: no licence stated" } as SourceView)).toMatchObject({ need: "terms" });
    expect(sourceNeed({ ...base, available: true })).toBeNull();
    expect(sourceNeed({ ...base, status: "disabled" } as SourceView)).toBeNull();
    expect(sourceNeed({ ...base, status: "do_not_use" } as SourceView)).toBeNull();
    expect(sourceNeed({ ...base, status: "paused", statusReason: "Paused by an admin" } as SourceView)).toBeNull();
    // Live while its terms are confirmed (CLAUDE.md): still on the list, marked live.
    expect(sourceNeed({ ...base, available: true, statusReason: "terms pending: Devpost's reuse terms" } as SourceView)).toMatchObject({ need: "terms", detail: "Live · terms pending: Devpost's reuse terms" });
  });
});

describe("a source a GitHub collection delivers (WORKS-27)", () => {
  it("waits without a step to run until a good delivery, then can be activated", async () => {
    const row = { id: "src_1", name: "Overture", modules: ["therapists"], geography: ["IN"], enabled: false, lastTest: null };
    gw.sources = [{ ...row, awaitsDelivery: true }];
    const waiting = (await setupTodo()).items.find((i) => i.id === "gateway:src_1")!;
    expect(waiting).toMatchObject({ need: "activate", module: "therapists" });
    expect(waiting.run).toBeUndefined();
    gw.sources = [{ ...row, awaitsDelivery: false, lastTest: { at: "2026-12-25T00:00:00Z", ok: true, discovered: 5, valid: 5 } }];
    expect((await setupTodo()).items.find((i) => i.id === "gateway:src_1")!.run).toEqual({ kind: "activate", sourceId: "src_1" });
  });
});
