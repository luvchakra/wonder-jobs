import type { AiFeature, AiRefusal } from "@/domain/ai/budget";
import { getServerProvider } from "@/server/providers";
import { loadPlatformAI, platformAI } from "@/server/providers/platform";
import { ServerProviderError, type ServerCompletion } from "@/server/providers/types";
import { holdCall, type AiUse } from "./budget";
import { branded } from "@/lib/brand/current";
import { freshBrand } from "@/server/platform/brand";

/**
 * The one way to the platform's own AI key (platformCall.test.ts enforces it): every call belongs to a feature, is held
 * to the monthly limit first and counted after. `ok: false` means no model was asked and the caller does what it does
 * without AI. A provider's failure is thrown.
 */
export async function platformComplete(feature: AiFeature, req: { system: string; prompt: string; maxTokens: number }): Promise<{ ok: true; result: ServerCompletion } | { ok: false; why: AiRefusal }> {
  await loadPlatformAI();
  const platform = platformAI();
  const adapter = platform && getServerProvider(platform.provider);
  if (!platform || !adapter) return { ok: false, why: "no_key" };
  await freshBrand();
  const call = { ...req, system: branded(req.system), model: platform.model };
  const hold = await holdCall(feature, call);
  if (!hold.ok) return hold;
  let used: AiUse = "unknown";
  try {
    // Asked once: a retry could be charged twice and only one is counted.
    const result = await adapter.complete(platform.apiKey, { ...call, once: true });
    // A provider that leaves the count out hasn't said it was free.
    if (result.inputTokens > 0 && result.outputTokens > 0) used = { inputTokens: result.inputTokens, outputTokens: result.outputTokens };
    return { ok: true, result };
  } catch (e) {
    if (e instanceof ServerProviderError && e.notCharged) used = "not_charged";
    throw e;
  } finally {
    await hold.settle(used);
  }
}
