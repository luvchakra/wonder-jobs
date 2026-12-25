import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const h = vi.hoisted(() => ({ load: null as unknown, connector: vi.fn(), smtp: true }));
vi.mock("./loading", async (orig) => ({ ...(await orig<object>()), loadState: async () => h.load }));
vi.mock("./registry", async (orig) => ({ ...(await orig<object>()), runConnector: (...a: unknown[]) => h.connector(...a) }));
vi.mock("./platformKeys", async (orig) => ({ ...(await orig<object>()), platformEnv: async () => (h.smtp ? { SMTP_HOST: "h", SMTP_USER: "u@example.com", SMTP_PASS: "p" } : {}) }));

import { testSourceById } from "./admin";
import { NeedsSetupError } from "./registry";
import { readWatches, saveWatches } from "./loadWatch";
import { jobsLakeStore } from "./store";

const run = async () => {
  const r = await testSourceById("thp_overture", "admin@example.com");
  if (!r.ok) throw new Error("no such source");
  return r.value;
};

beforeEach(async () => {
  h.smtp = true;
  h.connector.mockReset().mockResolvedValue({ jobs: [], warnings: [] });
  await saveWatches([]);
});

describe("testing a source whose listings haven't loaded (owner, 2026-12-25)", () => {
  it("asks the admin to wait, promises the alert and remembers them", async () => {
    h.load = { state: "loading" };
    const r = await run();
    expect(r.waiting).toMatch(/^Please wait: .*email alert/);
    expect(r.ok).toBe(false); // still can't be activated on it
    expect(r.checks.every((c) => c.ok)).toBe(true);
    expect(await readWatches()).toMatchObject([{ sourceId: "thp_overture", by: "admin@example.com" }]);
    expect((await jobsLakeStore().listAudit())[0]).toMatchObject({ action: "source.test_waiting" });
  });

  it("promises no alert when no email can be sent", async () => {
    h.load = { state: "loading" };
    h.smtp = false;
    expect((await run()).waiting).not.toMatch(/alert/);
  });

  it("does the same when the module itself says nothing is collected", async () => {
    h.load = { state: "not_started" };
    h.connector.mockRejectedValue(new NeedsSetupError("isn't being collected"));
    expect((await run()).waiting).toMatch(/Press Import now/);
  });

  it("still fails on a real fault, with its reason", async () => {
    h.load = { state: "failed", reason: "Source responded 403" };
    const r = await run();
    expect(r.waiting).toBeUndefined();
    expect(r.checks.at(-1)).toMatchObject({ ok: false, detail: "Its last collection failed: Source responded 403." });
    h.load = { state: "loading" };
    h.connector.mockRejectedValue(new Error("boom"));
    expect((await run()).waiting).toBeUndefined();
    expect(await readWatches()).toEqual([]);
  });
});
