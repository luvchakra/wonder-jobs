import { pushAudit, reconcileSource } from "../../../../data-gateway/src/core.mjs";
import { CATALOGUE } from "./catalogue";
import { hostedGateway } from "./index";

/**
 * A site that has come to refuse the gateway is switched off by its catalogue file: `switchedOff: { at, reason }`. Only a
 * source that hasn't collected or passed a test since `at` is paused, so one an admin tests and activates later stays on.
 */
function switchedOff(src: Record<string, unknown>, def: Record<string, unknown>): boolean {
  const off = def.switchedOff as { at: string } | undefined;
  if (!off || !src.enabled) return false;
  const test = src.lastTest as { at?: string; ok?: boolean } | undefined;
  return ![src.lastSuccessAt as string | undefined, test?.ok ? test.at : undefined].some((t) => t && Date.parse(t) >= Date.parse(off.at));
}

/**
 * Registered sources take what their reviewed catalogue file now says about outside use (WJ-815): whether outside
 * consumers may see the source, its prospect dataset bindings, the dataset's extra fields and the permission evidence.
 * Nothing else about a registered source changes (it keeps the definition it was added with), except that one its file
 * switches off is paused; each change is audited,
 * and a second pass changes nothing. Runs before a collection or a delivery, and when the Prospect data card opens.
 */
export async function syncCatalogueDefinitions(): Promise<{ sourceId: string; fields: string[] }[]> {
  const hosted = hostedGateway();
  if (!hosted) return [];
  const byUrl = new Map(Object.values(CATALOGUE).map((def) => [String(def.url), def]));
  const diff = (sources: Record<string, unknown>[], apply: boolean) => {
    const out: { sourceId: string; fields: string[] }[] = [];
    for (const src of sources) {
      const def = byUrl.get(String(src.url));
      if (!def || def.kind !== src.kind) continue;
      try {
        const fields = reconcileSource(apply ? src : structuredClone(src), def);
        if (switchedOff(src, def)) {
          fields.push("enabled");
          if (apply) src.enabled = false;
        }
        if (fields.length) out.push({ sourceId: String(src.id), fields });
      } catch {
        // A stored source its file no longer fits is left exactly as it is.
      }
    }
    return out;
  };
  if (!(await hosted.store.read((s) => diff(s.sources, false))).length) return [];
  return hosted.store.change((s) => {
    const changed = diff(s.sources, true);
    for (const c of changed) pushAudit(s, { at: new Date().toISOString(), action: "source.reconciled", target: c.sourceId, fields: c.fields });
    return changed;
  });
}
