/**
 * Whether Find shows the job type bar (wonderworks/chrome/ModuleRow.tsx) on phones and tablets (owner, 2026-12-29:
 * "introduce a switch in the platform admin that I can enable or disable this whole element, and by default keep it
 * disabled"). Kept under the platform tenant like the look (./ui.ts); only platform admins write it, and it holds no
 * one's data. Without the bar, the arrow beside Find's title opens the same choices.
 */
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

const KEY = "wj.modulerow";

/** Off until an admin turns it on, and when the choice can't be read. */
export async function moduleRowOn(): Promise<boolean> {
  try {
    const doc = await stateStore.get(PLATFORM_TENANT, KEY);
    return (doc?.state as { on?: unknown } | undefined)?.on === true;
  } catch (e) {
    console.error(`[menus] job type bar setting unreadable, hiding it: ${e instanceof Error ? e.message : "unknown"}`);
    return false;
  }
}

export async function setModuleRow(on: boolean, actor: string): Promise<boolean> {
  await stateStore.put(PLATFORM_TENANT, KEY, { on, updatedAt: new Date().toISOString(), updatedBy: actor });
  await (await import("@/server/jobslake/core")).audit(actor, "menu.module_row", undefined, { on });
  return on;
}
