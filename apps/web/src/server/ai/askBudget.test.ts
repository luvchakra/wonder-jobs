import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const complete = vi.hoisted(() => vi.fn());
vi.mock("@/server/providers", () => ({ getServerProvider: () => ({ id: "anthropic", complete }) }));
const ai = vi.hoisted(() => ({ model: "claude-sonnet-5", key: true }));
vi.mock("@/server/providers/platform", () => ({ loadPlatformAI: async () => undefined, platformAI: () => (ai.key ? { apiKey: "k", provider: "anthropic", model: ai.model } : null) }));

import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { ServerProviderError } from "@/server/providers/types";
import { stateStore } from "@/server/state";
import { answerQuestion } from "./answer";
import { askAiReport, setAskAi } from "./askBudget";

let n = 0;
/** Every question differs, so none is answered from memory. */
const question = () => `tell me about qubit number ${++n}`;
const reply = (inputTokens = 2_000, outputTokens = 500) => ({ text: '{"answer":"Qubits.","section":""}', model: ai.model, inputTokens, outputTokens });

beforeEach(async () => {
  ai.model = "claude-sonnet-5";
  ai.key = true;
  complete.mockReset().mockImplementation(async () => reply());
  await stateStore.remove(PLATFORM_TENANT, "wj.askai");
});

describe("Ask Wonder's AI held to its limit", () => {
  it("counts an answer at what the provider says it used, and one from memory not at all", async () => {
    const q = question();
    expect((await answerQuestion(q)).answer).toBe("Qubits.");
    await answerQuestion(q);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete.mock.calls[0][1].once).toBe(true);
    // 2,000 in at $2 and 500 out at $10 a million.
    expect(await askAiReport()).toMatchObject({ limitUsd: 5, thisMonth: { micros: 9_000, answers: 1 }, model: { name: "claude-sonnet-5" } });
  });
  it("asks no model once the limit could be passed, and does again when it's raised", async () => {
    await setAskAi({ limitUsd: 0.01 }, "a@b.c");
    expect(await answerQuestion(question())).toMatchObject({ answer: null, free: true });
    expect(complete).not.toHaveBeenCalled();
    const r = await askAiReport();
    expect(r.stoppedAt).toBeTruthy();
    expect(r.thisMonth).toMatchObject({ micros: 0, free: 1 });
    await setAskAi({ limitUsd: 1 }, "a@b.c");
    expect((await answerQuestion(question())).source).toBe("model");
  });
  it("never passes the limit with many questions at once", async () => {
    await setAskAi({ limitUsd: 0.15 }, "a@b.c");
    // Each uses everything it could.
    complete.mockImplementation(async (_k: string, req: { maxTokens: number }) => reply(6_000, req.maxTokens));
    await Promise.all(Array.from({ length: 12 }, () => answerQuestion(question())));
    const { thisMonth } = await askAiReport();
    expect(thisMonth.micros).toBeLessThanOrEqual(150_000);
    expect(thisMonth.micros).toBe(complete.mock.calls.length * (6_000 * 2 + 3_000 * 10));
    expect(complete.mock.calls.length).toBeGreaterThan(0);
  });
  it("turned off, asks no model and gives the guide's own answer when it has one", async () => {
    await setAskAi({ enabled: false }, "a@b.c");
    const r = await answerQuestion("What can I ask Wonder?");
    expect(r).toMatchObject({ source: "guide", free: true });
    expect(r.answer).toBeTruthy();
    expect(await answerQuestion("tell me about quantum computing")).toEqual({ answer: null, free: true });
    expect(complete).not.toHaveBeenCalled();
  });
  it("keeps the most it could cost when the real cost isn't known, and nothing when it was refused", async () => {
    complete.mockRejectedValueOnce(new ServerProviderError("anthropic", "auth", "bad key", 401, true));
    expect(await answerQuestion(question())).toEqual({ answer: null });
    expect((await askAiReport()).thisMonth).toMatchObject({ micros: 0, answers: 0 });
    complete.mockRejectedValueOnce(new ServerProviderError("anthropic", "network", "no reply"));
    await answerQuestion(question());
    expect((await askAiReport()).thisMonth.micros).toBeGreaterThan(30_000);
    const before = (await askAiReport()).thisMonth.micros;
    complete.mockResolvedValueOnce(reply(0, 0));
    await answerQuestion(question());
    expect((await askAiReport()).thisMonth.micros).toBeGreaterThan(before + 30_000);
  });
  it("asks no model whose price isn't known, when no key is set, or when the count can't be saved", async () => {
    ai.model = "brand-new-model";
    expect(await answerQuestion(question())).toMatchObject({ free: true });
    ai.model = "claude-sonnet-5";
    ai.key = false;
    expect(await answerQuestion(question())).toMatchObject({ free: true });
    ai.key = true;
    const broken = vi.spyOn(stateStore, "get").mockRejectedValue(new Error("down"));
    expect(await answerQuestion(question())).toMatchObject({ free: true });
    broken.mockRestore();
    expect(complete).not.toHaveBeenCalled();
  });
});
