import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const complete = vi.hoisted(() => vi.fn());
const mailTeam = vi.hoisted(() => vi.fn(async () => "sent"));
vi.mock("@/server/platform/teamMail", () => ({ mailTeam }));
vi.mock("@/server/providers", () => ({ getServerProvider: () => ({ id: "anthropic", complete }) }));
const ai = vi.hoisted(() => ({ model: "claude-sonnet-5", key: true }));
vi.mock("@/server/providers/platform", () => ({ loadPlatformAI: async () => undefined, platformAI: () => (ai.key ? { apiKey: "k", provider: "anthropic", model: ai.model } : null) }));

import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { ServerProviderError } from "@/server/providers/types";
import { stateStore } from "@/server/state";
import { answerQuestion } from "./answer";
import { aiReport, setAiBudget } from "./budget";
import { platformComplete } from "./platformCall";

let n = 0;
/** Every question differs, so none is answered from memory. */
const question = () => `tell me about qubit number ${++n}`;
const reply = (inputTokens = 2_000, outputTokens = 500) => ({ text: '{"answer":"Qubits.","section":""}', model: ai.model, inputTokens, outputTokens });

beforeEach(async () => {
  ai.model = "claude-sonnet-5";
  ai.key = true;
  complete.mockReset().mockImplementation(async () => reply());
  mailTeam.mockReset().mockResolvedValue("sent");
  vi.stubEnv("WJ_CRASH_ALERTS", "1");
  await stateStore.remove(PLATFORM_TENANT, "wj.askai");
});
const asked = async () => (await aiReport()).features.find((f) => f.id === "ask_wonder")!;
const mailed = () => new Promise((r) => setTimeout(r, 30));

describe("WonderWorks AI held to its limit", () => {
  it("counts an answer at what the provider says it used, and one from memory not at all", async () => {
    const q = question();
    expect((await answerQuestion(q)).answer).toBe("Qubits.");
    await answerQuestion(q);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete.mock.calls[0][1].once).toBe(true);
    // 2,000 in at $2 and 500 out at $10 a million.
    expect(await aiReport()).toMatchObject({ limitUsd: 5, sharedMicros: 9_000, model: { name: "claude-sonnet-5" } });
  });
  it("asks no model once the limit could be passed, and does again when it's raised", async () => {
    await setAiBudget({ limitUsd: 0.01 }, "a@b.c");
    expect(await answerQuestion(question())).toMatchObject({ answer: null, free: true });
    expect(complete).not.toHaveBeenCalled();
    const r = await aiReport();
    expect(r.stoppedAt).toBeTruthy();
    expect(await asked()).toMatchObject({ micros: 0, free: 1 });
    await setAiBudget({ limitUsd: 1 }, "a@b.c");
    expect((await answerQuestion(question())).source).toBe("model");
  });
  it("never passes the limit with many questions at once", async () => {
    await setAiBudget({ limitUsd: 0.15 }, "a@b.c");
    // Each uses everything it could.
    complete.mockImplementation(async (_k: string, req: { maxTokens: number }) => reply(6_000, req.maxTokens));
    await Promise.all(Array.from({ length: 12 }, () => answerQuestion(question())));
    const thisMonth = await asked();
    expect(thisMonth.micros).toBeLessThanOrEqual(150_000);
    expect(thisMonth.micros).toBe(complete.mock.calls.length * (6_000 * 2 + 3_000 * 10));
    expect(complete.mock.calls.length).toBeGreaterThan(0);
  });
  it("turned off, asks no model and gives the guide's own answer when it has one", async () => {
    await setAiBudget({ enabled: false }, "a@b.c");
    const r = await answerQuestion("What can I ask Wonder?");
    expect(r).toMatchObject({ source: "guide", free: true });
    expect(r.answer).toBeTruthy();
    expect(await answerQuestion("tell me about quantum computing")).toEqual({ answer: null, free: true });
    expect(complete).not.toHaveBeenCalled();
  });
  it("keeps the most it could cost when the real cost isn't known, and nothing when it was refused", async () => {
    complete.mockRejectedValueOnce(new ServerProviderError("anthropic", "auth", "bad key", 401, true));
    expect(await answerQuestion(question())).toEqual({ answer: null });
    expect((await asked())).toMatchObject({ micros: 0, calls: 0 });
    complete.mockRejectedValueOnce(new ServerProviderError("anthropic", "network", "no reply"));
    await answerQuestion(question());
    expect((await asked()).micros).toBeGreaterThan(30_000);
    const before = (await asked()).micros;
    complete.mockResolvedValueOnce(reply(0, 0));
    await answerQuestion(question());
    expect((await asked()).micros).toBeGreaterThan(before + 30_000);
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
  it("emails the admins once when the limit is reached, however many are refused at once, and again for a new limit", async () => {
    await setAiBudget({ limitUsd: 0.01 }, "a@b.c");
    await Promise.all(Array.from({ length: 6 }, () => answerQuestion(question())));
    await mailed();
    expect(mailTeam).toHaveBeenCalledTimes(1);
    expect(mailTeam.mock.calls[0]).toMatchObject([{ subject: "WonderWorks AI reached its $0.01 monthly limit", link: { path: "/platform/jobs-lake/ask-wonder" } }]);
    await setAiBudget({ limitUsd: 0.02 }, "a@b.c");
    await answerQuestion(question());
    await mailed();
    expect(mailTeam).toHaveBeenCalledTimes(2);
  });
  it("tries the email a second time, and sends none anywhere but the live site", async () => {
    mailTeam.mockResolvedValueOnce("failed");
    await setAiBudget({ limitUsd: 0.01 }, "a@b.c");
    await answerQuestion(question());
    await mailed();
    expect(mailTeam).toHaveBeenCalledTimes(2);
    vi.stubEnv("WJ_CRASH_ALERTS", "");
    await setAiBudget({ limitUsd: 0.02 }, "a@b.c");
    await answerQuestion(question());
    await mailed();
    expect(mailTeam).toHaveBeenCalledTimes(2);
  });
  it("lets a feature with its own limit go on when the shared one is reached, and turns one feature off alone", async () => {
    const call = { system: "s", prompt: "p", maxTokens: 6_000 };
    await setAiBudget({ limitUsd: 0 }, "a@b.c");
    expect(await platformComplete("drafts", call)).toEqual({ ok: false, why: "limit" });
    expect((await platformComplete("portfolio", call)).ok).toBe(true);
    await setAiBudget({ limitUsd: 5, feature: { id: "help", on: false } }, "a@b.c");
    expect(await platformComplete("help", call)).toEqual({ ok: false, why: "off" });
    expect((await platformComplete("drafts", call)).ok).toBe(true);
    expect((await aiReport()).features.find((f) => f.id === "drafts")).toMatchObject({ calls: 1, free: 1, micros: 9_000 });
  });
});
