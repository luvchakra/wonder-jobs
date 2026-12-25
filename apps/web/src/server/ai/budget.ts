import { randomUUID } from "node:crypto";
import { changed, cleanBudget, costMicros, holdFor, mostMicros, priceOf, reportOf, settle, type AiBudgetChange, type AiBudgetDoc, type AiFeature, type AiRefusal, type AiReport } from "@/domain/ai/budget";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { loadPlatformAI, platformAI } from "@/server/providers/platform";
import { stateStore } from "@/server/state";
import { alertAdmins } from "./limitAlert";

/**
 * WonderWorks AI's spending, kept under the platform tenant (rules in domain/ai/budget.ts). Every change is made from
 * the version just read and refused if another landed first, so calls made at the same moment can't pass the limit
 * together. When the count can't be read or saved, no model is asked.
 */
const KEY = "wj.askai";

async function change<T>(edit: (doc: AiBudgetDoc) => { doc: AiBudgetDoc; out: T }, tries = 10): Promise<T> {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * Math.min(i, 8)));
    const now = await stateStore.get(PLATFORM_TENANT, KEY);
    const { doc, out } = edit(cleanBudget(now?.state));
    const { saved } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: { ...doc, rev: randomUUID() } }, { [KEY]: now?.version ?? -1 });
    if (saved[KEY]) return out;
  }
  throw new Error("the spending count is being changed by too many at once");
}

/** What a call used: the provider's own token count, or that it wasn't charged, or that nobody can say. */
export type AiUse = { inputTokens: number; outputTokens: number } | "not_charged" | "unknown";

/** Sets aside the most one call could cost. When it may be made, `settle` is called once it's over with what it used. */
export async function holdCall(feature: AiFeature, call: { model: string; system: string; prompt: string; maxTokens: number }): Promise<{ ok: true; settle: (used: AiUse) => Promise<void> } | { ok: false; why: AiRefusal }> {
  const price = priceOf(call.model);
  if (!price) return { ok: false, why: "price" };
  const held = mostMicros(price, call.system, call.prompt, call.maxTokens);
  try {
    const got = await change((doc) => {
      const h = holdFor(doc, feature, held, new Date());
      return { doc: h.doc, out: h };
    });
    if (!got.ok) {
      if (got.alert) alertAdmins(got.alert);
      return { ok: false, why: got.why };
    }
    return {
      ok: true,
      settle: async (used) => {
        // Not known what it cost: what was set aside stays counted.
        if (used === "unknown") return;
        const cost = used === "not_charged" ? null : costMicros(price, used.inputTokens, used.outputTokens);
        // Tried for longer than a hold: giving up here would count money that wasn't spent.
        await change((doc) => ({ doc: settle(doc, feature, got.day, held, cost), out: undefined }), 25).catch((e: unknown) => console.error(`[ai-budget] the amount set aside stays counted: ${e instanceof Error ? e.message : "unknown"}`));
      },
    };
  } catch (e) {
    console.error(`[ai-budget] couldn't count a call, so it isn't made: ${e instanceof Error ? e.message : "unknown"}`);
    return { ok: false, why: "unavailable" };
  }
}

export async function aiReport(): Promise<AiReport> {
  const [doc] = await Promise.all([stateStore.get(PLATFORM_TENANT, KEY), loadPlatformAI()]);
  const ai = platformAI();
  return { ...reportOf(cleanBudget(doc?.state), new Date()), ...(ai ? { model: { provider: ai.provider, name: ai.model, price: priceOf(ai.model) } } : {}) };
}

/** An admin's switch or limit, in force from the next request. */
export async function setAiBudget(to: AiBudgetChange, actor: string): Promise<void> {
  await change((doc) => ({ doc: { ...changed(doc, to), updatedAt: new Date().toISOString(), updatedBy: actor }, out: undefined }), 25);
}
