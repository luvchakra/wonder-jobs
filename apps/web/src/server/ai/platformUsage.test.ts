import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const complete = vi.hoisted(() => vi.fn());
vi.mock("@/server/providers", () => ({ getServerProvider: () => ({ id: "anthropic", complete }) }));
vi.mock("@/server/providers/platform", () => ({ loadPlatformAI: async () => undefined, platformAI: () => ({ apiKey: "k", provider: "anthropic", model: "claude-sonnet-5" }) }));

import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";
import { assist } from "./assist";
import { countPlatformAi, platformUsageReport } from "./platformUsage";

const reply = { model: "claude-sonnet-5", inputTokens: 2_000, outputTokens: 500 };

beforeEach(async () => {
  complete.mockReset().mockResolvedValue({ ...reply, text: '{"ok":true}' });
  await stateStore.remove(PLATFORM_TENANT, "wj.aiusage");
});

describe("what the platform's AI key is used for", () => {
  it("counts every call made at once, by feature, dearest first", async () => {
    await Promise.all([countPlatformAi("rank_jobs", reply), countPlatformAi("resume", reply), countPlatformAi("resume_generation", reply)]);
    const { months } = await platformUsageReport();
    // 2,000 in at $2 and 500 out at $10 a million.
    expect(months[0].features).toMatchObject([{ name: "Résumés", calls: 2, micros: 18_000 }, { name: "Job matching", calls: 1, micros: 9_000 }]);
    expect(months[0].total).toMatchObject({ calls: 3, micros: 27_000, inputTokens: 6_000, outputTokens: 1_500, uncosted: 0 });
  });

  it("says a cost isn't known rather than calling it free", async () => {
    await countPlatformAi("resume", { ...reply, model: "some-new-model" });
    await countPlatformAi("resume", { ...reply, outputTokens: 0 });
    expect((await platformUsageReport()).months[0].total).toMatchObject({ calls: 2, micros: 0, uncosted: 2 });
  });

  it("counts an assist, and not a call Ask Wonder's own limit already counts", async () => {
    const ask = (data: string, metered: boolean) => assist({ task: "share_summary", instructions: "Reply.", data, schema: z.object({ ok: z.boolean() }), ...(metered ? { meter: { hold: async () => async () => undefined } } : {}) });
    expect(await ask("one", false)).toEqual({ ok: true });
    expect(await ask("two", true)).toEqual({ ok: true });
    expect((await platformUsageReport()).months[0].total.calls).toBe(1);
  });

  it("never stops the reply when it can't count, and keeps nothing said", async () => {
    const put = vi.spyOn(stateStore, "putChecked").mockRejectedValue(new Error("database down"));
    expect(await assist({ task: "share_summary", instructions: "Reply.", data: "a private thing", schema: z.object({ ok: z.boolean() }) })).toEqual({ ok: true });
    expect(JSON.stringify(put.mock.calls)).not.toContain("private");
    put.mockRestore();
  });
});
