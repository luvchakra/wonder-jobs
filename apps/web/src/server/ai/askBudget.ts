import { randomUUID } from "node:crypto";
import { cleanBudget, costMicros, countFree, holdFor, mostMicros, priceOf, reportOf, settle, type AskAiReport, type AskBudgetDoc, type AskCall, type AskRefusal } from "@/domain/ask/budget";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { loadPlatformAI, platformAI } from "@/server/providers/platform";
import { stateStore } from "@/server/state";
import type { AssistMeter } from "./assist";

/**
 * Ask Wonder's AI spending, kept under the platform tenant (rules in domain/ask/budget.ts). Every change is made from
 * the version just read and refused if another landed first, so calls made at the same moment can't pass the limit
 * together. When the count can't be read or saved, no model is asked.
 */
const KEY = "wj.askai";
const TRIES = 8;

async function change<T>(edit: (doc: AskBudgetDoc) => { doc?: AskBudgetDoc; out: T }): Promise<T> {
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * i));
    const now = await stateStore.get(PLATFORM_TENANT, KEY);
    const { doc, out } = edit(cleanBudget(now?.state));
    if (!doc) return out;
    const { saved } = await stateStore.putChecked(PLATFORM_TENANT, { [KEY]: { ...doc, rev: randomUUID() } }, { [KEY]: now?.version ?? -1 });
    if (saved[KEY]) return out;
  }
  throw new Error("Ask Wonder's spending is being changed by too many at once");
}

/** Holds one Ask Wonder call to the limit; pass it to `assist()`. `refused` says why no model was asked. */
export function askMeter(call: AskCall): AssistMeter & { refused?: AskRefusal } {
  const meter: AssistMeter & { refused?: AskRefusal } = {
    async hold({ model, system, prompt, maxTokens }) {
      const price = priceOf(model);
      if (!price) {
        meter.refused = "price";
        return null;
      }
      const held = mostMicros(price, system, prompt, maxTokens);
      const got = await change((doc) => {
        const h = holdFor(doc, call, held, new Date());
        return { doc: h.ok ? h.doc : undefined, out: h };
      }).catch((e: unknown) => {
        console.error(`[ask-ai] couldn't count a call, so it isn't made: ${e instanceof Error ? e.message : "unknown"}`);
        return { ok: false as const, why: "unavailable" as const };
      });
      if (!got.ok) {
        meter.refused = got.why;
        return null;
      }
      return async (used) => {
        // Not known what it cost: what was set aside stays counted.
        if (used === "unknown") return;
        const cost = used === "not_charged" ? null : costMicros(price, used.inputTokens, used.outputTokens);
        await change((doc) => ({ doc: settle(doc, call, got.day, held, cost), out: undefined })).catch((e: unknown) => console.error(`[ask-ai] the amount set aside stays counted: ${e instanceof Error ? e.message : "unknown"}`));
      };
    },
  };
  return meter;
}

/** Counts a question answered without AI; never in the way of the reply. */
export async function countFreeQuestion(why: AskRefusal): Promise<void> {
  await change((doc) => ({ doc: countFree(doc, why, new Date()), out: undefined })).catch(() => undefined);
}

export async function askAiReport(): Promise<AskAiReport> {
  const [doc] = await Promise.all([stateStore.get(PLATFORM_TENANT, KEY), loadPlatformAI()]);
  const ai = platformAI();
  return { ...reportOf(cleanBudget(doc?.state), new Date()), ...(ai ? { model: { provider: ai.provider, name: ai.model, price: priceOf(ai.model) } } : {}) };
}

/** An admin's switch or limit, in force from the next question. */
export async function setAskAi(to: { enabled?: boolean; limitUsd?: number }, actor: string): Promise<void> {
  await change((doc) => {
    const { stoppedAt, ...rest } = doc;
    return { doc: { ...rest, ...to, ...(stoppedAt && to.limitUsd === undefined ? { stoppedAt } : {}), updatedAt: new Date().toISOString(), updatedBy: actor }, out: undefined };
  });
}
